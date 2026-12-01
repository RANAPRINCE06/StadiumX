package com.stadiumx.navigation.internal;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.concurrent.atomic.LongAdder;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Thread-safe observability counters for navigation graph caching, Redis resilience,
 * Dijkstra fallbacks, and security audit rejections.
 */
@Component
public class NavigationMetrics {

    private final LongAdder graphCacheHits = new LongAdder();
    private final LongAdder graphCacheMisses = new LongAdder();
    private final LongAdder graphCacheInvalidations = new LongAdder();
    private final LongAdder staleBuildsDiscarded = new LongAdder();
    private final LongAdder redisFallbackEvents = new LongAdder();
    private final LongAdder redisFailures = new LongAdder();
    private final LongAdder dijkstraFallbacks = new LongAdder();
    private final LongAdder unauthorizedAttempts = new LongAdder();

    private final Counter mcCacheHits;
    private final Counter mcCacheMisses;
    private final Counter mcInvalidations;
    private final Counter mcStaleDiscards;
    private final Counter mcRedisFallbacks;
    private final Counter mcRedisFailures;
    private final Counter mcDijkstraFallbacks;
    private final Counter mcUnauthorizedAttempts;

    public NavigationMetrics() {
        this((MeterRegistry) null);
    }

    @Autowired
    public NavigationMetrics(ObjectProvider<MeterRegistry> meterRegistryProvider) {
        this(meterRegistryProvider != null ? meterRegistryProvider.getIfAvailable() : null);
    }

    public NavigationMetrics(MeterRegistry registry) {
        if (registry != null) {
            this.mcCacheHits = registry.counter("stadiumx.navigation.graph.cache.hits");
            this.mcCacheMisses = registry.counter("stadiumx.navigation.graph.cache.misses");
            this.mcInvalidations = registry.counter("stadiumx.navigation.graph.cache.invalidations");
            this.mcStaleDiscards = registry.counter("stadiumx.navigation.graph.cache.stale_discards");
            this.mcRedisFallbacks = registry.counter("stadiumx.navigation.cache.redis.fallbacks");
            this.mcRedisFailures = registry.counter("stadiumx.navigation.cache.redis.failures");
            this.mcDijkstraFallbacks = registry.counter("stadiumx.navigation.pathfinding.dijkstra_fallbacks");
            this.mcUnauthorizedAttempts = registry.counter("stadiumx.navigation.security.unauthorized_attempts");
        } else {
            this.mcCacheHits = null;
            this.mcCacheMisses = null;
            this.mcInvalidations = null;
            this.mcStaleDiscards = null;
            this.mcRedisFallbacks = null;
            this.mcRedisFailures = null;
            this.mcDijkstraFallbacks = null;
            this.mcUnauthorizedAttempts = null;
        }
    }

    public void recordGraphCacheHit() {
        graphCacheHits.increment();
        if (mcCacheHits != null) mcCacheHits.increment();
    }

    public void recordGraphCacheMiss() {
        graphCacheMisses.increment();
        if (mcCacheMisses != null) mcCacheMisses.increment();
    }

    public void recordGraphInvalidation() {
        graphCacheInvalidations.increment();
        if (mcInvalidations != null) mcInvalidations.increment();
    }

    public void recordStaleBuildDiscarded() {
        staleBuildsDiscarded.increment();
        if (mcStaleDiscards != null) mcStaleDiscards.increment();
    }

    public void recordRedisFallback() {
        redisFallbackEvents.increment();
        if (mcRedisFallbacks != null) mcRedisFallbacks.increment();
    }

    public void recordRedisFailure() {
        redisFailures.increment();
        if (mcRedisFailures != null) mcRedisFailures.increment();
    }

    public void recordDijkstraFallback() {
        dijkstraFallbacks.increment();
        if (mcDijkstraFallbacks != null) mcDijkstraFallbacks.increment();
    }

    public void recordUnauthorizedAttempt() {
        unauthorizedAttempts.increment();
        if (mcUnauthorizedAttempts != null) mcUnauthorizedAttempts.increment();
    }

    public long getGraphCacheHits() {
        return graphCacheHits.sum();
    }

    public long getGraphCacheMisses() {
        return graphCacheMisses.sum();
    }

    public long getGraphCacheInvalidations() {
        return graphCacheInvalidations.sum();
    }

    public long getStaleBuildsDiscarded() {
        return staleBuildsDiscarded.sum();
    }

    public long getRedisFallbackEvents() {
        return redisFallbackEvents.sum();
    }

    public long getRedisFailures() {
        return redisFailures.sum();
    }

    public long getDijkstraFallbacks() {
        return dijkstraFallbacks.sum();
    }

    public long getUnauthorizedAttempts() {
        return unauthorizedAttempts.sum();
    }
}
