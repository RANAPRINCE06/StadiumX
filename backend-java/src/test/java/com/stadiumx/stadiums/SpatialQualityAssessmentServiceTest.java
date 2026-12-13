package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.GateImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.LevelImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SectionImportItem;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.internal.SpatialQualityAssessmentService;
import com.stadiumx.stadiums.internal.SpatialQualityAssessmentService.QualityAssessmentResult;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;

class SpatialQualityAssessmentServiceTest {

    private StadiumRepository stadiumRepository;
    private StadiumLevelRepository levelRepository;
    private SpatialCoordinateReferenceRepository coordRepository;
    private VenueGateRepository gateRepository;
    private SeatingSectionRepository sectionRepository;
    private StadiumFacilityRepository facilityRepository;
    private OfficialSeatInventoryService officialSeatService;
    private SpatialQualityAssessmentService assessmentService;

    private UUID stadiumId;
    private StadiumEntity stadium;
    private final GeometryFactory geoFactory4326 = new GeometryFactory(new PrecisionModel(), 4326);

    @BeforeEach
    void setUp() {
        stadiumRepository = mock(StadiumRepository.class);
        levelRepository = mock(StadiumLevelRepository.class);
        coordRepository = mock(SpatialCoordinateReferenceRepository.class);
        gateRepository = mock(VenueGateRepository.class);
        sectionRepository = mock(SeatingSectionRepository.class);
        facilityRepository = mock(StadiumFacilityRepository.class);
        officialSeatService = mock(OfficialSeatInventoryService.class);

        assessmentService = new SpatialQualityAssessmentService(
                stadiumRepository,
                levelRepository,
                coordRepository,
                gateRepository,
                sectionRepository,
                facilityRepository,
                officialSeatService
        );

        stadiumId = UUID.randomUUID();
        Polygon boundary = geoFactory4326.createPolygon(new Coordinate[]{
                new Coordinate(72.5940, 23.0890),
                new Coordinate(72.6010, 23.0890),
                new Coordinate(72.6010, 23.0945),
                new Coordinate(72.5940, 23.0945),
                new Coordinate(72.5940, 23.0890)
        });
        stadium = new StadiumEntity("QUAL-STAD", "Quality Test Stadium", "Ahmedabad", "India",
                50000, null, boundary, null, null);
        stadium.setId(stadiumId);
        when(stadiumRepository.findByCode("QUAL-STAD")).thenReturn(Optional.of(stadium));
    }

    @Test
    @DisplayName("Detects self-intersecting and unclosed polygons without mutating submitted rings")
    void detectsSelfIntersectingAndUnclosedPolygons() {
        List<List<Double>> bowtie = List.of(
                List.of(0.0, 0.0),
                List.of(10.0, 10.0),
                List.of(10.0, 0.0),
                List.of(0.0, 10.0),
                List.of(0.0, 0.0)
        );
        List<List<Double>> unclosed = List.of(
                List.of(20.0, 20.0),
                List.of(30.0, 20.0),
                List.of(30.0, 30.0),
                List.of(20.0, 30.0)
        );

        CreateOnboardingPackageCommand cmd = new CreateOnboardingPackageCommand(
                "QUAL-STAD", "Bad Poly Pkg", "1.0.0", "Survey A", null, "LOCAL_METERS", true,
                null, null,
                List.of(new LevelImportItem(1, "Level 1", BigDecimal.ZERO, "CONCOURSE")),
                null, null,
                List.of(
                        new SectionImportItem("SEC-BOWTIE", "Bowtie Section", "LOWER", 1, 100, null, bowtie),
                        new SectionImportItem("SEC-OPEN", "Open Ring Section", "LOWER", 1, 100, null, unclosed)
                ),
                null
        );

        QualityAssessmentResult result = assessmentService.assess(cmd, Set.of());

        assertTrue(result.errorCount() >= 2);
        assertTrue(result.issues().stream().anyMatch(i ->
                "SELF_INTERSECTING_OR_INVALID_POLYGON".equals(i.errorCode()) && "SEC-BOWTIE".equals(i.identifier())));
        assertTrue(result.issues().stream().anyMatch(i ->
                "UNCLOSED_POLYGON_RING".equals(i.errorCode()) && "SEC-OPEN".equals(i.identifier())));
        // Original submitted data must remain unmodified
        assertEquals(4, cmd.sections().get(1).localPolygon().size());
    }

    @Test
    @DisplayName("Emits warnings for overlapping sections, duplicate point coords, missing spatial anchors, and authoritative boundary excursions")
    void detectsQualityWarningsAndRespectsAuthoritativeVsEstimatedBoundary() {
        SpatialCoordinateReferenceEntity verifiedCrs = new SpatialCoordinateReferenceEntity(
                stadiumId, 4326, 32643,
                BigDecimal.valueOf(72.5975), BigDecimal.valueOf(23.0917),
                BigDecimal.ZERO, BigDecimal.ZERO, "METERS", "{}", "1.0.0", "VERIFIED"
        );
        when(coordRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(stadiumId))
                .thenReturn(List.of(verifiedCrs));

        CreateOnboardingPackageCommand cmd = new CreateOnboardingPackageCommand(
                "QUAL-STAD", "Quality Warnings Pkg", "1.0.0", "Survey B", null, "EPSG:4326", true,
                null, null,
                List.of(new LevelImportItem(1, "Unanchored Level", null, "CONCOURSE")),
                List.of(
                        new GateImportItem("G-IN", "Gate Inside", "PEDESTRIAN_OUTER", 1, 72.5975, 23.0917, null, null, 4, true),
                        new GateImportItem("G-DUP", "Duplicate Position Gate", "PEDESTRIAN_OUTER", 1, 72.5975, 23.0917, null, null, 4, true),
                        new GateImportItem("G-OUT", "Gate Outside Boundary", "PEDESTRIAN_OUTER", null, 72.6200, 23.0917, null, null, 4, true)
                ),
                null,
                List.of(
                        new SectionImportItem("SEC-A", "Section A", "LOWER", 1, 200, null,
                                List.of(List.of(0.0, 0.0), List.of(20.0, 0.0), List.of(20.0, 20.0), List.of(0.0, 20.0), List.of(0.0, 0.0))),
                        new SectionImportItem("SEC-B", "Overlapping Section B", "LOWER", 1, 200, null,
                                List.of(List.of(10.0, 10.0), List.of(30.0, 10.0), List.of(30.0, 30.0), List.of(10.0, 30.0), List.of(10.0, 10.0))),
                        new SectionImportItem("SEC-NO-POLY", "Unanchored Section", "LOWER", 1, 0, null, null)
                ),
                null
        );

        QualityAssessmentResult authResult = assessmentService.assess(cmd, Set.of());

        assertEquals(0, authResult.errorCount());
        assertTrue(authResult.authoritativeBoundaryEvaluated());
        assertTrue(authResult.issues().stream().anyMatch(i -> "MISSING_SPATIAL_ANCHOR".equals(i.errorCode()) && "1".equals(i.identifier())));
        assertTrue(authResult.issues().stream().anyMatch(i -> "MISSING_SPATIAL_ANCHOR".equals(i.errorCode()) && "SEC-NO-POLY".equals(i.identifier())));
        assertTrue(authResult.issues().stream().anyMatch(i -> "DUPLICATE_SPATIAL_POSITION".equals(i.errorCode()) && "G-DUP".equals(i.identifier())));
        assertTrue(authResult.issues().stream().anyMatch(i -> "OVERLAPPING_SECTION_GEOMETRY".equals(i.errorCode()) && "SEC-B".equals(i.identifier())));
        assertTrue(authResult.issues().stream().anyMatch(i -> "OUTSIDE_STADIUM_BOUNDARY".equals(i.errorCode()) && "G-OUT".equals(i.identifier())));

        // When stadium status is ESTIMATED (e.g., pilot estimated boundary), boundary must NEVER act as authoritative
        stadium.setStatus("ESTIMATED");
        QualityAssessmentResult nonAuthResult = assessmentService.assess(cmd, Set.of());
        assertFalse(nonAuthResult.authoritativeBoundaryEvaluated());
        assertFalse(nonAuthResult.issues().stream().anyMatch(i -> "OUTSIDE_STADIUM_BOUNDARY".equals(i.errorCode())));
    }
}
