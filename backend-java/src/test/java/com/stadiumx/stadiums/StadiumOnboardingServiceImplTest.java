package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.CoordinateReferenceImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.FacilityImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.GateImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.LevelImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SeatImportItem;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand.SectionImportItem;
import com.stadiumx.stadiums.api.dto.OnboardingPackageDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationReportDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumOnboardingPackageRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumOnboardingValidationIssueRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingPackageEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.stadiums.internal.StadiumOnboardingServiceImpl;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class StadiumOnboardingServiceImplTest {

    private StadiumRepository stadiumRepository;
    private StadiumLevelRepository levelRepository;
    private SpatialCoordinateReferenceRepository coordRepository;
    private VenueGateRepository gateRepository;
    private SeatingSectionRepository sectionRepository;
    private StadiumFacilityRepository facilityRepository;
    private StadiumOnboardingPackageRepository packageRepository;
    private StadiumOnboardingValidationIssueRepository issueRepository;
    private OfficialSeatInventoryService officialSeatService;
    private StadiumOnboardingServiceImpl service;

    private UUID stadiumId;
    private StadiumEntity stadium;

    @BeforeEach
    void setUp() {
        stadiumRepository = mock(StadiumRepository.class);
        levelRepository = mock(StadiumLevelRepository.class);
        coordRepository = mock(SpatialCoordinateReferenceRepository.class);
        gateRepository = mock(VenueGateRepository.class);
        sectionRepository = mock(SeatingSectionRepository.class);
        facilityRepository = mock(StadiumFacilityRepository.class);
        packageRepository = mock(StadiumOnboardingPackageRepository.class);
        issueRepository = mock(StadiumOnboardingValidationIssueRepository.class);
        officialSeatService = mock(OfficialSeatInventoryService.class);

        service = new StadiumOnboardingServiceImpl(
                stadiumRepository,
                levelRepository,
                coordRepository,
                gateRepository,
                sectionRepository,
                facilityRepository,
                packageRepository,
                issueRepository,
                officialSeatService,
                new ObjectMapper()
        );

        stadiumId = UUID.randomUUID();
        stadium = new StadiumEntity("NMS-AHM", "Narendra Modi Stadium", "Ahmedabad", "India", 132000, null, null, null, null);
        stadium.setId(stadiumId);

        when(stadiumRepository.findByCode("NMS-AHM")).thenReturn(Optional.of(stadium));
        when(levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId)).thenReturn(List.of());
        when(sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadiumId)).thenReturn(List.of());
    }

    @Test
    @DisplayName("Validates duplicate codes, unclosed polygons, missing level references, and PREVIEW seat prefixes")
    void previewDetectsCrossEntityAndDuplicateConflicts() {
        VenueGateEntity existingG1 = new VenueGateEntity(
                stadiumId, UUID.randomUUID(), "G1", "Existing Gate 1",
                "PEDESTRIAN_OUTER", null, null, 4, true, "OPERATIONAL", "VERIFIED"
        );
        existingG1.setId(UUID.randomUUID());
        when(gateRepository.findByStadiumIdOrderByGateCodeAsc(stadiumId)).thenReturn(List.of(existingG1));

        CreateOnboardingPackageCommand badCmd = new CreateOnboardingPackageCommand(
                "NMS-AHM",
                "Faulty Survey",
                "1.0.0",
                null,
                null,
                "EPSG:9999",
                true,
                null,
                null,
                List.of(new LevelImportItem(1, "Main Concourse", BigDecimal.ZERO, "CONCOURSE")),
                List.of(
                        new GateImportItem("G1", "Existing Conflict Gate", null, 1, 72.597, 23.091, null, null, 4, true),
                        new GateImportItem("G2", "Missing Coords Gate", null, 99, null, null, null, null, 2, true)
                ),
                List.of(new FacilityImportItem("F1", "FIRST_AID", "Medical", 1, 190.0, 23.091, null, null)),
                List.of(new SectionImportItem(
                        "S1",
                        "Bad Polygon",
                        "LOWER",
                        1,
                        -5,
                        List.of(List.of(72.5, 23.0), List.of(72.6, 23.0), List.of(72.6, 23.1)),
                        null
                )),
                List.of(new SeatImportItem("S1", "A", "1", "PREVIEW-NMS-1", "SEATING_SECTION", null, null, null))
        );

        OnboardingValidationReportDto report = service.previewPackage(badCmd, "staff-user");

        assertFalse(report.valid());
        assertTrue(report.errorCount() >= 6);
        assertTrue(report.warningCount() >= 2);
        assertTrue(report.issues().stream().anyMatch(i -> "UNSUPPORTED_CRS".equals(i.errorCode())));
        assertTrue(report.issues().stream().anyMatch(i -> "CONFLICTING_EXISTING_GATE".equals(i.errorCode())));
        assertTrue(report.issues().stream().anyMatch(i -> "MISSING_REFERENCED_LEVEL".equals(i.errorCode())));
        assertTrue(report.issues().stream().anyMatch(i -> "INVALID_COORDINATES".equals(i.errorCode())));
        assertTrue(report.issues().stream().anyMatch(i -> "UNCLOSED_OR_SMALL_POLYGON".equals(i.errorCode())));
        assertTrue(report.issues().stream().anyMatch(i -> "PREVIEW_SEAT_IDENTIFIER_DISALLOWED".equals(i.errorCode())));
    }

    @Test
    @DisplayName("Commits JTS Point gates/facilities, Polygon sections, CRS, and keeps all records PENDING_VERIFICATION")
    void submitsFullSpatialPackageIntoPendingVerification() {
        when(levelRepository.save(any())).thenAnswer(inv -> {
            StadiumLevelEntity e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            return e;
        });
        when(coordRepository.save(any())).thenAnswer(inv -> {
            var e = inv.getArgument(0, com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity.class);
            e.setId(UUID.randomUUID());
            return e;
        });
        when(gateRepository.save(any())).thenAnswer(inv -> {
            VenueGateEntity g = inv.getArgument(0);
            g.setId(UUID.randomUUID());
            return g;
        });
        when(facilityRepository.save(any())).thenAnswer(inv -> {
            var f = inv.getArgument(0, com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity.class);
            f.setId(UUID.randomUUID());
            return f;
        });
        when(sectionRepository.save(any())).thenAnswer(inv -> {
            var s = inv.getArgument(0, com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity.class);
            s.setId(UUID.randomUUID());
            return s;
        });
        when(officialSeatService.registerPendingSeatsFromOnboarding(any(), any(), any()))
                .thenReturn(List.of(UUID.randomUUID()));
        when(packageRepository.save(any())).thenAnswer(inv -> {
            StadiumOnboardingPackageEntity p = inv.getArgument(0);
            p.setId(UUID.randomUUID());
            return p;
        });

        CreateOnboardingPackageCommand validCmd = new CreateOnboardingPackageCommand(
                "NMS-AHM",
                "Verified Survey v1",
                "1.0.0",
                "Populous Survey Docs",
                "{\"ref\":\"SURVEY-01\"}",
                "EPSG:4326",
                false,
                null,
                new CoordinateReferenceImportItem(
                        4326, 32643,
                        BigDecimal.valueOf(72.5975), BigDecimal.valueOf(23.0917),
                        BigDecimal.ZERO, BigDecimal.ZERO, "METERS", "v1-survey"
                ),
                List.of(new LevelImportItem(1, "Lower Concourse", BigDecimal.valueOf(4.5), "CONCOURSE")),
                List.of(new GateImportItem("GATE-N1", "North Plaza Gate", "PEDESTRIAN_OUTER", 1, 72.5976, 23.0921, null, null, 8, true)),
                List.of(new FacilityImportItem("MED-1", "FIRST_AID", "Medical Post 1", 1, 72.5977, 23.0919, null, null)),
                List.of(new SectionImportItem(
                        "SEC-N1", "North Stand", "LOWER_BOWL", 1, 1200,
                        List.of(
                                List.of(72.597, 23.091),
                                List.of(72.598, 23.091),
                                List.of(72.598, 23.092),
                                List.of(72.597, 23.092),
                                List.of(72.597, 23.091)
                        ),
                        null
                )),
                List.of(new SeatImportItem("SEC-N1", "R1", "01", "VER-N1-R1-01", "SEATING_SECTION", null, null, null))
        );

        OnboardingPackageDto saved = service.submitPackage(validCmd, "staff-surveyor");

        assertEquals("PENDING_VERIFICATION", saved.status());
        assertEquals("PENDING_VERIFICATION", saved.provenanceStatus());

        ArgumentCaptor<VenueGateEntity> gateCaptor = ArgumentCaptor.forClass(VenueGateEntity.class);
        verify(gateRepository).save(gateCaptor.capture());
        assertEquals("PENDING_VERIFICATION", gateCaptor.getValue().getProvenanceStatus());
        assertEquals(72.5976, gateCaptor.getValue().getGeographicLocation().getX(), 0.0001);
    }

    @Test
    @DisplayName("Propagates runtime failure during seat persistence so @Transactional rolls back all staging writes")
    void propagatesSeatRegistrationFailureForAtomicRollback() {
        when(levelRepository.save(any())).thenAnswer(inv -> {
            StadiumLevelEntity e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            return e;
        });
        when(sectionRepository.save(any())).thenAnswer(inv -> {
            var s = inv.getArgument(0, com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity.class);
            s.setId(UUID.randomUUID());
            return s;
        });
        when(officialSeatService.registerPendingSeatsFromOnboarding(any(), any(), any()))
                .thenThrow(new BusinessValidationException("Seat registration aborted mid-commit"));

        CreateOnboardingPackageCommand cmd = new CreateOnboardingPackageCommand(
                "NMS-AHM", "Atomic Rollback Package", "1.0.0", "Survey", null, "EPSG:4326", false,
                null, null,
                List.of(new LevelImportItem(1, "Main Concourse", BigDecimal.ZERO, "CONCOURSE")),
                null, null,
                List.of(new SectionImportItem("SEC-1", "Stand 1", "LOWER", 1, 100, null, null)),
                List.of(new SeatImportItem("SEC-1", "A", "1", "VER-1", "SEATING_SECTION", null, null, null))
        );

        assertThrows(BusinessValidationException.class, () -> service.submitPackage(cmd, "staff"));
    }
}
