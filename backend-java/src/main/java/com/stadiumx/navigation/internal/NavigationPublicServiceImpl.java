package com.stadiumx.navigation.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.navigation.api.NavigationPublicService;
import com.stadiumx.navigation.api.dto.RouteEdgeDto;
import com.stadiumx.navigation.api.dto.RouteNodeDto;
import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.RoutePreviewRequest;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RouteResponse;
import com.stadiumx.navigation.api.dto.RoutingAlgorithm;
import com.stadiumx.navigation.api.dto.TravelMode;
import com.stadiumx.navigation.api.dto.TurnInstructionDto;
import com.stadiumx.navigation.api.exception.NoPathFoundException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.jgrapht.GraphPath;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class NavigationPublicServiceImpl implements NavigationPublicService {

    private static final Logger log = LoggerFactory.getLogger(NavigationPublicServiceImpl.class);

    private final StadiumPublicService stadiumPublicService;
    private final CoordinateTransformationService coordinateTransformationService;
    private final NavigationGraphProvider graphProvider;
    private final AStarPathfinder aStarPathfinder;
    private final DijkstraPathfinder dijkstraPathfinder;
    private final TurnByTurnGenerator turnByTurnGenerator;

    private final Map<UUID, RouteResponse> routeCache = new ConcurrentHashMap<>();

    public NavigationPublicServiceImpl(
            StadiumPublicService stadiumPublicService,
            CoordinateTransformationService coordinateTransformationService,
            NavigationGraphProvider graphProvider,
            AStarPathfinder aStarPathfinder,
            DijkstraPathfinder dijkstraPathfinder,
            TurnByTurnGenerator turnByTurnGenerator
    ) {
        this.stadiumPublicService = stadiumPublicService;
        this.coordinateTransformationService = coordinateTransformationService;
        this.graphProvider = graphProvider;
        this.aStarPathfinder = aStarPathfinder;
        this.dijkstraPathfinder = dijkstraPathfinder;
        this.turnByTurnGenerator = turnByTurnGenerator;
    }

    @Override
    public RouteResponse calculateRoute(UUID stadiumId, RouteRequest request) {
        // 1. Verify stadium exists
        stadiumPublicService.getStadiumById(stadiumId);

        RoutePreferences prefs = request.preferences() != null
                ? request.preferences()
                : RoutePreferences.defaultPreferences();

        boolean isSimulation = prefs.simulationMode();
        NavigationGraph navGraph = graphProvider.getGraph(stadiumId, isSimulation);

        if (navGraph.getGraph().vertexSet().isEmpty()) {
            if (!isSimulation) {
                throw new BusinessValidationException(
                        "No verified navigation graph published for stadium " + stadiumId +
                                ". Enable simulationMode=true to route against unverified draft geometry."
                );
            } else {
                throw new BusinessValidationException("Navigation graph has no nodes for stadium " + stadiumId);
            }
        }

        // 2. Resolve start node
        UUID startNodeId = resolveNodeId(navGraph, request.startNodeId(), request.startLocalX(), request.startLocalY(), request.startLevelId(), "Start");

        // 3. Resolve target node
        UUID targetNodeId = resolveNodeId(navGraph, request.targetNodeId(), request.targetLocalX(), request.targetLocalY(), request.targetLevelId(), "Target");

        if (startNodeId.equals(targetNodeId)) {
            return buildSingleNodeRoute(stadiumId, navGraph, startNodeId, prefs);
        }

        // 4. Execute Shortest Path Algorithm
        long startNano = System.nanoTime();
        GraphPath<UUID, NavigationDirectedEdge> path;

        if (prefs.algorithm() == RoutingAlgorithm.DIJKSTRA) {
            path = dijkstraPathfinder.findPath(navGraph, startNodeId, targetNodeId, prefs);
        } else {
            path = aStarPathfinder.findPath(navGraph, startNodeId, targetNodeId, prefs);
        }

        long executionTimeMs = (System.nanoTime() - startNano) / 1_000_000;

        if (path == null || Double.isInfinite(path.getWeight())) {
            throw new NoPathFoundException(
                    startNodeId,
                    targetNodeId,
                    String.format("No accessible path found between node %s and node %s (travelMode=%s, avoidStairs=%s, accessibleOnly=%s)",
                            startNodeId, targetNodeId, prefs.travelMode(), prefs.avoidStairs(), prefs.accessibleOnly())
            );
        }

        // 5. Construct Response Elements
        List<RouteNodeDto> routeNodes = buildRouteNodes(navGraph, path.getVertexList());
        List<RouteEdgeDto> routeEdges = buildRouteEdges(path.getEdgeList());

        double totalDistMeters = 0.0;
        for (RouteEdgeDto edge : routeEdges) {
            totalDistMeters += edge.distanceMeters() != null ? edge.distanceMeters().doubleValue() : 0.0;
        }

        List<TurnInstructionDto> instructions = turnByTurnGenerator.generateInstructions(
                routeNodes,
                routeEdges,
                navGraph.getLevelMap(),
                prefs.travelMode()
        );

        int totalDurationSeconds = 0;
        for (TurnInstructionDto inst : instructions) {
            totalDurationSeconds += inst.estimatedDurationSeconds();
        }

        UUID routeId = UUID.randomUUID();
        boolean isWheelchairAccessible = prefs.travelMode() == TravelMode.WHEELCHAIR || prefs.accessibleOnly();

        RouteResponse response = new RouteResponse(
                routeId,
                stadiumId,
                prefs.algorithm(),
                prefs.travelMode(),
                BigDecimal.valueOf(totalDistMeters).setScale(2, RoundingMode.HALF_UP),
                totalDurationSeconds,
                isWheelchairAccessible,
                isSimulation,
                routeNodes,
                routeEdges,
                instructions,
                Instant.now(),
                executionTimeMs
        );

        routeCache.put(routeId, response);
        return response;
    }

    @Override
    public RouteResponse previewRoute(UUID stadiumId, RoutePreviewRequest request) {
        RoutePreferences originalPrefs = request.preferences() != null
                ? request.preferences()
                : RoutePreferences.defaultPreferences();

        // Enforce simulationMode = true for route preview
        RoutePreferences simulationPrefs = new RoutePreferences(
                originalPrefs.avoidStairs(),
                originalPrefs.preferElevator(),
                originalPrefs.accessibleOnly(),
                originalPrefs.travelMode(),
                originalPrefs.algorithm(),
                true
        );

        RouteRequest routeRequest = new RouteRequest(
                request.startNodeId(),
                request.targetNodeId(),
                request.startLocalX(),
                request.startLocalY(),
                request.startLevelId(),
                request.targetLocalX(),
                request.targetLocalY(),
                request.targetLevelId(),
                simulationPrefs
        );

        return calculateRoute(stadiumId, routeRequest);
    }

    @Override
    public RouteResponse getCachedRoute(UUID stadiumId, UUID routeId) {
        RouteResponse response = routeCache.get(routeId);
        if (response == null || !response.stadiumId().equals(stadiumId)) {
            throw new ResourceNotFoundException("Cached Route", routeId);
        }
        return response;
    }

    @Override
    public void invalidateStadiumGraph(UUID stadiumId) {
        graphProvider.invalidate(stadiumId);
    }

    private UUID resolveNodeId(NavigationGraph graph, UUID explicitId, Double localX, Double localY, UUID levelId, String nodeRole) {
        if (explicitId != null) {
            if (!graph.getNodeMap().containsKey(explicitId)) {
                throw new ResourceNotFoundException(nodeRole + " navigation node", explicitId);
            }
            return explicitId;
        }

        if (localX != null && localY != null) {
            return graph.findNearestNode(localX, localY, levelId)
                    .orElseThrow(() -> new BusinessValidationException(
                            "Cannot snap " + nodeRole + " position (" + localX + ", " + localY + ") to nearest navigation node"
                    ));
        }

        throw new BusinessValidationException(nodeRole + " node must be specified via either nodeId or (localX, localY) coordinates");
    }

    private List<RouteNodeDto> buildRouteNodes(NavigationGraph graph, List<UUID> vertexIds) {
        List<RouteNodeDto> result = new ArrayList<>();
        for (UUID id : vertexIds) {
            NavigationNodeDto node = graph.getNode(id);
            if (node == null) continue;

            StadiumLevelDto level = graph.getLevel(node.levelId());
            Integer levelNumber = level != null ? level.levelIndex() : null;

            double localX = node.localX() != null ? node.localX() : 0.0;
            double localY = node.localY() != null ? node.localY() : 0.0;
            double elevation = node.elevationMeters() != null ? node.elevationMeters().doubleValue() : 0.0;

            SpatialPointDto threeJs = coordinateTransformationService.localToThreeJs(localX, localY, elevation);

            result.add(new RouteNodeDto(
                    node.id(),
                    node.nodeCode(),
                    node.nodeType(),
                    node.levelId(),
                    levelNumber,
                    localX,
                    localY,
                    node.elevationMeters(),
                    threeJs.x(),
                    threeJs.y(),
                    threeJs.z()
            ));
        }
        return result;
    }

    private List<RouteEdgeDto> buildRouteEdges(List<NavigationDirectedEdge> edges) {
        List<RouteEdgeDto> result = new ArrayList<>();
        for (NavigationDirectedEdge edge : edges) {
            result.add(new RouteEdgeDto(
                    edge.getEdgeId(),
                    edge.getSourceNodeId(),
                    edge.getTargetNodeId(),
                    BigDecimal.valueOf(edge.getBaseDistanceMeters()).setScale(2, RoundingMode.HALF_UP),
                    edge.getTravelMode(),
                    edge.getEdgeType(),
                    edge.getTraversalStatus(),
                    edge.isBidirectional()
            ));
        }
        return result;
    }

    private RouteResponse buildSingleNodeRoute(UUID stadiumId, NavigationGraph navGraph, UUID nodeId, RoutePreferences prefs) {
        NavigationNodeDto node = navGraph.getNode(nodeId);
        StadiumLevelDto level = navGraph.getLevel(node.levelId());
        Integer levelNumber = level != null ? level.levelIndex() : null;

        double localX = node.localX() != null ? node.localX() : 0.0;
        double localY = node.localY() != null ? node.localY() : 0.0;
        double elevation = node.elevationMeters() != null ? node.elevationMeters().doubleValue() : 0.0;
        SpatialPointDto threeJs = coordinateTransformationService.localToThreeJs(localX, localY, elevation);

        RouteNodeDto singleNode = new RouteNodeDto(
                node.id(),
                node.nodeCode(),
                node.nodeType(),
                node.levelId(),
                levelNumber,
                localX,
                localY,
                node.elevationMeters(),
                threeJs.x(),
                threeJs.y(),
                threeJs.z()
        );

        String levelName = level != null ? level.name() : "Ground";
        List<TurnInstructionDto> instructions = List.of(new TurnInstructionDto(
                1,
                com.stadiumx.navigation.api.dto.TurnType.ARRIVE,
                "Already at destination " + node.nodeCode() + " on " + levelName,
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                0,
                levelName,
                levelName,
                node.nodeCode()
        ));

        UUID routeId = UUID.randomUUID();
        RouteResponse response = new RouteResponse(
                routeId,
                stadiumId,
                prefs.algorithm(),
                prefs.travelMode(),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                0,
                true,
                prefs.simulationMode(),
                List.of(singleNode),
                List.of(),
                instructions,
                Instant.now(),
                0
        );

        routeCache.put(routeId, response);
        return response;
    }
}
