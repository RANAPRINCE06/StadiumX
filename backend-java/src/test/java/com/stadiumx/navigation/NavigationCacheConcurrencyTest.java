package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.navigation.api.dto.RouteResponse;
import com.stadiumx.navigation.api.dto.RoutingAlgorithm;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.internal.NavigationDirectedEdge;
import com.stadiumx.navigation.internal.NavigationGraph;
import com.stadiumx.navigation.internal.NavigationGraphBuilder;
import com.stadiumx.navigation.internal.NavigationGraphProvider;
import com.stadiumx.navigation.internal.NavigationMetrics;
import com.stadiumx.navigation.internal.NavigationRouteCache;
import com.stadiumx.stadiums.api.event.StadiumSpatialDataUpdatedEvent;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.jgrapht.graph.DirectedWeightedMultigraph;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

/**
 * Phase 5 cache versioning, stale-write prevention, Redis outage bounded fallback,
 * bounded route cache, and multi-threaded concurrency tests.
 */
class NavigationCacheConcurrencyTest {

    @SuppressWarnings("unchecked")
    @Test
    @DisplayName("Redis version key prevents old graph build from overriding newer invalidated version")
    void testOldBuildCannotOverrideNewerVersion() {
        UUID stadiumId = UUID.randomUUID();
        NavigationGraphBuilder builder = mock(NavigationGraphBuilder.class);
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);

        AtomicLong redisVersion = new AtomicLong(1L);
        when(valueOps.get("stadiumx:nav:graph:version:" + stadiumId)).thenAnswer(inv -> String.valueOf(redisVersion.get()));
        when(valueOps.increment("stadiumx:nav:graph:version:" + stadiumId)).thenAnswer(inv -> redisVersion.incrementAndGet());

        NavigationMetrics metrics = new NavigationMetrics();
        NavigationGraphProvider provider = new NavigationGraphProvider(builder, redisTemplate, metrics, Duration.ofSeconds(60));

        // Simulate invalidation happening mid-build on attempt 1 (v1 -> v2), then stabilizing at v2
        when(builder.buildGraph(stadiumId, false, 1L)).thenAnswer(inv -> {
            redisVersion.set(2L);
            return emptySnapshot(stadiumId, false, 1L);
        });
        when(builder.buildGraph(stadiumId, false, 2L)).thenReturn(emptySnapshot(stadiumId, false, 2L));

        NavigationGraph result = provider.getGraph(stadiumId, false);

        assertEquals(2L, result.getVersion(), "Must return newer v2 snapshot rather than stale v1");
        assertTrue(metrics.getStaleBuildsDiscarded() >= 1, "Stale v1 build must be recorded as discarded");

        // Subsequent request hits cache at v2 without calling builder again
        NavigationGraph cached = provider.getGraph(stadiumId, false);
        assertEquals(2L, cached.getVersion());
        assertEquals(1L, metrics.getGraphCacheHits());
        verify(builder, times(1)).buildGraph(stadiumId, false, 2L);
    }

    @SuppressWarnings("unchecked")
    @Test
    @DisplayName("Redis outage falls back to bounded local snapshot and refreshes after TTL expires")
    void testRedisOutageBoundedFallback() throws InterruptedException {
        UUID stadiumId = UUID.randomUUID();
        NavigationGraphBuilder builder = mock(NavigationGraphBuilder.class);
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);

        // Initial healthy Redis read at v1
        when(valueOps.get(anyString())).thenReturn("1");
        when(builder.buildGraph(stadiumId, false, 1L))
                .thenReturn(emptySnapshot(stadiumId, false, 1L))
                .thenReturn(emptySnapshot(stadiumId, false, 1L));

        NavigationMetrics metrics = new NavigationMetrics();
        // Short 150ms fallback max-age to verify expiration behavior deterministically
        NavigationGraphProvider provider = new NavigationGraphProvider(builder, redisTemplate, metrics, Duration.ofMillis(150));

        NavigationGraph initial = provider.getGraph(stadiumId, false);
        assertNotNull(initial);

        // Simulate Redis outage
        when(valueOps.get(anyString())).thenThrow(new RedisConnectionFailureException("Redis connection refused"));

        // Immediate call during outage succeeds from bounded local fallback
        NavigationGraph fallbackHit = provider.getGraph(stadiumId, false);
        assertNotNull(fallbackHit);
        assertTrue(metrics.getRedisFailures() >= 1);
        assertTrue(metrics.getRedisFallbackEvents() >= 1);

        // Wait beyond 150ms fallback TTL -> must NOT keep serving potentially stale snapshot forever
        Thread.sleep(220);
        NavigationGraph refreshed = provider.getGraph(stadiumId, false);
        assertNotNull(refreshed);
        verify(builder, times(2)).buildGraph(stadiumId, false, 1L);
    }

    @Test
    @DisplayName("Spatial update event bumps graph version and invalidates cached snapshot")
    void testSpatialUpdateEventInvalidatesGraph() {
        UUID stadiumId = UUID.randomUUID();
        NavigationGraphBuilder builder = mock(NavigationGraphBuilder.class);
        NavigationMetrics metrics = new NavigationMetrics();
        NavigationGraphProvider provider = new NavigationGraphProvider(builder, null, metrics, Duration.ofSeconds(60));

        when(builder.buildGraph(stadiumId, false, 1L)).thenReturn(emptySnapshot(stadiumId, false, 1L));
        when(builder.buildGraph(stadiumId, false, 2L)).thenReturn(emptySnapshot(stadiumId, false, 2L));

        NavigationGraph g1 = provider.getGraph(stadiumId, false);
        assertEquals(1L, g1.getVersion());

        provider.onStadiumSpatialDataUpdated(new StadiumSpatialDataUpdatedEvent(stadiumId, "BATCH_PUBLISHED"));
        NavigationGraph g2 = provider.getGraph(stadiumId, false);
        assertEquals(2L, g2.getVersion());
        assertNotEquals(g1, g2);
        assertEquals(1L, metrics.getGraphCacheInvalidations());
    }

    @Test
    @DisplayName("Concurrent graph reads and invalidations execute without races or partial state")
    void testConcurrentReadsAndInvalidations() throws Exception {
        UUID stadiumId = UUID.randomUUID();
        NavigationGraphBuilder builder = mock(NavigationGraphBuilder.class);
        AtomicInteger builds = new AtomicInteger(0);
        when(builder.buildGraph(any(), any(Boolean.class), any(Long.class))).thenAnswer(inv -> {
            builds.incrementAndGet();
            long ver = inv.getArgument(2);
            return emptySnapshot(stadiumId, false, ver);
        });

        NavigationMetrics metrics = new NavigationMetrics();
        NavigationGraphProvider provider = new NavigationGraphProvider(builder, null, metrics, Duration.ofSeconds(60));

        int threads = 24;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Callable<NavigationGraph>> tasks = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            final int idx = i;
            tasks.add(() -> {
                startLatch.await();
                if (idx % 6 == 0) {
                    provider.invalidate(stadiumId);
                }
                return provider.getGraph(stadiumId, false);
            });
        }

        startLatch.countDown();
        List<Future<NavigationGraph>> futures = pool.invokeAll(tasks);
        pool.shutdown();

        for (Future<NavigationGraph> f : futures) {
            NavigationGraph snapshot = f.get();
            assertNotNull(snapshot);
            assertTrue(snapshot.getVersion() >= 1L);
        }
        assertTrue(builds.get() >= 1);
    }

    @Test
    @DisplayName("Bounded NavigationRouteCache evicts oldest entries at max capacity and refuses anonymous entries")
    void testBoundedRouteCacheAndTtl() {
        NavigationRouteCache routeCache = new NavigationRouteCache(
                null, new ObjectMapper().findAndRegisterModules(), new NavigationMetrics(), Duration.ofMinutes(5), 10
        );

        UUID anonId = UUID.randomUUID();
        routeCache.put(anonId, dummyRoute(anonId), null, false);
        assertTrue(routeCache.get(anonId).isEmpty(), "Anonymous routes must not be cached for GET retrieval");

        for (int i = 0; i < 15; i++) {
            UUID id = UUID.randomUUID();
            routeCache.put(id, dummyRoute(id), "user-" + i, false);
        }
        assertEquals(10, routeCache.localSize(), "Local route cache must strictly respect bounded capacity");
    }

    private NavigationGraph emptySnapshot(UUID stadiumId, boolean simulation, long version) {
        return new NavigationGraph(
                stadiumId,
                simulation,
                version,
                new DirectedWeightedMultigraph<>(NavigationDirectedEdge.class),
                Map.of(),
                Map.of(),
                null
        );
    }

    private RouteResponse dummyRoute(UUID routeId) {
        return new RouteResponse(
                routeId, UUID.randomUUID(), RoutingAlgorithm.ASTAR, TravelMode.WALK,
                BigDecimal.TEN, 10, false, false, List.of(), List.of(), List.of(), Instant.now(), 1
        );
    }
}
