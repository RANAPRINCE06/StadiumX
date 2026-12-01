package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.internal.NavigationDirectedEdge;
import com.stadiumx.navigation.internal.NavigationEdgeWeightCalculator;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class NavigationEdgeWeightCalculatorTest {

    private NavigationEdgeWeightCalculator calculator;
    private Map<UUID, NavigationNodeDto> nodeMap;
    private UUID uId;
    private UUID vId;

    @BeforeEach
    void setUp() {
        calculator = new NavigationEdgeWeightCalculator();
        nodeMap = new HashMap<>();
        uId = UUID.randomUUID();
        vId = UUID.randomUUID();
        nodeMap.put(uId, createNode(uId, 0.0, 0.0, 0.0));
        nodeMap.put(vId, createNode(vId, 10.0, 0.0, 0.0));
    }

    @Test
    @DisplayName("Closed traversal edge must return Double.POSITIVE_INFINITY")
    void testClosedEdgeReturnsInfinity() {
        NavigationDirectedEdge edge = new NavigationDirectedEdge(
                UUID.randomUUID(), uId, vId, 25.0, "WALKING", true, "CLOSED", "PUBLISHED", "{}", "WALKWAY"
        );

        double weight = calculator.calculateWeight(edge, nodeMap, RoutePreferences.defaultPreferences());
        assertTrue(Double.isInfinite(weight));
    }

    @Test
    @DisplayName("Restricted traversal edge must block normal pedestrians but permit staff")
    void testRestrictedEdgeEnforcesTravelMode() {
        NavigationDirectedEdge edge = new NavigationDirectedEdge(
                UUID.randomUUID(), uId, vId, 25.0, "WALKING", true, "RESTRICTED", "PUBLISHED", "{}", "WALKWAY"
        );

        // Standard walk should be blocked
        double fanWeight = calculator.calculateWeight(edge, nodeMap, RoutePreferences.defaultPreferences());
        assertTrue(Double.isInfinite(fanWeight));

        // Staff mode should be permitted
        RoutePreferences staffPrefs = new RoutePreferences(false, false, false, TravelMode.STAFF_ONLY, null, false);
        double staffWeight = calculator.calculateWeight(edge, nodeMap, staffPrefs);
        assertEquals(25.0, staffWeight, 1e-6);
    }

    @Test
    @DisplayName("Wheelchair travel mode must strictly block stairs and escalators with Double.POSITIVE_INFINITY")
    void testWheelchairModeBlocksStairsAndEscalators() {
        NavigationDirectedEdge stairEdge = new NavigationDirectedEdge(
                UUID.randomUUID(), uId, vId, 15.0, "WALKING", true, "OPEN", "PUBLISHED", "{}", "STAIRS"
        );
        NavigationDirectedEdge escalatorEdge = new NavigationDirectedEdge(
                UUID.randomUUID(), uId, vId, 20.0, "WALKING", true, "OPEN", "PUBLISHED", "{}", "ESCALATOR"
        );

        RoutePreferences wheelchair = RoutePreferences.wheelchairAccessible();

        assertTrue(Double.isInfinite(calculator.calculateWeight(stairEdge, nodeMap, wheelchair)));
        assertTrue(Double.isInfinite(calculator.calculateWeight(escalatorEdge, nodeMap, wheelchair)));
    }

    @Test
    @DisplayName("AvoidStairs preference applies severe penalty without infinite block")
    void testAvoidStairsAppliesSeverePenalty() {
        NavigationDirectedEdge stairEdge = new NavigationDirectedEdge(
                UUID.randomUUID(), uId, vId, 10.0, "WALKING", true, "OPEN", "PUBLISHED", "{}", "STAIRS"
        );

        RoutePreferences avoidStairs = new RoutePreferences(true, false, false, TravelMode.WALK, null, false);
        double weight = calculator.calculateWeight(stairEdge, nodeMap, avoidStairs);

        // Expected: 10.0 * 20.0 + 100.0 = 300.0
        assertEquals(300.0, weight, 1e-6);
        assertTrue(!Double.isInfinite(weight));
    }

    @Test
    @DisplayName("Ascending stairs has higher traversal penalty than descending stairs")
    void testStairsAscentVsDescentWeights() {
        nodeMap.put(uId, createNode(uId, 0.0, 0.0, 0.0)); // Ground (z=0)
        nodeMap.put(vId, createNode(vId, 0.0, 10.0, 6.0)); // Concourse (z=6m)

        NavigationDirectedEdge ascentEdge = new NavigationDirectedEdge(
                UUID.randomUUID(), uId, vId, 12.0, "WALKING", false, "OPEN", "PUBLISHED", "{}", "STAIRS"
        );
        NavigationDirectedEdge descentEdge = new NavigationDirectedEdge(
                UUID.randomUUID(), vId, uId, 12.0, "WALKING", false, "OPEN", "PUBLISHED", "{}", "STAIRS"
        );

        double ascentWeight = calculator.calculateWeight(ascentEdge, nodeMap, RoutePreferences.defaultPreferences());
        double descentWeight = calculator.calculateWeight(descentEdge, nodeMap, RoutePreferences.defaultPreferences());

        // Ascent: 12.0 * 1.5 + 6.0 * 2.0 = 18.0 + 12.0 = 30.0
        // Descent: 12.0 * 1.1 + 6.0 * 0.5 = 13.2 + 3.0 = 16.2
        assertEquals(30.0, ascentWeight, 1e-6);
        assertEquals(16.2, descentWeight, 1e-6);
        assertTrue(ascentWeight > descentWeight, "Ascent penalty must exceed descent penalty");
    }

    @Test
    @DisplayName("Elevator applies 25m wait penalty for standard pedestrians and 6m wait for preferElevator while preserving >= baseDistance")
    void testElevatorPreferences() {
        NavigationDirectedEdge elevatorEdge = new NavigationDirectedEdge(
                UUID.randomUUID(), uId, vId, 10.0, "WALKING", true, "OPEN", "PUBLISHED", "{}", "ELEVATOR"
        );

        // Standard walking: 10.0 + 25.0 = 35.0
        double defaultWeight = calculator.calculateWeight(elevatorEdge, nodeMap, RoutePreferences.defaultPreferences());
        assertEquals(35.0, defaultWeight, 1e-6);

        // Prefer elevator: 10.0 + 6.0 = 16.0 (>= 10.0 baseDistance, preserving admissibility)
        RoutePreferences preferElevator = new RoutePreferences(false, true, false, TravelMode.WALK, null, false);
        double preferredWeight = calculator.calculateWeight(elevatorEdge, nodeMap, preferElevator);
        assertEquals(16.0, preferredWeight, 1e-6);
        assertTrue(preferredWeight >= elevatorEdge.getBaseDistanceMeters());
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
