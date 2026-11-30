package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.stadiumx.navigation.internal.AdmissibleEuclideanHeuristic;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AdmissibleEuclideanHeuristicTest {

    @Test
    @DisplayName("Identical source and target vertices must return exactly zero cost")
    void testIdenticalVerticesReturnZero() {
        UUID u = UUID.randomUUID();
        Map<UUID, NavigationNodeDto> map = new HashMap<>();
        map.put(u, createNode(u, 10.0, 20.0, 5.0));

        AdmissibleEuclideanHeuristic heuristic = new AdmissibleEuclideanHeuristic(map);
        assertEquals(0.0, heuristic.getCostEstimate(u, u), 1e-9);
    }

    @Test
    @DisplayName("Computes exact 3D straight-line Euclidean distance between two nodes")
    void test3DEuclideanDistanceComputation() {
        UUID u = UUID.randomUUID();
        UUID v = UUID.randomUUID();

        // 3D displacement: dx = 3.0, dy = 4.0, dz = 12.0
        // Expected distance = sqrt(3^2 + 4^2 + 12^2) = sqrt(9 + 16 + 144) = sqrt(169) = 13.0
        Map<UUID, NavigationNodeDto> map = new HashMap<>();
        map.put(u, createNode(u, 0.0, 0.0, 0.0));
        map.put(v, createNode(v, 3.0, 4.0, 12.0));

        AdmissibleEuclideanHeuristic heuristic = new AdmissibleEuclideanHeuristic(map);
        double est = heuristic.getCostEstimate(u, v);

        assertEquals(13.0, est, 1e-6);
    }

    @Test
    @DisplayName("Heuristic is strictly admissible and never overestimates physical path length")
    void testAdmissibilityInvariant() {
        UUID u = UUID.randomUUID();
        UUID v = UUID.randomUUID();

        Map<UUID, NavigationNodeDto> map = new HashMap<>();
        map.put(u, createNode(u, 10.0, 10.0, 0.0));
        map.put(v, createNode(v, 40.0, 50.0, 0.0)); // dx=30, dy=40 -> Euclidean = 50.0m

        AdmissibleEuclideanHeuristic heuristic = new AdmissibleEuclideanHeuristic(map);
        double straightLine = heuristic.getCostEstimate(u, v);

        double actualPathDistance = 65.0; // Concourse curved corridor
        assertTrue(straightLine <= actualPathDistance,
                "Admissibility violated: heuristic (" + straightLine + ") > path (" + actualPathDistance + ")");
    }

    private NavigationNodeDto createNode(UUID id, double x, double y, double z) {
        return new NavigationNodeDto(
                id,
                UUID.randomUUID(),
                UUID.randomUUID(),
                "NODE-" + id.toString().substring(0, 4),
                "WAYPOINT",
                x,
                y,
                BigDecimal.valueOf(z),
                "{}",
                "ACTIVE",
                "VERIFIED",
                Instant.now()
        );
    }
}
