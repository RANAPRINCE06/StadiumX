package com.stadiumx.stadiums;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.dto.RegisterVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.UpdateVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.Venue3DModelBoundsDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelFormat;
import com.stadiumx.stadiums.api.dto.Venue3DModelManifestDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelOriginDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelValidationResultDto;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.Venue3DModelManifestRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.Venue3DModelManifestEntity;
import com.stadiumx.stadiums.internal.Venue3DModelManifestServiceImpl;
import java.math.BigDecimal;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class Venue3DModelManifestServiceImplTest {

    private static final String VALID_SHA256 =
            "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";

    @Mock
    private Venue3DModelManifestRepository manifestRepository;
    @Mock
    private StadiumRepository stadiumRepository;
    @Mock
    private StadiumLevelRepository stadiumLevelRepository;
    @Mock
    private SpatialCoordinateReferenceRepository coordinateReferenceRepository;

    private Venue3DModelManifestServiceImpl service;
    private UUID stadiumId;
    private UUID levelId;

    @BeforeEach
    void setUp() {
        service = new Venue3DModelManifestServiceImpl(
                manifestRepository,
                stadiumRepository,
                stadiumLevelRepository,
                coordinateReferenceRepository,
                new ObjectMapper()
        );
        stadiumId = UUID.randomUUID();
        levelId = UUID.randomUUID();
        when(stadiumRepository.existsById(stadiumId)).thenReturn(true);
    }

    @Test
    @DisplayName("Blocks self-assigning VERIFIED or PUBLISHED during draft registration")
    void blocksPublicProvenanceOnRegistration() {
        RegisterVenue3DModelCommand verifiedAttempt = new RegisterVenue3DModelCommand(
                "Stadium Bowl",
                "1.0.0",
                "https://assets.stadiumx.io/models/test.glb",
                Venue3DModelFormat.GLB,
                VALID_SHA256,
                1024L,
                "1.5.6",
                null,
                "THREE_JS_Y_UP",
                "METERS",
                null,
                null,
                List.of(),
                "VERIFIED",
                "Attempt to skip verification"
        );

        assertThrows(BusinessValidationException.class,
                () -> service.registerDraftModel(stadiumId, verifiedAttempt, "staff-1"));
    }

    @Test
    @DisplayName("Rejects unsafe asset URLs, malformed checksums, and non-matching extensions")
    void rejectsUnsafeAssetInputs() {
        RegisterVenue3DModelCommand httpCmd = new RegisterVenue3DModelCommand(
                "Bad URL",
                "1.0.0",
                "http://insecure.example.com/model.glb",
                Venue3DModelFormat.GLB,
                VALID_SHA256,
                1024L,
                null,
                null,
                "THREE_JS_Y_UP",
                "METERS",
                null,
                null,
                List.of(),
                "DRAFT",
                null
        );
        assertThrows(BusinessValidationException.class,
                () -> service.registerDraftModel(stadiumId, httpCmd, "staff-1"));

        RegisterVenue3DModelCommand extMismatch = new RegisterVenue3DModelCommand(
                "Mismatch Format",
                "1.0.1",
                "/models/venue.gltf",
                Venue3DModelFormat.GLB,
                VALID_SHA256,
                1024L,
                null,
                null,
                "THREE_JS_Y_UP",
                "METERS",
                null,
                null,
                List.of(),
                "DRAFT",
                null
        );
        assertThrows(BusinessValidationException.class,
                () -> service.registerDraftModel(stadiumId, extMismatch, "staff-1"));

        RegisterVenue3DModelCommand badChecksum = new RegisterVenue3DModelCommand(
                "Bad Hash",
                "1.0.2",
                "/models/venue.glb",
                Venue3DModelFormat.GLB,
                "not-a-sha256-digest",
                1024L,
                null,
                null,
                "THREE_JS_Y_UP",
                "METERS",
                null,
                null,
                List.of(),
                "DRAFT",
                null
        );
        assertThrows(BusinessValidationException.class,
                () -> service.registerDraftModel(stadiumId, badChecksum, "staff-1"));
    }

    @Test
    @DisplayName("Technical validation does not auto-promote provenance status and publish requires VERIFIED")
    void technicalValidationDoesNotPromoteProvenanceAndPublishRequiresVerify() {
        UUID modelId = UUID.randomUUID();
        Venue3DModelManifestEntity draft = buildEntity(modelId, "1.0.0", "DRAFT", false, false);
        when(manifestRepository.findByIdAndStadiumId(modelId, stadiumId)).thenReturn(Optional.of(draft));
        when(manifestRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        Venue3DModelValidationResultDto validation = service.validateModelMetadata(stadiumId, modelId, "staff-1");
        assertTrue(validation.valid());
        assertEquals("VALIDATED", validation.validationStatus());
        assertEquals("DRAFT", validation.provenanceStatus());

        // Attempting direct publication from DRAFT must fail
        assertThrows(BusinessValidationException.class,
                () -> service.publishModel(stadiumId, modelId, "admin-1"));

        // Verify then publish succeeds
        Venue3DModelManifestDto verified = service.verifyModel(stadiumId, modelId, "Survey checked", "admin-1");
        assertEquals("VERIFIED", verified.provenanceStatus());
        assertEquals("admin-1", verified.verifiedBy());

        Venue3DModelManifestEntity existingActive = buildEntity(UUID.randomUUID(), "0.9.0", "PUBLISHED", true, false);
        when(manifestRepository.findByStadiumIdAndActiveTrue(stadiumId)).thenReturn(List.of(existingActive));
        when(manifestRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        Venue3DModelManifestDto published = service.publishModel(stadiumId, modelId, "admin-1");
        assertEquals("PUBLISHED", published.provenanceStatus());
        assertTrue(published.active());
        assertFalse(existingActive.isActive());
        verify(manifestRepository).saveAndFlush(existingActive);
    }

    @Test
    @DisplayName("Public discovery strictly excludes DRAFT, ESTIMATED, PLACEHOLDER, REJECTED, and withdrawn records")
    void publicDiscoveryExcludesNonVerifiedAndWithdrawnModels() {
        for (String nonPublic : List.of("DRAFT", "ESTIMATED", "PLACEHOLDER", "UNVERIFIED", "REJECTED")) {
            Venue3DModelManifestEntity leaked = buildEntity(UUID.randomUUID(), "1.0.0", nonPublic, true, false);
            when(manifestRepository.findActivePublicByStadiumId(stadiumId)).thenReturn(List.of(leaked));
            assertThrows(ResourceNotFoundException.class,
                    () -> service.getPublishedModelForStadium(stadiumId, null));
        }

        Venue3DModelManifestEntity withdrawn = buildEntity(UUID.randomUUID(), "1.1.0", "PUBLISHED", false, true);
        when(manifestRepository.findActivePublicByStadiumId(stadiumId)).thenReturn(List.of(withdrawn));
        assertThrows(ResourceNotFoundException.class,
                () -> service.getPublishedModelForStadium(stadiumId, null));
    }

    @Test
    @DisplayName("Public level discovery requires valid stadium level membership")
    void publicLevelDiscoveryRequiresLevelMembership() {
        StadiumLevelEntity level = new StadiumLevelEntity(stadiumId, 1, "Lower Concourse", BigDecimal.valueOf(4.5));
        level.setId(levelId);
        when(stadiumLevelRepository.findById(levelId)).thenReturn(Optional.of(level));

        UUID otherLevel = UUID.randomUUID();
        Venue3DModelManifestEntity published = buildEntity(UUID.randomUUID(), "1.0.0", "PUBLISHED", true, false);
        published.setSupportedLevelIds(new LinkedHashSet<>(Set.of(otherLevel)));
        when(manifestRepository.findActivePublicByStadiumId(stadiumId)).thenReturn(List.of(published));

        assertThrows(ResourceNotFoundException.class,
                () -> service.getPublishedModelForLevel(stadiumId, levelId));

        published.setSupportedLevelIds(new LinkedHashSet<>(Set.of(levelId)));
        Venue3DModelManifestDto dto = service.getPublishedModelForLevel(stadiumId, levelId);
        assertEquals(List.of(levelId), dto.supportedLevelIds());
    }

    @Test
    @DisplayName("Draft metadata update resets validationStatus and blocks editing PUBLISHED records")
    void draftUpdateResetsValidationAndProtectsPublished() {
        UUID draftId = UUID.randomUUID();
        Venue3DModelManifestEntity draft = buildEntity(draftId, "1.0.0", "DRAFT", false, false);
        draft.setValidationStatus("VALIDATED");
        when(manifestRepository.findByIdAndStadiumId(draftId, stadiumId)).thenReturn(Optional.of(draft));
        when(manifestRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        UpdateVenue3DModelCommand update = new UpdateVenue3DModelCommand(
                "Updated Stadium Shell",
                "/models/stadium-v1-fix.glb",
                Venue3DModelFormat.GLB,
                null,
                2048L,
                "1.5.6",
                null,
                "THREE_JS_Y_UP",
                "METERS",
                new Venue3DModelOriginDto(0.0, 0.0, 0.0, "PITCH_CENTER", 0.0, "Aligned"),
                new Venue3DModelBoundsDto(-120.0, 0.0, -120.0, 120.0, 45.0, 120.0, 175.0),
                null,
                "Fixed pitch elevation alignment"
        );

        Venue3DModelManifestDto updated = service.updateDraftModel(stadiumId, draftId, update, "staff-2");
        assertEquals("PENDING", updated.validationStatus());
        assertEquals("Updated Stadium Shell", updated.modelName());
        assertNotNull(updated.boundsMetadata());

        draft.setProvenanceStatus("PUBLISHED");
        assertThrows(BusinessValidationException.class,
                () -> service.updateDraftModel(stadiumId, draftId, update, "staff-2"));
    }

    private Venue3DModelManifestEntity buildEntity(UUID id, String version, String provenance, boolean active, boolean withdrawn) {
        Venue3DModelManifestEntity entity = new Venue3DModelManifestEntity();
        entity.setId(id);
        entity.setStadiumId(stadiumId);
        entity.setModelName("Surveyed Venue Twin");
        entity.setModelVersion(version);
        entity.setAssetUrl("https://assets.stadiumx.io/models/venue-" + version + ".glb");
        entity.setAssetFormat("GLB");
        entity.setChecksumSha256(VALID_SHA256);
        entity.setAssetSizeBytes(4096L);
        entity.setCoordinateFrame("THREE_JS_Y_UP");
        entity.setCoordinateUnits("METERS");
        entity.setOriginMetadata(null);
        entity.setProvenanceStatus(provenance);
        entity.setValidationStatus("VALIDATED");
        entity.setActive(active);
        entity.setWithdrawn(withdrawn);
        return entity;
    }
}
