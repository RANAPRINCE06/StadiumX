package com.stadiumx.navigation.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.navigation.api.DynamicRoutingConditionProvider.DynamicEdgeConditionSnapshot;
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
import com.stadiumx.navigation.api.dto.TurnType;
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
import java.util.UUID;
import org.jgrapht.Graph;
import org.jgrapht.GraphPath;
import org.jgrapht.alg.shortestpath.DijkstraShortestPath;
import org.jgrapht.graph.AsWeightedGraph;
import org.jgrapht.graph.MaskSubgraph;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class NavigationPublicServiceImpl implements NavigationPublicService {

    private final StadiumPublicService stadiumPublicService;
    private final CoordinateTransformationService coordinateTransformationService;
    private final NavigationGraphProvider graphProvider;
    private final AStarPathfinder aStarPathfinder;
    private final DijkstraPathfinder dijkstraPathfinder;
    private final TurnByTurnGenerator turnByTurnGenerator;
    private final NavigationTraversalPolicy traversalPolicy;
    private final NavigationAuthorizationService authorizationService;
    private final NavigationRouteCache routeCache;
    private final NavigationMetrics metrics;

    public NavigationPublicServiceImpl(
            StadiumPublicService stadiumPublicService,
            CoordinateTransformationService coordinateTransformationService,
            NavigationGraphProvider graphProvider,
            AStarPathfinder aStarPathfinder,
            DijkstraPathfinder dijkstraPathfinder,
            TurnByTurnGenerator turnByTurnGenerator
    ) {
        this(stadiumPublicService, coordinateTransformationService, graphProvider, aStarPathfinder,
                dijkstraPathfinder, turnByTurnGenerator, new NavigationTraversalPolicy(),
                new NavigationAuthorizationService(), new NavigationRouteCache(), new NavigationMetrics());
    }

    @Autowired
    public NavigationPublicServiceImpl(
            StadiumPublicService stadiumPublicService,
            CoordinateTransformationService coordinateTransformationService,
            NavigationGraphProvider graphProvider,
            AStarPathfinder aStarPathfinder,
            DijkstraPathfinder dijkstraPathfinder,
            TurnByTurnGenerator turnByTurnGenerator,
            NavigationTraversalPolicy traversalPolicy,
            NavigationAuthorizationService authorizationService,
            NavigationRouteCache routeCache,
            NavigationMetrics metrics
    ) {
        this.stadiumPublicService = stadiumPublicService;
        this.coordinateTransformationService = coordinateTransformationService;
        this.graphProvider = graphProvider;
        this.aStarPathfinder = aStarPathfinder;
        this.dijkstraPathfinder = dijkstraPathfinder;
        this.turnByTurnGenerator = turnByTurnGenerator;
        this.traversalPolicy = traversalPolicy;
        this.authorizationService = authorizationService;
        this.routeCache = routeCache;
        this.metrics = metrics;
    }

    @Override
    public RouteResponse calculateRoute(UUID stadiumId, RouteRequest request) {
        RoutePreferences prefs = request.preferences() != null
                ? request.preferences()
                : RoutePreferences.defaultPreferences();

        // 1. Server-side authorization check (simulationMode, STAFF_ONLY, EMERGENCY)
        NavigationAuthorizationService.CallerIdentity caller =
                authorizationService.authorizeRouteCalculation(stadiumId, prefs);

        // 2. Verify stadium exists
        stadiumPublicService.getStadiumById(stadiumId);

        boolean isSimulation = prefs.simulationMode();
        NavigationGraph navGraph = graphProvider.getGraph(stadiumId, isSimulation);

        if (navGraph.getGraph().vertexSet().isEmpty()) {
            if (!isSimulation) {
                throw new BusinessValidationException(
                        "No verified navigation graph published for stadium " + stadiumId +
                                ". Authorized operators may use simulationMode=true to route against draft geometry."
                );
            } else {
                throw new BusinessValidationException("Navigation graph has no nodes for stadium " + stadiumId);
            }
        }

        // 3. Resolve start & target nodes
        UUID startNodeId = resolveNodeId(navGraph, request.startNodeId(), request.startLocalX(),
                request.startLocalY(), request.startLevelId(), prefs, "Start");
        UUID targetNodeId = resolveNodeId(navGraph, request.targetNodeId(), request.targetLocalX(),
                request.targetLocalY(), request.targetLevelId(), prefs, "Target");

        boolean isPrivileged = isSimulation || prefs.travelMode() == TravelMode.STAFF_ONLY || prefs.travelMode() == TravelMode.EMERGENCY;

        if (startNodeId.equals(targetNodeId)) {
            NavigationNodeDto single = navGraph.getNode(startNodeId);
            if (!traversalPolicy.isNodeTraversable(single, prefs)) {
                throw createNoPathException(navGraph, startNodeId, targetNodeId, prefs);
            }
            return buildSingleNodeRoute(stadiumId, navGraph, startNodeId, prefs, caller.uid(), isPrivileged);
        }

        // 4. Execute Shortest Path Algorithm
        long startNano = System.nanoTime();
        GraphPath<UUID, NavigationDirectedEdge> path;
        RoutingAlgorithm effectiveAlgorithm = prefs.algorithm();

        if (prefs.algorithm() == RoutingAlgorithm.DIJKSTRA) {
            path = dijkstraPathfinder.findPath(navGraph, startNodeId, targetNodeId, prefs);
        } else {
            AStarPathfinder.PathComputationResult result =
                    aStarPathfinder.findPathWithMetadata(navGraph, startNodeId, targetNodeId, prefs);
            path = result.path();
            if (result.usedDijkstraFallback()) {
                effectiveAlgorithm = RoutingAlgorithm.DIJKSTRA;
                metrics.recordDijkstraFallback();
            }
        }

        long executionTimeMs = (System.nanoTime() - startNano) / 1_000_000;

        if (path == null || Double.isInfinite(path.getWeight())) {
            throw createNoPathException(navGraph, startNodeId, targetNodeId, prefs);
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
                effectiveAlgorithm,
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

        if (caller.isAuthenticated()) {
            routeCache.put(routeId, response, caller.uid(), isPrivileged);
        }
        return response;
    }

    @Override
    public DynamicRouteComputationResult calculateRouteWithConditions(
            UUID stadiumId,
            RouteRequest request,
            DynamicEdgeConditionSnapshot conditions
    ) {
        if (conditions == null || !conditions.hasActiveConditions()) {
            return new DynamicRouteComputationResult(calculateRoute(stadiumId, request), false, 1.0);
        }

        RoutePreferences prefs = request.preferences() != null
                ? request.preferences()
                : RoutePreferences.defaultPreferences();
        NavigationAuthorizationService.CallerIdentity caller =
                authorizationService.authorizeRouteCalculation(stadiumId, prefs);
        stadiumPublicService.getStadiumById(stadiumId);

        boolean isSimulation = prefs.simulationMode();
        NavigationGraph navGraph = graphProvider.getGraph(stadiumId, isSimulation);
        if (navGraph.getGraph().vertexSet().isEmpty()) {
            throw new BusinessValidationException(
                    "No verified navigation graph published for stadium " + stadiumId + "."
            );
        }

        UUID startNodeId = resolveNodeId(navGraph, request.startNodeId(), request.startLocalX(),
                request.startLocalY(), request.startLevelId(), prefs, "Start");
        UUID targetNodeId = resolveNodeId(navGraph, request.targetNodeId(), request.targetLocalX(),
                request.targetLocalY(), request.targetLevelId(), prefs, "Target");

        NavigationEdgeWeightCalculator weightCalc = new NavigationEdgeWeightCalculator(traversalPolicy);
        Graph<UUID, NavigationDirectedEdge> maskedSubgraph = new MaskSubgraph<>(
                navGraph.getGraph(),
                nodeId -> !traversalPolicy.isNodeTraversableWithConditions(navGraph.getNode(nodeId), prefs, conditions),
                edge -> !traversalPolicy.isEdgeTraversableWithConditions(
                        edge,
                        navGraph.getNode(edge.getSourceNodeId()),
                        navGraph.getNode(edge.getTargetNodeId()),
                        prefs,
                        conditions
                )
        );

        if (!maskedSubgraph.containsVertex(startNodeId) || !maskedSubgraph.containsVertex(targetNodeId)) {
            throw createNoPathException(navGraph, startNodeId, targetNodeId, prefs);
        }

        long startNano = System.nanoTime();
        Graph<UUID, NavigationDirectedEdge> weightedView = new AsWeightedGraph<>(
                maskedSubgraph,
                edge -> weightCalc.calculateFiniteWeightWithConditions(
                        edge,
                        navGraph.getNode(edge.getSourceNodeId()),
                        navGraph.getNode(edge.getTargetNodeId()),
                        prefs,
                        conditions
                ),
                false,
                false
        );

        DijkstraShortestPath<UUID, NavigationDirectedEdge> solver = new DijkstraShortestPath<>(weightedView);
        GraphPath<UUID, NavigationDirectedEdge> path = solver.getPath(startNodeId, targetNodeId);
        long executionTimeMs = (System.nanoTime() - startNano) / 1_000_000;

        if (path == null || Double.isInfinite(path.getWeight())) {
            throw createNoPathException(navGraph, startNodeId, targetNodeId, prefs);
        }

        double maxMultiplier = 1.0;
        for (NavigationDirectedEdge edge : path.getEdgeList()) {
            double edgeMult = NavigationEdgeWeightCalculator.resolveCrowdDensityMultiplier(
                    navGraph.getNode(edge.getSourceNodeId()),
                    navGraph.getNode(edge.getTargetNodeId()),
                    conditions
            );
            if (edgeMult > maxMultiplier) {
                maxMultiplier = edgeMult;
            }
        }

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
            totalDurationSeconds += (int) Math.round(inst.estimatedDurationSeconds() * (maxMultiplier > 1.0 ? 1.0 + (maxMultiplier - 1.0) * 0.5 : 1.0));
        }

        UUID routeId = UUID.randomUUID();
        boolean isWheelchairAccessible = prefs.travelMode() == TravelMode.WHEELCHAIR || prefs.accessibleOnly();
        boolean isPrivileged = isSimulation || prefs.travelMode() == TravelMode.STAFF_ONLY || prefs.travelMode() == TravelMode.EMERGENCY;

        RouteResponse response = new RouteResponse(
                routeId,
                stadiumId,
                RoutingAlgorithm.DIJKSTRA,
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
        if (caller.isAuthenticated()) {
            routeCache.put(routeId, response, caller.uid(), isPrivileged);
        }
        return new DynamicRouteComputationResult(response, maxMultiplier > 1.0, maxMultiplier);
    }

    @Override
    public RouteResponse previewRoute(UUID stadiumId, RoutePreviewRequest request) {
        authorizationService.authorizeSimulationPreview(stadiumId);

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
        NavigationRouteCache.CachedRouteEntry entry = routeCache.get(routeId)
                .orElseThrow(() -> new ResourceNotFoundException("Cached Route", routeId));

        if (!entry.response().stadiumId().equals(stadiumId)) {
            throw new ResourceNotFoundException("Cached Route", routeId);
        }

        authorizationService.authorizeCachedRouteAccess(stadiumId, routeId, entry.ownerUid(), entry.privileged());
        return entry.response();
    }

    @Override
    public void invalidateStadiumGraph(UUID stadiumId) {
        authorizationService.authorizeCacheInvalidation(stadiumId);
        graphProvider.invalidate(stadiumId);
    }

    private NoPathFoundException createNoPathException(
            NavigationGraph navGraph,
            UUID startNodeId,
            UUID targetNodeId,
            RoutePreferences prefs
    ) {
        if (prefs.travelMode() == TravelMode.WHEELCHAIR || prefs.accessibleOnly()) {
            return new NoPathFoundException(
                    NoPathFoundException.ERROR_CODE_NO_ACCESSIBLE_ROUTE,
                    startNodeId,
                    targetNodeId,
                    String.format("No wheelchair/step-free accessible route available between node %s and node %s "
                            + "(elevators/ramps unavailable or destination requires stairs)", startNodeId, targetNodeId)
            );
        }
        return new NoPathFoundException(
                NoPathFoundException.ERROR_CODE_NO_PATH,
                startNodeId,
                targetNodeId,
                String.format("No accessible path found between node %s and node %s (travelMode=%s, avoidStairs=%s)",
                        startNodeId, targetNodeId, prefs.travelMode(), prefs.avoidStairs())
        );
    }

    private UUID resolveNodeId(
            NavigationGraph graph,
            UUID explicitId,
            Double localX,
            Double localY,
            UUID levelId,
            RoutePreferences prefs,
            String nodeRole
    ) {
        if (explicitId != null) {
            if (!graph.getNodeMap().containsKey(explicitId)) {
                throw new ResourceNotFoundException(nodeRole + " navigation node", explicitId);
            }
            return explicitId;
        }

        if (localX != null && localY != null) {
            return graph.findNearestTraversableNode(localX, localY, levelId, prefs, traversalPolicy)
                    .orElseThrow(() -> {
                        if (prefs.travelMode() == TravelMode.WHEELCHAIR || prefs.accessibleOnly()) {
                            return new NoPathFoundException(
                                    NoPathFoundException.ERROR_CODE_NO_ACCESSIBLE_ROUTE,
                                    null,
                                    null,
                                    "No accessible " + nodeRole.toLowerCase() + " navigation node near (" + localX + ", " + localY + ")"
                            );
                        }
                        return new BusinessValidationException(
                                "Cannot snap " + nodeRole + " position (" + localX + ", " + localY + ") to nearest navigation node"
                        );
                    });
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

    private RouteResponse buildSingleNodeRoute(
            UUID stadiumId,
            NavigationGraph navGraph,
            UUID nodeId,
            RoutePreferences prefs,
            String callerUid,
            boolean isPrivileged
    ) {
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
                TurnType.ARRIVE,
                "Already at destination " + node.nodeCode() + " on " + levelName,
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                0,
                levelName,
                levelName,
                node.nodeCode()
        ));

        UUID routeId = UUID.randomUUID();
        boolean isWheelchairAccessible = prefs.travelMode() == TravelMode.WHEELCHAIR || prefs.accessibleOnly();
        RouteResponse response = new RouteResponse(
                routeId,
                stadiumId,
                prefs.algorithm(),
                prefs.travelMode(),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                0,
                isWheelchairAccessible,
                prefs.simulationMode(),
                List.of(singleNode),
                List.of(),
                instructions,
                Instant.now(),
                0
        );

        if (callerUid != null && !callerUid.isBlank()) {
            routeCache.put(routeId, response, callerUid, isPrivileged);
        }
        return response;
    }
}
