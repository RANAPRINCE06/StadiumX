package com.stadiumx.navigation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.stadiumx.navigation.internal.NavigationDirectedEdge;
import com.stadiumx.navigation.internal.NavigationGraph;
import com.stadiumx.navigation.internal.NavigationGraphBuilder;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Phase 3 graph model correctness tests: multigraph parallel travel modes, duplicate prevention,
 * self-loop rejection, bidirectional DB edge ID retention, provenance quarantine, and runtime immutability.
 */
class NavigationGraphBuilderHardeningTest {

    private StadiumPublicService stadiumPublicService;
    private NavigationGraphBuilder builder;
    private UUID stadiumId;
    private UUID levelId;

    @BeforeEach
    void setUp() {
        stadiumPublicService = mock(StadiumPublicService.class);
        builder = new NavigationGraphBuilder(stadiumPublicService);
        stadiumId = UUID.randomUUID();
        levelId = UUID.randomUUID();
        when(stadiumPublicService.getLevelsByStadiumId(stadiumId)).thenReturn(List.of(
                new StadiumLevelDto(levelId, stadiumId, 0, "Ground", BigDecimal.ZERO, "OUTDOOR", "{}", "ACTIVE")
        ));
    }

    @Test
    @DisplayName("Preserves parallel edges with distinct travel modes, deduplicates identical edges, and retains DB edge IDs")
    void testMultigraphParallelEdgesAndDeduplication() {
        UUID n1 = UUID.randomUUID();
        UUID n2 = UUID.randomUUID();
        UUID sharedWalkEdgeId = UUID.randomUUID();
        UUID parallelElevatorEdgeId = UUID.randomUUID();
        UUID staffEdgeId = UUID.randomUUID();

        List<NavigationNodeDto> nodes = List.of(
                node(n1, "N1", "STAIRCASE", "PUBLISHED"),
                node(n2, "N2", "STAIRCASE", "VERIFIED")
        );

        List<NavigationEdgeDto> edges = List.of(
                // Bidirectional stair edge
                new NavigationEdgeDto(sharedWalkEdgeId, stadiumId, n1, n2, BigDecimal.valueOf(15.0),
                        "WALKING", true, "{\"stairs\":true}", "OPEN", "PUBLISHED", Instant.now()),
                // Parallel elevator edge between SAME n1 and n2
                new NavigationEdgeDto(parallelElevatorEdgeId, stadiumId, n1, n2, BigDecimal.valueOf(12.0),
                        "WALKING", true, "{\"elevator\":true}", "OPEN", "PUBLISHED", Instant.now()),
                // Parallel STAFF_ONLY edge between SAME n1 and n2
                new NavigationEdgeDto(staffEdgeId, stadiumId, n1, n2, BigDecimal.valueOf(10.0),
                        "STAFF_ONLY", false, "{}", "RESTRICTED", "VERIFIED", Instant.now()),
                // Duplicate identical (n1 -> n2, WALKING, STAIRS) edge that must be ignored
                new NavigationEdgeDto(UUID.randomUUID(), stadiumId, n1, n2, BigDecimal.valueOf(16.0),
                        "WALKING", false, "{\"stairs\":true}", "OPEN", "PUBLISHED", Instant.now()),
                // Degenerate self-loop that must be rejected
                new NavigationEdgeDto(UUID.randomUUID(), stadiumId, n1, n1, BigDecimal.valueOf(5.0),
                        "WALKING", false, "{}", "OPEN", "PUBLISHED", Instant.now())
        );

        when(stadiumPublicService.getNavigationNodesByStadiumId(stadiumId, null, false)).thenReturn(nodes);
        when(stadiumPublicService.getNavigationEdgesByStadiumId(stadiumId, false)).thenReturn(edges);

        NavigationGraph snapshot = builder.buildGraph(stadiumId, false, 7L);

        assertEquals(7L, snapshot.getVersion());
        // Expected directed edges: forward+reverse STAIRS (2), forward+reverse ELEVATOR (2), forward STAFF_ONLY (1) = 5
        assertEquals(5, snapshot.getGraph().edgeSet().size());

        // Verify reverse edge preserves original DB edgeId!
        NavigationDirectedEdge reverseStair = snapshot.getGraph().getAllEdges(n2, n1).stream()
                .filter(e -> "STAIRS".equals(e.getEdgeType()))
                .findFirst()
                .orElseThrow();
        assertEquals(sharedWalkEdgeId, reverseStair.getEdgeId());
        assertTrue(reverseStair.isReverseTraversal());

        // Verify graph snapshot is strictly unmodifiable at runtime
        assertThrows(UnsupportedOperationException.class, () -> snapshot.getGraph().addVertex(UUID.randomUUID()));
        assertThrows(UnsupportedOperationException.class, () -> snapshot.getGraph().removeVertex(n1));
        assertThrows(UnsupportedOperationException.class, () -> snapshot.getGraph().removeEdge(reverseStair));
    }

    @Test
    @DisplayName("Live graph strictly quarantines DRAFT, ESTIMATED, UNVERIFIED, PLACEHOLDER, and REJECTED nodes and edges")
    void testProvenanceQuarantineInLiveVsSimulation() {
        UUID pub1 = UUID.randomUUID();
        UUID pub2 = UUID.randomUUID();
        UUID placeholderNode = UUID.randomUUID();
        UUID draftNode = UUID.randomUUID();

        List<NavigationNodeDto> allNodes = List.of(
                node(pub1, "PUB-1", "GATE", "PUBLISHED"),
                node(pub2, "PUB-2", "CORRIDOR", "VERIFIED"),
                node(placeholderNode, "NMS-PH", "CORRIDOR", "PLACEHOLDER"),
                node(draftNode, "DRAFT-1", "CORRIDOR", "DRAFT")
        );

        UUID pubEdgeId = UUID.randomUUID();
        UUID estEdgeBetweenPubNodesId = UUID.randomUUID();
        UUID rejEdgeBetweenPubNodesId = UUID.randomUUID();
        UUID placeholderEdgeId = UUID.randomUUID();

        List<NavigationEdgeDto> allEdges = List.of(
                new NavigationEdgeDto(pubEdgeId, stadiumId, pub1, pub2, BigDecimal.TEN, "WALKING", true, "{}", "OPEN", "PUBLISHED", Instant.now()),
                new NavigationEdgeDto(estEdgeBetweenPubNodesId, stadiumId, pub1, pub2, BigDecimal.valueOf(8), "WALKING", false, "{\"ramp\":true}", "OPEN", "ESTIMATED", Instant.now()),
                new NavigationEdgeDto(rejEdgeBetweenPubNodesId, stadiumId, pub1, pub2, BigDecimal.valueOf(9), "WALKING", false, "{\"elevator\":true}", "OPEN", "REJECTED", Instant.now()),
                new NavigationEdgeDto(placeholderEdgeId, stadiumId, pub1, placeholderNode, BigDecimal.TEN, "WALKING", true, "{}", "OPEN", "PLACEHOLDER", Instant.now())
        );

        when(stadiumPublicService.getNavigationNodesByStadiumId(stadiumId, null, false)).thenReturn(allNodes);
        when(stadiumPublicService.getNavigationEdgesByStadiumId(stadiumId, false)).thenReturn(allEdges);
        when(stadiumPublicService.getNavigationNodesByStadiumId(stadiumId, null, true)).thenReturn(allNodes);
        when(stadiumPublicService.getNavigationEdgesByStadiumId(stadiumId, true)).thenReturn(allEdges);

        NavigationGraph live = builder.buildGraph(stadiumId, false, 1L);
        assertEquals(Set.of(pub1, pub2), live.getGraph().vertexSet());
        Set<UUID> liveEdgeIds = live.getGraph().edgeSet().stream().map(NavigationDirectedEdge::getEdgeId).collect(Collectors.toSet());
        assertEquals(Set.of(pubEdgeId), liveEdgeIds);
        assertFalse(liveEdgeIds.contains(estEdgeBetweenPubNodesId));
        assertFalse(liveEdgeIds.contains(rejEdgeBetweenPubNodesId));
        assertFalse(liveEdgeIds.contains(placeholderEdgeId));

        NavigationGraph sim = builder.buildGraph(stadiumId, true, 1L);
        assertEquals(4, sim.getGraph().vertexSet().size());
        assertEquals(6, sim.getGraph().edgeSet().size());
    }

    private NavigationNodeDto node(UUID id, String code, String type, String provenance) {
        return new NavigationNodeDto(
                id, stadiumId, levelId, code, type, 0.0, 0.0, BigDecimal.ZERO, "{}", "ACTIVE", provenance, Instant.now()
        );
    }
}
