package com.stadiumx.navigation.internal;

import com.stadiumx.navigation.api.dto.RouteEdgeDto;
import com.stadiumx.navigation.api.dto.RouteNodeDto;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.api.dto.TurnInstructionDto;
import com.stadiumx.navigation.api.dto.TurnType;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class TurnByTurnGenerator {

    public List<TurnInstructionDto> generateInstructions(
            List<RouteNodeDto> nodes,
            List<RouteEdgeDto> edges,
            Map<UUID, StadiumLevelDto> levelMap,
            TravelMode travelMode
    ) {
        List<TurnInstructionDto> instructions = new ArrayList<>();
        if (nodes == null || nodes.isEmpty()) {
            return instructions;
        }

        double walkingSpeed = travelMode == TravelMode.WHEELCHAIR ? 1.0 : 1.2; // m/s
        double cumulativeDist = 0.0;
        int step = 1;

        // 1. Departure Instruction
        RouteNodeDto start = nodes.get(0);
        String startLevel = getLevelName(start.levelId(), levelMap);
        instructions.add(new TurnInstructionDto(
                step++,
                TurnType.DEPART,
                "Depart from " + start.nodeCode() + " on " + startLevel,
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                0,
                startLevel,
                startLevel,
                start.nodeCode()
        ));

        if (nodes.size() == 1) {
            // Already at destination
            instructions.add(new TurnInstructionDto(
                    step,
                    TurnType.ARRIVE,
                    "Arrived at destination " + start.nodeCode(),
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                    0,
                    startLevel,
                    startLevel,
                    start.nodeCode()
            ));
            return instructions;
        }

        // 2. Traversal Steps
        for (int i = 0; i < edges.size(); i++) {
            RouteEdgeDto edge = edges.get(i);
            RouteNodeDto currNode = nodes.get(i);
            RouteNodeDto nextNode = nodes.get(i + 1);

            double edgeDist = edge.distanceMeters() != null ? edge.distanceMeters().doubleValue() : 1.0;
            cumulativeDist += edgeDist;

            String currLevel = getLevelName(currNode.levelId(), levelMap);
            String nextLevel = getLevelName(nextNode.levelId(), levelMap);

            TurnType turnType = determineTurnType(i, nodes, edges);
            String instructionText = buildInstructionText(turnType, currNode, nextNode, currLevel, nextLevel, edgeDist);
            int durationSecs = calculateStepDuration(turnType, edgeDist, walkingSpeed);

            instructions.add(new TurnInstructionDto(
                    step++,
                    turnType,
                    instructionText,
                    BigDecimal.valueOf(edgeDist).setScale(2, RoundingMode.HALF_UP),
                    BigDecimal.valueOf(cumulativeDist).setScale(2, RoundingMode.HALF_UP),
                    durationSecs,
                    currLevel,
                    nextLevel,
                    nextNode.nodeCode()
            ));
        }

        // 3. Arrival Instruction
        RouteNodeDto dest = nodes.get(nodes.size() - 1);
        String destLevel = getLevelName(dest.levelId(), levelMap);
        instructions.add(new TurnInstructionDto(
                step,
                TurnType.ARRIVE,
                "Arrive at destination: " + dest.nodeCode() + " (" + dest.nodeType() + ") on " + destLevel,
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                BigDecimal.valueOf(cumulativeDist).setScale(2, RoundingMode.HALF_UP),
                0,
                destLevel,
                destLevel,
                dest.nodeCode()
        ));

        return instructions;
    }

    private TurnType determineTurnType(int edgeIndex, List<RouteNodeDto> nodes, List<RouteEdgeDto> edges) {
        RouteEdgeDto edge = edges.get(edgeIndex);
        RouteNodeDto curr = nodes.get(edgeIndex);
        RouteNodeDto next = nodes.get(edgeIndex + 1);

        String edgeType = edge.edgeType() != null ? edge.edgeType().toUpperCase() : "WALKWAY";

        // Vertical Transitions
        if ("STAIRS".equals(edgeType)) {
            double dz = next.elevationMeters() != null && curr.elevationMeters() != null
                    ? next.elevationMeters().doubleValue() - curr.elevationMeters().doubleValue()
                    : 0.0;
            return dz >= 0 ? TurnType.CLIMB_STAIRS : TurnType.DESCEND_STAIRS;
        }
        if ("ELEVATOR".equals(edgeType)) {
            return TurnType.TAKE_ELEVATOR;
        }
        if ("RAMP".equals(edgeType)) {
            return TurnType.TAKE_RAMP;
        }
        if ("ESCALATOR".equals(edgeType)) {
            return TurnType.TAKE_ESCALATOR;
        }

        // Level change fallback
        if (curr.levelId() != null && next.levelId() != null && !curr.levelId().equals(next.levelId())) {
            return TurnType.CHANGE_LEVEL;
        }

        // Horizontal Turn Calculation
        if (edgeIndex == 0) {
            return TurnType.STRAIGHT;
        }

        RouteNodeDto prev = nodes.get(edgeIndex - 1);
        if (prev.localX() == null || prev.localY() == null ||
                curr.localX() == null || curr.localY() == null ||
                next.localX() == null || next.localY() == null) {
            return TurnType.STRAIGHT;
        }

        double v1x = curr.localX() - prev.localX();
        double v1y = curr.localY() - prev.localY();
        double v2x = next.localX() - curr.localX();
        double v2y = next.localY() - curr.localY();

        double theta1 = Math.atan2(v1y, v1x);
        double theta2 = Math.atan2(v2y, v2x);
        double deltaTheta = theta2 - theta1;

        // Negate to convert Cartesian angle delta (where clockwise is negative) into navigation turn direction (where turning right is positive)
        double degrees = -Math.toDegrees(deltaTheta);
        while (degrees > 180) degrees -= 360;
        while (degrees <= -180) degrees += 360;

        if (Math.abs(degrees) < 25.0) {
            return TurnType.STRAIGHT;
        } else if (degrees >= 25.0 && degrees < 65.0) {
            return TurnType.SLIGHT_RIGHT;
        } else if (degrees >= 65.0 && degrees < 125.0) {
            return TurnType.TURN_RIGHT;
        } else if (degrees >= 125.0) {
            return TurnType.SHARP_RIGHT;
        } else if (degrees <= -25.0 && degrees > -65.0) {
            return TurnType.SLIGHT_LEFT;
        } else if (degrees <= -65.0 && degrees > -125.0) {
            return TurnType.TURN_LEFT;
        } else {
            return TurnType.SHARP_LEFT;
        }
    }

    private String buildInstructionText(
            TurnType turnType,
            RouteNodeDto curr,
            RouteNodeDto next,
            String currLevel,
            String nextLevel,
            double edgeDist
    ) {
        String distStr = String.format("%.0fm", edgeDist);
        return switch (turnType) {
            case CLIMB_STAIRS -> "Climb stairs from " + currLevel + " to " + nextLevel + " towards " + next.nodeCode();
            case DESCEND_STAIRS -> "Descend stairs from " + currLevel + " to " + nextLevel + " towards " + next.nodeCode();
            case TAKE_ELEVATOR -> "Take elevator to " + nextLevel + " towards " + next.nodeCode();
            case TAKE_RAMP -> "Take access ramp for " + distStr + " towards " + next.nodeCode();
            case TAKE_ESCALATOR -> "Take escalator to " + nextLevel + " towards " + next.nodeCode();
            case CHANGE_LEVEL -> "Change level from " + currLevel + " to " + nextLevel + " towards " + next.nodeCode();
            case SLIGHT_RIGHT -> "Bear slight right and continue for " + distStr + " towards " + next.nodeCode();
            case TURN_RIGHT -> "Turn right and continue for " + distStr + " towards " + next.nodeCode();
            case SHARP_RIGHT -> "Make a sharp right turn towards " + next.nodeCode();
            case SLIGHT_LEFT -> "Bear slight left and continue for " + distStr + " towards " + next.nodeCode();
            case TURN_LEFT -> "Turn left and continue for " + distStr + " towards " + next.nodeCode();
            case SHARP_LEFT -> "Make a sharp left turn towards " + next.nodeCode();
            default -> "Continue straight for " + distStr + " towards " + next.nodeCode();
        };
    }

    private int calculateStepDuration(TurnType turnType, double distMeters, double baseSpeed) {
        return switch (turnType) {
            case CLIMB_STAIRS -> (int) Math.ceil(distMeters / 0.5); // Slower climbing speed
            case DESCEND_STAIRS -> (int) Math.ceil(distMeters / 0.8);
            case TAKE_ELEVATOR -> (int) Math.ceil(15 + distMeters / 1.0); // 15s wait + transit
            case TAKE_ESCALATOR -> (int) Math.ceil(distMeters / 0.7);
            default -> (int) Math.ceil(distMeters / baseSpeed);
        };
    }

    private String getLevelName(UUID levelId, Map<UUID, StadiumLevelDto> levelMap) {
        if (levelId == null) return "Ground";
        StadiumLevelDto lvl = levelMap.get(levelId);
        return lvl != null && lvl.name() != null ? lvl.name() : "Level " + levelId.toString().substring(0, 4);
    }
}
