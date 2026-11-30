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

public class NavigationGraph {

    private final UUID stadiumId;
    private final boolean simulationMode;
    private final Instant loadedAt;
    private final Graph<UUID, NavigationDirectedEdge> graph;
    private final Map<UUID, NavigationNodeDto> nodeMap;
    private final Map<UUID, StadiumLevelDto> levelMap;
    private final SpatialCoordinateReferenceDto coordinateReference;

    public NavigationGraph(
            UUID stadiumId,
            boolean simulationMode,
            Graph<UUID, NavigationDirectedEdge> graph,
            Map<UUID, NavigationNodeDto> nodeMap,
            Map<UUID, StadiumLevelDto> levelMap,
            SpatialCoordinateReferenceDto coordinateReference
    ) {
        this.stadiumId = stadiumId;
        this.simulationMode = simulationMode;
        this.loadedAt = Instant.now();
        this.graph = graph;
        this.nodeMap = Collections.unmodifiableMap(nodeMap);
        this.levelMap = Collections.unmodifiableMap(levelMap);
        this.coordinateReference = coordinateReference;
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public boolean isSimulationMode() {
        return simulationMode;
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

    public NavigationNodeDto getNode(UUID nodeId) {
        return nodeMap.get(nodeId);
    }

    public StadiumLevelDto getLevel(UUID levelId) {
        return levelId != null ? levelMap.get(levelId) : null;
    }

    public Optional<UUID> findNearestNode(double localX, double localY, UUID levelId) {
        UUID nearestId = null;
        double minDistanceSq = Double.MAX_VALUE;

        for (NavigationNodeDto node : nodeMap.values()) {
            if (levelId != null && node.levelId() != null && !levelId.equals(node.levelId())) {
                continue;
            }
            if (node.localX() == null || node.localY() == null) {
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
