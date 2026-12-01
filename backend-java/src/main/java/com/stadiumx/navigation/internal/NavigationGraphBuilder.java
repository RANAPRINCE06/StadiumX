package com.stadiumx.navigation.internal;

import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.graph.DirectedWeightedMultigraph;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Builds immutable {@link NavigationGraph} snapshots backed by a {@link DirectedWeightedMultigraph}.
 * Supports parallel edges across distinct travel modes or vertical transit types between the same pair
 * of nodes while deduplicating identical edge signatures and rejecting self-loops.
 */
@Component
public class NavigationGraphBuilder {

    private static final Logger log = LoggerFactory.getLogger(NavigationGraphBuilder.class);

    private final StadiumPublicService stadiumPublicService;

    public NavigationGraphBuilder(StadiumPublicService stadiumPublicService) {
        this.stadiumPublicService = stadiumPublicService;
    }

    public NavigationGraph buildGraph(UUID stadiumId, boolean simulationMode) {
        return buildGraph(stadiumId, simulationMode, 0L);
    }

    public NavigationGraph buildGraph(UUID stadiumId, boolean simulationMode, long version) {
        log.info("Building navigation graph for stadiumId={}, simulationMode={}, version={}",
                stadiumId, simulationMode, version);

        List<StadiumLevelDto> levels = stadiumPublicService.getLevelsByStadiumId(stadiumId);
        Map<UUID, StadiumLevelDto> levelMap = new HashMap<>();
        for (StadiumLevelDto lvl : levels) {
            levelMap.put(lvl.id(), lvl);
        }

        SpatialCoordinateReferenceDto coordRef = null;
        try {
            coordRef = stadiumPublicService.getActiveCoordinateReference(stadiumId);
        } catch (Exception ex) {
            log.warn("Active coordinate reference not found for stadium {}: {}", stadiumId, ex.getMessage());
        }

        List<NavigationNodeDto> nodes = stadiumPublicService.getNavigationNodesByStadiumId(stadiumId, null, simulationMode);
        List<NavigationEdgeDto> edges = stadiumPublicService.getNavigationEdgesByStadiumId(stadiumId, simulationMode);

        Map<UUID, NavigationNodeDto> nodeMap = new HashMap<>();
        Graph<UUID, NavigationDirectedEdge> directedGraph = new DirectedWeightedMultigraph<>(NavigationDirectedEdge.class);

        // 1. Add Vertices
        for (NavigationNodeDto node : nodes) {
            if (!simulationMode && !isVerifiedProvenance(node.provenanceStatus())) {
                continue;
            }
            nodeMap.put(node.id(), node);
            directedGraph.addVertex(node.id());
        }

        // 2. Add Directed Edges with duplicate and self-loop protection
        Set<EdgeSignature> seenSignatures = new HashSet<>();
        int skippedDuplicates = 0;
        int skippedSelfLoops = 0;

        for (NavigationEdgeDto edge : edges) {
            if (edge.sourceNodeId() == null || edge.targetNodeId() == null) {
                continue;
            }
            if (edge.sourceNodeId().equals(edge.targetNodeId())) {
                skippedSelfLoops++;
                log.warn("Rejected self-loop navigation edge {} on node {}", edge.id(), edge.sourceNodeId());
                continue;
            }
            if (!directedGraph.containsVertex(edge.sourceNodeId()) || !directedGraph.containsVertex(edge.targetNodeId())) {
                continue;
            }
            if (!simulationMode && !isVerifiedProvenance(edge.provenanceStatus())) {
                continue;
            }

            String edgeType = resolveEdgeType(edge, nodeMap);
            String travelMode = edge.travelMode() != null ? edge.travelMode().toUpperCase() : "WALKING";
            double baseDistance = edge.distanceMeters() != null ? edge.distanceMeters().doubleValue() : 1.0;

            EdgeSignature forwardSig = new EdgeSignature(edge.sourceNodeId(), edge.targetNodeId(), travelMode, edgeType);
            if (!seenSignatures.add(forwardSig)) {
                skippedDuplicates++;
                log.warn("Skipped duplicate directed edge signature {} (edgeId={})", forwardSig, edge.id());
            } else {
                NavigationDirectedEdge forwardEdge = new NavigationDirectedEdge(
                        edge.id(),
                        edge.sourceNodeId(),
                        edge.targetNodeId(),
                        baseDistance,
                        travelMode,
                        edge.isBidirectional(),
                        false,
                        edge.traversalStatus(),
                        edge.provenanceStatus(),
                        edge.accessibilityAttributes(),
                        edgeType
                );
                if (directedGraph.addEdge(edge.sourceNodeId(), edge.targetNodeId(), forwardEdge)) {
                    directedGraph.setEdgeWeight(forwardEdge, baseDistance);
                }
            }

            if (edge.isBidirectional()) {
                EdgeSignature reverseSig = new EdgeSignature(edge.targetNodeId(), edge.sourceNodeId(), travelMode, edgeType);
                if (!seenSignatures.add(reverseSig)) {
                    skippedDuplicates++;
                    log.warn("Skipped duplicate reverse directed edge signature {} (edgeId={})", reverseSig, edge.id());
                } else {
                    NavigationDirectedEdge reverseEdge = new NavigationDirectedEdge(
                            edge.id(),
                            edge.targetNodeId(),
                            edge.sourceNodeId(),
                            baseDistance,
                            travelMode,
                            true,
                            true,
                            edge.traversalStatus(),
                            edge.provenanceStatus(),
                            edge.accessibilityAttributes(),
                            edgeType
                    );
                    if (directedGraph.addEdge(edge.targetNodeId(), edge.sourceNodeId(), reverseEdge)) {
                        directedGraph.setEdgeWeight(reverseEdge, baseDistance);
                    }
                }
            }
        }

        NavigationGraph snapshot = new NavigationGraph(
                stadiumId, simulationMode, version, directedGraph, nodeMap, levelMap, coordRef
        );

        log.info("Built navigation graph for stadium {}: version={}, vertices={}, edges={}, heuristicAdmissible={}, skippedDuplicates={}, skippedSelfLoops={}",
                stadiumId, version, directedGraph.vertexSet().size(), directedGraph.edgeSet().size(),
                snapshot.isEuclideanHeuristicAdmissible(), skippedDuplicates, skippedSelfLoops);

        return snapshot;
    }

    private boolean isVerifiedProvenance(String provenanceStatus) {
        return "PUBLISHED".equalsIgnoreCase(provenanceStatus) || "VERIFIED".equalsIgnoreCase(provenanceStatus);
    }

    private String resolveEdgeType(NavigationEdgeDto edge, Map<UUID, NavigationNodeDto> nodeMap) {
        NavigationEdgeAttributes attrs = NavigationEdgeAttributes.parse(edge.accessibilityAttributes());
        if (attrs.stairs()) {
            return "STAIRS";
        }
        if (attrs.elevator()) {
            return "ELEVATOR";
        }
        if (attrs.escalator()) {
            return "ESCALATOR";
        }
        if (attrs.ramp()) {
            return "RAMP";
        }

        NavigationNodeDto u = nodeMap.get(edge.sourceNodeId());
        NavigationNodeDto v = nodeMap.get(edge.targetNodeId());
        if (u != null && v != null) {
            String uType = u.nodeType() != null ? u.nodeType().toUpperCase() : "";
            String vType = v.nodeType() != null ? v.nodeType().toUpperCase() : "";

            if (isStairNode(uType) && isStairNode(vType)) {
                return "STAIRS";
            }
            if (isElevatorNode(uType) && isElevatorNode(vType)) {
                return "ELEVATOR";
            }
            if (isEscalatorNode(uType) && isEscalatorNode(vType)) {
                return "ESCALATOR";
            }
            if (isRampNode(uType) && isRampNode(vType)) {
                return "RAMP";
            }
        }

        return "WALKWAY";
    }

    private boolean isStairNode(String type) {
        return "STAIR_LANDING".equals(type) || "STAIRCASE".equals(type);
    }

    private boolean isElevatorNode(String type) {
        return "ELEVATOR_LOBBY".equals(type) || "ELEVATOR".equals(type);
    }

    private boolean isEscalatorNode(String type) {
        return "ESCALATOR_LANDING".equals(type) || "ESCALATOR".equals(type);
    }

    private boolean isRampNode(String type) {
        return "RAMP_START".equals(type) || "RAMP_END".equals(type) || "RAMP".equals(type);
    }

    private record EdgeSignature(UUID sourceNodeId, UUID targetNodeId, String travelMode, String edgeType) {
    }
}
