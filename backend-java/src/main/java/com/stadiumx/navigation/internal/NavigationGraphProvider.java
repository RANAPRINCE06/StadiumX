package com.stadiumx.navigation.internal;

import com.stadiumx.stadiums.api.event.StadiumSpatialDataUpdatedEvent;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Versioned, concurrency-safe navigation graph snapshot provider.
 *
 * <p><b>Consistency & Concurrency Guarantees:</b>
 * <ul>
 *   <li>Coordinate versions across instances via Redis key {@code stadiumx:nav:graph:version:{stadiumId}}.</li>
 *   <li>Every snapshot is built completely off-cache and wrapped in an immutable JGraphT view.</li>
 *   <li>Stale-write protection discards any build whose start version was superseded before completion.</li>
 *   <li>During Redis outages, degrades gracefully to bounded local snapshots capped by {@code fallbackMaxAge}
 *       so stale graphs are never served indefinitely.</li>
 * </ul>
 */
@Component
public class NavigationGraphProvider {

    private static final Logger log = LoggerFactory.getLogger(NavigationGraphProvider.class);
    private static final String REDIS_VERSION_KEY_PREFIX = "stadiumx:nav:graph:version:";
    private static final int MAX_STALE_BUILD_RETRIES = 3;

    private final NavigationGraphBuilder graphBuilder;
    private final StringRedisTemplate redisTemplate;
    private final NavigationMetrics metrics;
    private final Duration redisFallbackMaxAge;

    private final Map<PartitionKey, NavigationGraph> snapshotCache = new ConcurrentHashMap<>();
    private final Map<PartitionKey, ReentrantLock> buildLocks = new ConcurrentHashMap<>();
    private final Map<UUID, AtomicLong> localVersionStore = new ConcurrentHashMap<>();

    public NavigationGraphProvider(NavigationGraphBuilder graphBuilder) {
        this(graphBuilder, null, new NavigationMetrics(), Duration.ofSeconds(60));
    }

    public NavigationGraphProvider(
            NavigationGraphBuilder graphBuilder,
            StringRedisTemplate redisTemplate,
            NavigationMetrics metrics,
            Duration redisFallbackMaxAge
    ) {
        this.graphBuilder = graphBuilder;
        this.redisTemplate = redisTemplate;
        this.metrics = metrics != null ? metrics : new NavigationMetrics();
        this.redisFallbackMaxAge = redisFallbackMaxAge != null ? redisFallbackMaxAge : Duration.ofSeconds(60);
    }

    @Autowired
    public NavigationGraphProvider(
            NavigationGraphBuilder graphBuilder,
            ObjectProvider<StringRedisTemplate> redisTemplateProvider,
            NavigationMetrics metrics,
            @Value("${stadiumx.navigation.cache.redis-fallback-max-age-seconds:60}") long fallbackMaxAgeSeconds
    ) {
        this(
                graphBuilder,
                redisTemplateProvider != null ? redisTemplateProvider.getIfAvailable() : null,
                metrics,
                Duration.ofSeconds(Math.max(1, fallbackMaxAgeSeconds))
        );
    }

    public NavigationGraph getGraph(UUID stadiumId, boolean simulationMode) {
        PartitionKey key = new PartitionKey(stadiumId, simulationMode);
        VersionResolution resolution = resolveCurrentVersion(stadiumId);

        NavigationGraph cached = snapshotCache.get(key);
        if (isCacheUsable(cached, resolution)) {
            metrics.recordGraphCacheHit();
            return cached;
        }

        ReentrantLock lock = buildLocks.computeIfAbsent(key, k -> new ReentrantLock());
        lock.lock();
        try {
            // Double-check after acquiring per-partition lock
            resolution = resolveCurrentVersion(stadiumId);
            cached = snapshotCache.get(key);
            if (isCacheUsable(cached, resolution)) {
                metrics.recordGraphCacheHit();
                return cached;
            }

            metrics.recordGraphCacheMiss();

            for (int attempt = 1; attempt <= MAX_STALE_BUILD_RETRIES; attempt++) {
                long buildVersion = resolution.version();
                NavigationGraph built = graphBuilder.buildGraph(stadiumId, simulationMode, buildVersion);

                VersionResolution postBuild = resolveCurrentVersion(stadiumId);
                if (postBuild.redisHealthy() && postBuild.version() > built.getVersion()) {
                    metrics.recordStaleBuildDiscarded();
                    log.warn("Discarded stale graph build for stadiumId={} simulation={} (built v{}, current v{}, attempt {}/{})",
                            stadiumId, simulationMode, built.getVersion(), postBuild.version(), attempt, MAX_STALE_BUILD_RETRIES);
                    resolution = postBuild;
                    if (attempt < MAX_STALE_BUILD_RETRIES) {
                        continue;
                    }
                    // Final attempt superseded again: return latest built snapshot without overriding newer cache slot
                    return built;
                }

                // Atomic monotonic insertion: old versions can never override newer versions
                NavigationGraph stored = snapshotCache.compute(key, (k, existing) -> {
                    if (existing != null && existing.getVersion() > built.getVersion()) {
                        metrics.recordStaleBuildDiscarded();
                        return existing;
                    }
                    return built;
                });
                return stored;
            }
            return snapshotCache.get(key);
        } finally {
            lock.unlock();
        }
    }

    public void invalidate(UUID stadiumId) {
        metrics.recordGraphInvalidation();

        // Bump local monotonic version first
        long nextLocalVersion = localVersionStore
                .computeIfAbsent(stadiumId, id -> new AtomicLong(1L))
                .incrementAndGet();

        long effectiveVersion = nextLocalVersion;
        if (redisTemplate != null) {
            try {
                String redisKey = REDIS_VERSION_KEY_PREFIX + stadiumId;
                Long redisVersion = redisTemplate.opsForValue().increment(redisKey);
                if (redisVersion != null) {
                    if (redisVersion < nextLocalVersion) {
                        redisTemplate.opsForValue().set(redisKey, String.valueOf(nextLocalVersion));
                    } else {
                        effectiveVersion = redisVersion;
                        syncLocalVersion(stadiumId, redisVersion);
                    }
                }
            } catch (Exception ex) {
                metrics.recordRedisFailure();
                log.warn("Redis version increment failed during invalidation for stadiumId={} (local fallback version={}): {}",
                        stadiumId, nextLocalVersion, ex.getMessage());
            }
        }

        // Remove local snapshots after bumping version so readers see new version immediately
        snapshotCache.remove(new PartitionKey(stadiumId, false));
        snapshotCache.remove(new PartitionKey(stadiumId, true));
        log.info("Invalidated navigation graph cache for stadiumId={}, newVersion={}", stadiumId, effectiveVersion);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onStadiumSpatialDataUpdated(StadiumSpatialDataUpdatedEvent event) {
        if (event != null && event.stadiumId() != null) {
            log.info("Received spatial update event ({}) for stadiumId={}; invalidating navigation graph",
                    event.reason(), event.stadiumId());
            invalidate(event.stadiumId());
        }
    }

    public void clearAll() {
        log.info("Clearing all local navigation graph snapshots");
        snapshotCache.clear();
    }

    public long getCurrentLocalVersion(UUID stadiumId) {
        return localVersionStore.computeIfAbsent(stadiumId, id -> new AtomicLong(1L)).get();
    }

    private boolean isCacheUsable(NavigationGraph cached, VersionResolution resolution) {
        if (cached == null) {
            return false;
        }
        if (resolution.redisHealthy()) {
            return cached.getVersion() == resolution.version();
        }
        // Redis outage degraded mode: serve local snapshot only within bounded TTL
        metrics.recordRedisFallback();
        boolean withinFallbackWindow = Instant.now().isBefore(cached.getLoadedAt().plus(redisFallbackMaxAge));
        if (!withinFallbackWindow) {
            log.info("Local fallback snapshot expired for stadiumId={} simulation={} after {}s; forcing DB refresh",
                    cached.getStadiumId(), cached.isSimulationMode(), redisFallbackMaxAge.toSeconds());
        }
        return withinFallbackWindow;
    }

    private VersionResolution resolveCurrentVersion(UUID stadiumId) {
        long localVer = localVersionStore.computeIfAbsent(stadiumId, id -> new AtomicLong(1L)).get();
        if (redisTemplate == null) {
            return new VersionResolution(localVer, true);
        }

        try {
            String redisKey = REDIS_VERSION_KEY_PREFIX + stadiumId;
            String raw = redisTemplate.opsForValue().get(redisKey);
            if (raw == null) {
                redisTemplate.opsForValue().setIfAbsent(redisKey, String.valueOf(localVer));
                raw = redisTemplate.opsForValue().get(redisKey);
            }
            if (raw != null) {
                long redisVer = Long.parseLong(raw.trim());
                long merged = Math.max(redisVer, localVer);
                syncLocalVersion(stadiumId, merged);
                return new VersionResolution(merged, true);
            }
            return new VersionResolution(localVer, true);
        } catch (Exception ex) {
            metrics.recordRedisFailure();
            log.warn("Redis unreachable while resolving graph version for stadiumId={}; using local fallback: {}",
                    stadiumId, ex.getMessage());
            return new VersionResolution(localVer, false);
        }
    }

    private void syncLocalVersion(UUID stadiumId, long targetVersion) {
        localVersionStore.computeIfAbsent(stadiumId, id -> new AtomicLong(1L))
                .accumulateAndGet(targetVersion, Math::max);
    }

    private record PartitionKey(UUID stadiumId, boolean simulationMode) {
    }

    private record VersionResolution(long version, boolean redisHealthy) {
    }
}
