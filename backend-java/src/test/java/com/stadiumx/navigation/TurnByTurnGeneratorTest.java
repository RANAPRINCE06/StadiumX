package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.stadiumx.navigation.api.dto.RouteEdgeDto;
import com.stadiumx.navigation.api.dto.RouteNodeDto;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.api.dto.TurnInstructionDto;
import com.stadiumx.navigation.api.dto.TurnType;
import com.stadiumx.navigation.internal.TurnByTurnGenerator;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class TurnByTurnGeneratorTest {

    private TurnByTurnGenerator generator;
    private Map<UUID, StadiumLevelDto> levelMap;
    private UUID groundLevelId;
    private UUID upperLevelId;

    @BeforeEach
    void setUp() {
        generator = new TurnByTurnGenerator();
        levelMap = new HashMap<>();
        groundLevelId = UUID.randomUUID();
        upperLevelId = UUID.randomUUID();

        levelMap.put(groundLevelId, new StadiumLevelDto(groundLevelId, UUID.randomUUID(), 0, "Ground Concourse", BigDecimal.ZERO, "OUTDOOR", "{}", "ACTIVE"));
        levelMap.put(upperLevelId, new StadiumLevelDto(upperLevelId, UUID.randomUUID(), 1, "Level 1 Club Tier", BigDecimal.valueOf(6.5), "INDOOR", "{}", "ACTIVE"));
    }

    @Test
    @DisplayName("Generates departure, turn right, and arrival instructions accurately")
    void testHorizontalPathGuidance() {
        // Node 0: (0, 0), Node 1: (0, 20) [going North], Node 2: (30, 20) [turned East/Right]
        UUID n0 = UUID.randomUUID();
        UUID n1 = UUID.randomUUID();
        UUID n2 = UUID.randomUUID();

        RouteNodeDto node0 = new RouteNodeDto(n0, "GATE-1", "GATE", groundLevelId, 0, 0.0, 0.0, BigDecimal.ZERO, 0.0, 0.0, 0.0);
        RouteNodeDto node1 = new RouteNodeDto(n1, "JUNC-A", "CONCOURSE_INTERSECTION", groundLevelId, 0, 0.0, 20.0, BigDecimal.ZERO, 0.0, 0.0, -20.0);
        RouteNodeDto node2 = new RouteNodeDto(n2, "SEC-101", "SECTOR_PORTAL", groundLevelId, 0, 30.0, 20.0, BigDecimal.ZERO, 30.0, 0.0, -20.0);

        RouteEdgeDto edge0 = new RouteEdgeDto(UUID.randomUUID(), n0, n1, BigDecimal.valueOf(20.0), "WALKING", "WALKWAY", "OPEN", true);
        RouteEdgeDto edge1 = new RouteEdgeDto(UUID.randomUUID(), n1, n2, BigDecimal.valueOf(30.0), "WALKING", "WALKWAY", "OPEN", true);

        List<TurnInstructionDto> instructions = generator.generateInstructions(
                List.of(node0, node1, node2),
                List.of(edge0, edge1),
                levelMap,
                TravelMode.WALK
        );

        // 4 instructions: DEPART -> STRAIGHT -> TURN_RIGHT -> ARRIVE
        assertEquals(4, instructions.size());

        assertEquals(TurnType.DEPART, instructions.get(0).turnType());
        assertTrue(instructions.get(0).instructionText().contains("Depart from GATE-1"));

        assertEquals(TurnType.STRAIGHT, instructions.get(1).turnType());
        assertTrue(instructions.get(1).instructionText().contains("20m"));

        assertEquals(TurnType.TURN_RIGHT, instructions.get(2).turnType());
        assertTrue(instructions.get(2).instructionText().contains("Turn right"));

        assertEquals(TurnType.ARRIVE, instructions.get(3).turnType());
        assertTrue(instructions.get(3).instructionText().contains("Arrive at destination: SEC-101"));
    }

    @Test
    @DisplayName("Generates explicit stair climbing and elevator transition instructions")
    void testVerticalTransitionsGuidance() {
        UUID n0 = UUID.randomUUID();
        UUID n1 = UUID.randomUUID();

        RouteNodeDto groundStair = new RouteNodeDto(n0, "STAIR-G", "STAIR_LANDING", groundLevelId, 0, 10.0, 10.0, BigDecimal.ZERO, 10.0, 0.0, -10.0);
        RouteNodeDto upperStair = new RouteNodeDto(n1, "STAIR-L1", "STAIR_LANDING", upperLevelId, 1, 10.0, 15.0, BigDecimal.valueOf(6.5), 10.0, 6.5, -15.0);

        RouteEdgeDto stairEdge = new RouteEdgeDto(UUID.randomUUID(), n0, n1, BigDecimal.valueOf(12.0), "WALKING", "STAIRS", "OPEN", false);

        List<TurnInstructionDto> instructions = generator.generateInstructions(
                List.of(groundStair, upperStair),
                List.of(stairEdge),
                levelMap,
                TravelMode.WALK
        );

        assertEquals(3, instructions.size());
        assertEquals(TurnType.DEPART, instructions.get(0).turnType());
        assertEquals(TurnType.CLIMB_STAIRS, instructions.get(1).turnType());
        assertTrue(instructions.get(1).instructionText().contains("Climb stairs from Ground Concourse to Level 1 Club Tier"));
        assertEquals(TurnType.ARRIVE, instructions.get(2).turnType());
    }
}
