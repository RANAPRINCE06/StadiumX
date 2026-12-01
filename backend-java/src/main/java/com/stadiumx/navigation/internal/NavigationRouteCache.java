package com.stadiumx.navigation.internal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.navigation.api.dto.RouteResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * Bounded, TTL-enforced cache for calculated routes with optional Redis replication
 * and ownership metadata so cached routes never leak across users.
 */
@Component
public class NavigationRouteCache {

    private static final Logger log = LoggerFactory.getLogger(NavigationRouteCache.class);
    private static final String REDIS_ROUTE_KEY_PREFIX = "stadiumx:nav:route:";

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final NavigationMetrics metrics;
    private final Duration ttl;
    private final int maxLocalEntries;

    private final Map<UUID, CachedRouteEntry> localCache;

    public NavigationRouteCache() {
        this(null, new ObjectMapper(), new NavigationMetrics(), Duration.ofMinutes(30), 10_000);
    }

    public NavigationRouteCache(
            StringRedisTemplate redisTemplate,
            ObjectMapper objectMapper,
            NavigationMetrics metrics,
            Duration ttl,
            int maxLocalEntries
    ) {
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper().findAndRegisterModules();
        this.metrics = metrics != null ? metrics : new NavigationMetrics();
        this.ttl = ttl != null ? ttl : Duration.ofMinutes(30);
        this.maxLocalEntries = Math.max(10, maxLocalEntries);
        this.localCache = new LinkedHashMap<>(128, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<UUID, CachedRouteEntry> eldest) {
                return size() > NavigationRouteCache.this.maxLocalEntries;
            }
        };
    }

    @Autowired
    public NavigationRouteCache(
            ObjectProvider<StringRedisTemplate> redisTemplateProvider,
            ObjectMapper objectMapper,
            NavigationMetrics metrics,
            @Value("${stadiumx.navigation.route-cache.ttl-seconds:1800}") long ttlSeconds,
            @Value("${stadiumx.navigation.route-cache.max-local-entries:10000}") int maxLocalEntries
    ) {
        this(
                redisTemplateProvider != null ? redisTemplateProvider.getIfAvailable() : null,
                objectMapper,
                metrics,
                Duration.ofSeconds(Math.max(1, ttlSeconds)),
                maxLocalEntries
        );
    }

    public void put(UUID routeId, RouteResponse response, String ownerUid, boolean privileged) {
        if (routeId == null || response == null || ownerUid == null || ownerUid.isBlank()) {
            // Do not cache anonymous routes for cross-request GET retrieval
            return;
        }
        CachedRouteEntry entry = new CachedRouteEntry(response, ownerUid, privileged, Instant.now().plus(ttl));

        synchronized (localCache) {
            localCache.put(routeId, entry);
        }

        if (redisTemplate != null) {
            try {
                String json = objectMapper.writeValueAsString(entry);
                redisTemplate.opsForValue().set(REDIS_ROUTE_KEY_PREFIX + routeId, json, ttl);
            } catch (Exception ex) {
                metrics.recordRedisFailure();
                log.warn("Failed to persist route {} to Redis cache (retained in bounded local cache): {}",
                        routeId, ex.getMessage());
            }
        }
    }

    public Optional<CachedRouteEntry> get(UUID routeId) {
        if (routeId == null) {
            return Optional.empty();
        }

        Instant now = Instant.now();
        CachedRouteEntry local;
        synchronized (localCache) {
            local = localCache.get(routeId);
            if (local != null && now.isAfter(local.expiresAt())) {
                localCache.remove(routeId);
                local = null;
            }
        }
        if (local != null) {
            return Optional.of(local);
        }

        if (redisTemplate != null) {
            try {
                String json = redisTemplate.opsForValue().get(REDIS_ROUTE_KEY_PREFIX + routeId);
                if (json != null && !json.isBlank()) {
                    CachedRouteEntry parsed = objectMapper.readValue(json, CachedRouteEntry.class);
                    if (parsed != null && !now.isAfter(parsed.expiresAt())) {
                        synchronized (localCache) {
                            localCache.put(routeId, parsed);
                        }
                        return Optional.of(parsed);
                    }
                }
            } catch (Exception ex) {
                metrics.recordRedisFailure();
                log.warn("Failed to read route {} from Redis cache: {}", routeId, ex.getMessage());
            }
        }

        return Optional.empty();
    }

    public int localSize() {
        synchronized (localCache) {
            return localCache.size();
        }
    }

    public record CachedRouteEntry(
            RouteResponse response,
            String ownerUid,
            boolean privileged,
            Instant expiresAt
    ) {
    }
}
