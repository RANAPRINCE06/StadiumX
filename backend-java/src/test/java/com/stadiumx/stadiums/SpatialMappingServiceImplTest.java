package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.stadiums.api.dto.SpatialGateMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialMappingDecisionCommand;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand.GateMappingItem;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand.SeatMappingItem;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand.SectionMappingItem;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportResultDto;
import com.stadiumx.stadiums.api.dto.StadiumSpatialMappingBundleDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.stadiums.internal.SpatialMappingServiceImpl;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import com.stadiumx.ticketing.api.dto.OfficialSeatInventoryDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class SpatialMappingServiceImplTest {

    private StadiumRepository stadiumRepository;
    private StadiumLevelRepository levelRepository;
    private SeatingSectionRepository sectionRepository;
    private VenueGateRepository gateRepository;
    private OfficialSeatInventoryService officialSeatInventoryService;
    private SpatialMappingServiceImpl service;

    private UUID stadiumId;
    private UUID level0Id;

    @BeforeEach
    void setUp() {
        stadiumRepository = mock(StadiumRepository.class);
        levelRepository = mock(StadiumLevelRepository.class);
        sectionRepository = mock(SeatingSectionRepository.class);
        gateRepository = mock(VenueGateRepository.class);
        officialSeatInventoryService = mock(OfficialSeatInventoryService.class);

        service = new SpatialMappingServiceImpl(
                stadiumRepository,
                levelRepository,
                sectionRepository,
                gateRepository,
                officialSeatInventoryService
        );

        stadiumId = UUID.randomUUID();
        level0Id = UUID.randomUUID();

        StadiumEntity stadium = new StadiumEntity(
                "NMS-AHM", "Narendra Modi Stadium", "Ahmedabad", "India",
                132000, null, null, null, "1.0.0"
        );
        ReflectionTestUtils.setField(stadium, "id", stadiumId);
        when(stadiumRepository.findById(stadiumId)).thenReturn(Optional.of(stadium));

        StadiumLevelEntity level0 = new StadiumLevelEntity(
                stadiumId, 0, "Main Podium Concourse", new BigDecimal("8.5"), "CONCOURSE", "{}", "VERIFIED"
        );
        ReflectionTestUtils.setField(level0, "id", level0Id);
        when(levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId)).thenReturn(List.of(level0));
    }

    @Test
    @DisplayName("Detects duplicate IDs, missing parent levels/sections, invalid coordinates, and conflict with existing verified records")
    void previewValidationDetectsAllSpatialErrors() {
        SeatingSectionEntity verifiedSection = new SeatingSectionEntity(
                stadiumId, level0Id, "SEC-E1", "East Stand Verified", "LOWER_TIER",
                4500, null, null, "ACTIVE", "VERIFIED"
        );
        when(sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadiumId)).thenReturn(List.of(verifiedSection));
        when(gateRepository.findByStadiumIdOrderByGateCodeAsc(stadiumId)).thenReturn(List.of());
        when(officialSeatInventoryService.existsByStadiumAndSeatCode(any(), any())).thenReturn(false);

        SpatialMappingImportCommand badCommand = new SpatialMappingImportCommand(
                true,
                null, // missing attribution at batch & item levels
                "VERIFIED", // forbidden direct VERIFIED elevation
                List.of(
                        new SectionMappingItem("SEC-E1", "Overwrite Attempt", "BAD_TIER", "East", "B1", 9, -5, 9999.0, 0.0, 0.0, null),
                        new SectionMappingItem("SEC-NEW", "Dup 1", "LOWER_TIER", "East", "B2", 0, 100, 120.0, 0.0, 10.0, "Survey"),
                        new SectionMappingItem("SEC-NEW", "Dup 2", "LOWER_TIER", "East", "B2", 0, 100, 120.0, 0.0, 10.0, "Survey")
                ),
                List.of(
                        new GateMappingItem("GATE-X", "Gate Missing Ref", "UNKNOWN_TYPE", 0, 220.0, 23.0, null, null, null, 4, true, "VIP", List.of("NON_EXISTENT"), null)
                ),
                List.of(
                        new SeatMappingItem("LOWER_TIER", "East", "MISSING_SEC", "B1", "A", "1", "PREVIEW-EST-1", 10.0, 10.0, 5.0, null, null, "Survey")
                )
        );

        SpatialMappingImportResultDto result = service.previewImport(stadiumId, badCommand, "staff-1");

        assertFalse(result.valid());
        assertEquals("PENDING_VERIFICATION", result.assignedProvenance());
        assertTrue(result.errorCount() >= 8);

        List<String> errorCodes = result.issues().stream()
                .map(i -> i.errorCode())
                .toList();
        assertTrue(errorCodes.contains("PROVENANCE_ELEVATION_FORBIDDEN"));
        assertTrue(errorCodes.contains("CONFLICT_VERIFIED_RECORD"));
        assertTrue(errorCodes.contains("MISSING_PARENT_LEVEL"));
        assertTrue(errorCodes.contains("INVALID_TIER"));
        assertTrue(errorCodes.contains("INVALID_COORDINATES"));
        assertTrue(errorCodes.contains("DUPLICATE_CODE_IN_PAYLOAD"));
        assertTrue(errorCodes.contains("INVALID_GATE_TYPE"));
        assertTrue(errorCodes.contains("MISSING_ASSOCIATED_SECTION"));
        assertTrue(errorCodes.contains("MISSING_PARENT_SECTION"));
        assertTrue(errorCodes.contains("DISALLOWED_PREVIEW_SEAT_CODE"));
    }

    @Test
    @DisplayName("Commits valid gate + section + seat package with JTS coordinates into PENDING_VERIFICATION and blocks ESTIMATED promotion")
    void commitValidImportAndBlockEstimatedPromotion() {
        when(sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadiumId)).thenReturn(List.of());
        when(gateRepository.findByStadiumIdOrderByGateCodeAsc(stadiumId)).thenReturn(List.of());
        when(officialSeatInventoryService.existsByStadiumAndSeatCode(any(), any())).thenReturn(false);

        when(sectionRepository.save(any())).thenAnswer(inv -> {
            SeatingSectionEntity entity = inv.getArgument(0);
            ReflectionTestUtils.setField(entity, "id", UUID.randomUUID());
            return entity;
        });
        when(gateRepository.save(any())).thenAnswer(inv -> {
            VenueGateEntity entity = inv.getArgument(0);
            ReflectionTestUtils.setField(entity, "id", UUID.randomUUID());
            return entity;
        });
        UUID createdSeatId = UUID.randomUUID();
        when(officialSeatInventoryService.registerSeatsWithInitialProvenance(any(), any(), any(), any()))
                .thenReturn(List.of(createdSeatId));

        SpatialMappingImportCommand validCommand = new SpatialMappingImportCommand(
                false,
                "Populous / L&T Survey 2026",
                "PENDING_VERIFICATION",
                List.of(
                        new SectionMappingItem("SEC-EAST-L1", "East Lower", "LOWER_TIER", "East Stand", "BLK-E1", 0, 1400, 118.0, 0.0, 12.0, null)
                ),
                List.of(
                        new GateMappingItem("GATE-2", "East Concourse Gate", "SPECTATOR_ENTRANCE", 0, 72.5985, 23.0917, 178.0, 0.0, 8.5, 14, true, "General Spectators", List.of("SEC-EAST-L1"), null)
                ),
                List.of(
                        new SeatMappingItem("LOWER_TIER", "East Stand", "SEC-EAST-L1", "BLK-E1", "A", "1", "NMS-EL1-A-1", 112.4, 2.1, 9.4, null, null, null)
                )
        );

        SpatialMappingImportResultDto result = service.commitImport(stadiumId, validCommand, "staff-user");

        assertTrue(result.valid());
        assertEquals("PENDING_VERIFICATION", result.assignedProvenance());
        assertEquals(1, result.createdSectionIds().size());
        assertEquals(1, result.createdGateIds().size());
        assertEquals(1, result.createdSeatIds().size());
        verify(gateRepository).save(any(VenueGateEntity.class));

        // Verify public bundle never leaks PENDING_VERIFICATION or ESTIMATED rows
        VenueGateEntity estGate = new VenueGateEntity(
                stadiumId, level0Id, "GATE-EST", "Est Gate", "MAIN_GATE",
                null, null, 4, true, "OPERATIONAL", "ESTIMATED"
        );
        ReflectionTestUtils.setField(estGate, "id", UUID.randomUUID());
        when(gateRepository.findVerifiedByStadiumIdOrderByGateCodeAsc(stadiumId)).thenReturn(List.of(estGate));
        when(sectionRepository.findVerifiedByStadiumIdOrderBySectionCodeAsc(stadiumId)).thenReturn(List.of());
        when(officialSeatInventoryService.getPublishedSeatsForStadium(stadiumId, null)).thenReturn(List.of());

        StadiumSpatialMappingBundleDto publicBundle = service.getPublicSpatialMappings(stadiumId, null);
        assertFalse(publicBundle.hasVerifiedMappings());
        assertTrue(publicBundle.estimatedPreviewOnly());
        assertEquals(0, publicBundle.gates().size());

        // Block direct promotion of ESTIMATED gate to VERIFIED
        UUID estGateId = estGate.getId();
        when(gateRepository.findById(estGateId)).thenReturn(Optional.of(estGate));
        assertThrows(
                BusinessValidationException.class,
                () -> service.governGate(
                        stadiumId,
                        estGateId,
                        new SpatialMappingDecisionCommand("VERIFY", "Attempting to promote estimated", null),
                        "admin-1"
                )
        );
    }

    @Test
    @DisplayName("Updates gate associatedSectionCodes and exposes verified public gate-section mapping")
    void publicBundleLinksVerifiedGatesAndSectionsAndSeats() {
        UUID secId = UUID.randomUUID();
        SeatingSectionEntity verifiedSection = new SeatingSectionEntity(
                stadiumId, level0Id, "SEC-N1", "North Pavilion", "LOWER_TIER", 2000, null, null, "ACTIVE", "PUBLISHED"
        );
        verifiedSection.setStandName("North Stand");
        verifiedSection.setBlockCode("BLK-N1");
        verifiedSection.setLocalCenterX(0.0);
        verifiedSection.setLocalCenterY(118.0);
        verifiedSection.setLocalCenterZ(12.0);
        ReflectionTestUtils.setField(verifiedSection, "id", secId);

        UUID gateId = UUID.randomUUID();
        VenueGateEntity pendingGate = new VenueGateEntity(
                stadiumId, level0Id, "GATE-1", "North Plaza Main Gate", "MAIN_GATE",
                null, null, 18, true, "OPERATIONAL", "PENDING_VERIFICATION"
        );
        pendingGate.setLocalElevationZ(8.5);
        pendingGate.setEntryRestrictions("All Spectators");
        pendingGate.setAssociatedSections("SEC-N1");
        ReflectionTestUtils.setField(pendingGate, "id", gateId);

        when(sectionRepository.findVerifiedByStadiumIdOrderBySectionCodeAsc(stadiumId)).thenReturn(List.of(verifiedSection));
        when(sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadiumId)).thenReturn(List.of(verifiedSection));
        when(gateRepository.findById(gateId)).thenReturn(Optional.of(pendingGate));
        when(gateRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        SpatialGateMappingDto verifiedGateDto = service.governGate(
                stadiumId,
                gateId,
                new SpatialMappingDecisionCommand("VERIFY", "CAD Survey Checked", List.of("SEC-N1")),
                "admin-uid"
        );

        assertEquals("VERIFIED", verifiedGateDto.provenanceStatus());
        assertEquals(List.of("SEC-N1"), verifiedGateDto.associatedSectionCodes());
        assertNotNull(verifiedGateDto.verifiedAt());

        when(gateRepository.findVerifiedByStadiumIdOrderByGateCodeAsc(stadiumId)).thenReturn(List.of(pendingGate));
        when(officialSeatInventoryService.getPublishedSeatsForStadium(stadiumId, null)).thenReturn(List.of(
                new OfficialSeatInventoryDto(
                        UUID.randomUUID(), stadiumId, null, secId, "SEC-N1", "R1", "1",
                        "NMS-N1-A-1", secId, "SEATING_SECTION", "TICKETMASTER", "EXT-1",
                        "Official Survey", "VERIFIED", "AVAILABLE", Instant.now(), true,
                        "staff", "admin", null, Instant.now(),
                        "LOWER_TIER", "North Stand", "BLK-N1", 0.0, 110.0, 8.2, null
                )
        ));

        StadiumSpatialMappingBundleDto publicBundle = service.getPublicSpatialMappings(stadiumId, null);
        assertTrue(publicBundle.hasVerifiedMappings());
        assertEquals(1, publicBundle.sections().size());
        assertEquals(List.of("GATE-1"), publicBundle.sections().get(0).associatedGateCodes());
        assertEquals(1L, publicBundle.sections().get(0).mappedSeatCount());
        assertEquals(1, publicBundle.gates().size());
        assertEquals(1, publicBundle.seats().size());
        assertEquals("North Stand", publicBundle.seats().get(0).standName());
    }
}
