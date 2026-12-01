package com.stadiumx.navigation.internal;

import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.time.Instant;
import java.util.Collections;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.graph.AsUnmodifiableGraph;

/**
 * Immutable point-in-time snapshot of a stadium's navigation topology.
 */
public class NavigationGraph {

    private final UUID stadiumId;
    private final boolean simulationMode;
    private final long version;
    private final Instant loadedAt;
    private final Graph<UUID, NavigationDirectedEdge> graph;
    private final Map<UUID, NavigationNodeDto> nodeMap;
    private final Map<UUID, StadiumLevelDto> levelMap;
    private final SpatialCoordinateReferenceDto coordinateReference;
    private final boolean euclideanHeuristicAdmissible;

    public NavigationGraph(
            UUID stadiumId,
            boolean simulationMode,
            Graph<UUID, NavigationDirectedEdge> graph,
            Map<UUID, NavigationNodeDto> nodeMap,
            Map<UUID, StadiumLevelDto> levelMap,
            SpatialCoordinateReferenceDto coordinateReference
    ) {
        this(stadiumId, simulationMode, 0L, graph, nodeMap, levelMap, coordinateReference);
    }

    public NavigationGraph(
            UUID stadiumId,
            boolean simulationMode,
            long version,
            Graph<UUID, NavigationDirectedEdge> graph,
            Map<UUID, NavigationNodeDto> nodeMap,
            Map<UUID, StadiumLevelDto> levelMap,
            SpatialCoordinateReferenceDto coordinateReference
    ) {
        this.stadiumId = stadiumId;
        this.simulationMode = simulationMode;
        this.version = version;
        this.loadedAt = Instant.now();
        this.nodeMap = Collections.unmodifiableMap(nodeMap);
        this.levelMap = Collections.unmodifiableMap(levelMap);
        this.coordinateReference = coordinateReference;
        // Enforce runtime immutability on the cached graph snapshot
        this.graph = graph instanceof AsUnmodifiableGraph ? graph : new AsUnmodifiableGraph<>(graph);
        this.euclideanHeuristicAdmissible = verifyBaseDistanceLowerBound(this.graph, this.nodeMap);
    }

    private static boolean verifyBaseDistanceLowerBound(
            Graph<UUID, NavigationDirectedEdge> graph,
            Map<UUID, NavigationNodeDto> nodeMap
    ) {
        for (NavigationDirectedEdge edge : graph.edgeSet()) {
            NavigationNodeDto u = nodeMap.get(edge.getSourceNodeId());
            NavigationNodeDto v = nodeMap.get(edge.getTargetNodeId());
            if (!AdmissibleEuclideanHeuristic.hasValid3DCoordinates(u)
                    || !AdmissibleEuclideanHeuristic.hasValid3DCoordinates(v)) {
                return false;
            }
            double dist3D = AdmissibleEuclideanHeuristic.computeEuclidean3D(u, v);
            if (edge.getBaseDistanceMeters() + 1e-9 < dist3D) {
                return false;
            }
        }
        return true;
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public boolean isSimulationMode() {
        return simulationMode;
    }

    public long getVersion() {
        return version;
    }

    public Instant getLoadedAt() {
        return loadedAt;
    }

    public Graph<UUID, NavigationDirectedEdge> getGraph() {
        return graph;
    }

    public Map<UUID, NavigationNodeDto> getNodeMap() {
        return nodeMap;
    }

    public Map<UUID, StadiumLevelDto> getLevelMap() {
        return levelMap;
    }

    public SpatialCoordinateReferenceDto getCoordinateReference() {
        return coordinateReference;
    }

    /**
     * Snapshot-level diagnostic indicating whether all raw edges in the graph satisfy
     * {@code baseDistanceMeters >= dist3D} with valid 3D coordinates. Note that {@link AStarPathfinder}
     * additionally validates actual preference-dependent effective weights per query.
     */
    public boolean isEuclideanHeuristicAdmissible() {
        return euclideanHeuristicAdmissible;
    }

    public NavigationNodeDto getNode(UUID nodeId) {
        return nodeMap.get(nodeId);
    }

    public StadiumLevelDto getLevel(UUID levelId) {
        return levelId != null ? levelMap.get(levelId) : null;
    }

    public Optional<UUID> findNearestNode(double localX, double localY, UUID levelId) {
        return findNearestTraversableNode(localX, localY, levelId, null, null);
    }

    public Optional<UUID> findNearestTraversableNode(
            double localX,
            double localY,
            UUID levelId,
            com.stadiumx.navigation.api.dto.RoutePreferences preferences,
            NavigationTraversalPolicy traversalPolicy
    ) {
        UUID nearestId = null;
        double minDistanceSq = Double.MAX_VALUE;

        for (NavigationNodeDto node : nodeMap.values()) {
            if (levelId != null && node.levelId() != null && !levelId.equals(node.levelId())) {
                continue;
            }
            if (node.localX() == null || node.localY() == null) {
                continue;
            }
            if (traversalPolicy != null && preferences != null && !traversalPolicy.isNodeTraversable(node, preferences)) {
                continue;
            }

            double dx = node.localX() - localX;
            double dy = node.localY() - localY;
            double distSq = dx * dx + dy * dy;

            if (distSq < minDistanceSq) {
                minDistanceSq = distSq;
                nearestId = node.id();
            }
        }

        return Optional.ofNullable(nearestId);
    }
}
