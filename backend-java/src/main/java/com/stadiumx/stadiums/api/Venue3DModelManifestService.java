package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.Venue3DModelManifestDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelValidationResultDto;
import com.stadiumx.stadiums.api.dto.RegisterVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.UpdateVenue3DModelCommand;
import java.util.List;
import java.util.UUID;

public interface Venue3DModelManifestService {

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
     * Authorized management: perform technical metadata validation without auto-promoting provenance.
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
