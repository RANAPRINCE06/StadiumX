package com.stadiumx.navigation.internal;

import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.graph.SimpleDirectedWeightedGraph;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class NavigationGraphBuilder {

    private static final Logger log = LoggerFactory.getLogger(NavigationGraphBuilder.class);

    private final StadiumPublicService stadiumPublicService;

    public NavigationGraphBuilder(StadiumPublicService stadiumPublicService) {
        this.stadiumPublicService = stadiumPublicService;
    }

    public NavigationGraph buildGraph(UUID stadiumId, boolean simulationMode) {
        log.info("Building navigation graph for stadiumId={}, simulationMode={}", stadiumId, simulationMode);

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
        Graph<UUID, NavigationDirectedEdge> directedGraph = new SimpleDirectedWeightedGraph<>(NavigationDirectedEdge.class);

        // 1. Add Vertices
        for (NavigationNodeDto node : nodes) {
            // In live mode, exclude any nodes not PUBLISHED or VERIFIED
            if (!simulationMode) {
                String prov = node.provenanceStatus();
                if (!"PUBLISHED".equalsIgnoreCase(prov) && !"VERIFIED".equalsIgnoreCase(prov)) {
                    continue;
                }
            }
            nodeMap.put(node.id(), node);
            directedGraph.addVertex(node.id());
        }

        // 2. Add Directed Edges
        for (NavigationEdgeDto edge : edges) {
            // Verify endpoints exist in graph
            if (!directedGraph.containsVertex(edge.sourceNodeId()) || !directedGraph.containsVertex(edge.targetNodeId())) {
                continue;
            }

            // In live mode, exclude unverified edges
            if (!simulationMode) {
                String prov = edge.provenanceStatus();
                if (!"PUBLISHED".equalsIgnoreCase(prov) && !"VERIFIED".equalsIgnoreCase(prov)) {
                    continue;
                }
            }

            String edgeType = resolveEdgeType(edge, nodeMap);
            double baseDistance = edge.distanceMeters() != null ? edge.distanceMeters().doubleValue() : 1.0;

            // Forward directed edge
            NavigationDirectedEdge forwardEdge = new NavigationDirectedEdge(
                    edge.id(),
                    edge.sourceNodeId(),
                    edge.targetNodeId(),
                    baseDistance,
                    edge.travelMode(),
                    edge.isBidirectional(),
                    edge.traversalStatus(),
                    edge.provenanceStatus(),
                    edge.accessibilityAttributes(),
                    edgeType
            );

            if (directedGraph.addEdge(edge.sourceNodeId(), edge.targetNodeId(), forwardEdge)) {
                directedGraph.setEdgeWeight(forwardEdge, baseDistance);
            }

            // Reverse directed edge if bidirectional
            if (edge.isBidirectional()) {
                NavigationDirectedEdge reverseEdge = new NavigationDirectedEdge(
                        UUID.randomUUID(),
                        edge.targetNodeId(),
                        edge.sourceNodeId(),
                        baseDistance,
                        edge.travelMode(),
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

        log.info("Built navigation graph for stadium {}: vertices={}, edges={}",
                stadiumId, directedGraph.vertexSet().size(), directedGraph.edgeSet().size());

        return new NavigationGraph(stadiumId, simulationMode, directedGraph, nodeMap, levelMap, coordRef);
    }

    private String resolveEdgeType(NavigationEdgeDto edge, Map<UUID, NavigationNodeDto> nodeMap) {
        String accessAttr = edge.accessibilityAttributes() != null ? edge.accessibilityAttributes().toLowerCase() : "";
        if (accessAttr.contains("\"stairs\": true") || accessAttr.contains("\"stairs\":true")) {
            return "STAIRS";
        }
        if (accessAttr.contains("\"elevator\": true") || accessAttr.contains("\"elevator\":true")) {
            return "ELEVATOR";
        }
        if (accessAttr.contains("\"escalator\": true") || accessAttr.contains("\"escalator\":true")) {
            return "ESCALATOR";
        }
        if (accessAttr.contains("\"ramp\": true") || accessAttr.contains("\"ramp\":true")) {
            return "RAMP";
        }

        NavigationNodeDto u = nodeMap.get(edge.sourceNodeId());
        NavigationNodeDto v = nodeMap.get(edge.targetNodeId());
        if (u != null && v != null) {
            String uType = u.nodeType() != null ? u.nodeType().toUpperCase() : "";
            String vType = v.nodeType() != null ? v.nodeType().toUpperCase() : "";

            if ("STAIR_LANDING".equals(uType) && "STAIR_LANDING".equals(vType)) {
                return "STAIRS";
            }
            if ("ELEVATOR_LOBBY".equals(uType) && "ELEVATOR_LOBBY".equals(vType)) {
                return "ELEVATOR";
            }
            if ("ESCALATOR_LANDING".equals(uType) && "ESCALATOR_LANDING".equals(vType)) {
                return "ESCALATOR";
            }
            if (("RAMP_START".equals(uType) || "RAMP_END".equals(uType)) &&
                    ("RAMP_START".equals(vType) || "RAMP_END".equals(vType))) {
                return "RAMP";
            }
        }

        return "WALKWAY";
    }
}
