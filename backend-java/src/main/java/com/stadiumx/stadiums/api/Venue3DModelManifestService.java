package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.RegisterVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.UpdateVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.Venue3DModelAssetDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelManifestDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelValidationResultDto;
import java.util.List;
import java.util.UUID;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

public interface Venue3DModelManifestService {

    record Venue3DAssetDeliveryResource(
            Venue3DModelAssetDto asset,
            Resource resource,
            boolean publicCacheable
    ) {
    }

    /**
     * Public discovery: returns only VERIFIED or PUBLISHED active, non-withdrawn model metadata.
     */
    Venue3DModelManifestDto getPublishedModelForStadium(UUID stadiumId, UUID levelId);

    /**
     * Public discovery: returns a specific published/verified non-withdrawn version.
     */
    Venue3DModelManifestDto getPublishedModelVersion(UUID stadiumId, String modelVersion);

    /**
     * Public discovery: returns active verified/published model metadata supporting the selected level.
     */
    Venue3DModelManifestDto getPublishedModelForLevel(UUID stadiumId, UUID levelId);

    /**
     * Authorized management: retrieve full model version history (including DRAFT/ESTIMATED/REJECTED).
     */
    List<Venue3DModelManifestDto> getModelHistory(UUID stadiumId);

    /**
     * Authorized management: retrieve a specific model record regardless of lifecycle state.
     */
    Venue3DModelManifestDto getModelById(UUID stadiumId, UUID modelId);

    /**
     * Authorized management: register a new non-public candidate/draft model reference.
     */
    Venue3DModelManifestDto registerDraftModel(UUID stadiumId, RegisterVenue3DModelCommand command, String actor);

    /**
     * Authorized management: update draft model metadata without altering provenance.
     */
    Venue3DModelManifestDto updateDraftModel(UUID stadiumId, UUID modelId, UpdateVenue3DModelCommand command, String actor);

    /**
     * Authorized management: upload a validated GLB/GLTF asset for an eligible DRAFT manifest.
     */
    Venue3DModelManifestDto uploadAssetForDraft(UUID stadiumId, UUID modelId, MultipartFile file, boolean replace, String actor);

    /**
     * Authorized management: retrieve stored asset metadata attached to a manifest.
     */
    Venue3DModelAssetDto getAssetMetadataForModel(UUID stadiumId, UUID modelId);

    /**
     * Public asset delivery: resolves the stored binary for the active VERIFIED/PUBLISHED, non-withdrawn manifest.
     */
    Venue3DAssetDeliveryResource loadPublishedActiveAsset(UUID stadiumId);

    /**
     * Public asset delivery: resolves the stored binary for a specific VERIFIED/PUBLISHED, non-withdrawn version.
     */
    Venue3DAssetDeliveryResource loadPublishedVersionAsset(UUID stadiumId, String modelVersion);

    /**
     * Operator preview delivery: resolves the stored binary for an authorized STAFF/COMMAND_ADMIN manifest inspection.
     */
    Venue3DAssetDeliveryResource loadOperatorModelAsset(UUID stadiumId, UUID modelId);

    /**
     * Authorized management: perform technical metadata and stored-asset integrity validation without auto-promoting provenance.
     */
    Venue3DModelValidationResultDto validateModelMetadata(UUID stadiumId, UUID modelId, String actor);

    /**
     * Authorized governance: record real-world verification before publication (VERIFIED).
     */
    Venue3DModelManifestDto verifyModel(UUID stadiumId, UUID modelId, String notes, String actor);

    /**
     * Authorized governance: publish a VERIFIED model as the active public Digital Twin manifest.
     */
    Venue3DModelManifestDto publishModel(UUID stadiumId, UUID modelId, String actor);

    /**
     * Authorized governance: reject a candidate model revision with explicit audit reason.
     */
    Venue3DModelManifestDto rejectModel(UUID stadiumId, UUID modelId, String reason, String actor);

    /**
     * Authorized governance: withdraw an active or verified model from public visibility while preserving history.
     */
    Venue3DModelManifestDto withdrawModel(UUID stadiumId, UUID modelId, String reason, String actor);
}
