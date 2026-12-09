package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import com.stadiumx.stadiums.api.dto.Venue3DModelBoundsDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelOriginDto;
import com.stadiumx.stadiums.infrastructure.persistence.converter.Venue3DModelBoundsConverter;
import com.stadiumx.stadiums.infrastructure.persistence.converter.Venue3DModelOriginConverter;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "venue_3d_model_manifests")
public class Venue3DModelManifestEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "coordinate_reference_id")
    private UUID coordinateReferenceId;

    @Column(name = "model_name", nullable = false, length = 255)
    private String modelName;

    @Column(name = "model_version", nullable = false, length = 64)
    private String modelVersion;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "asset_url", nullable = false, length = 1024)
    private String assetUrl;

    @Column(name = "asset_format", nullable = false, length = 16)
    private String assetFormat;

    @Column(name = "checksum_sha256", nullable = false, length = 64)
    private String checksumSha256;

    @Column(name = "asset_size_bytes")
    private Long assetSizeBytes;

    @Column(name = "draco_version", length = 32)
    private String dracoVersion;

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "DRAFT";

    @Column(name = "validation_status", nullable = false, length = 32)
    private String validationStatus = "PENDING";

    @Column(name = "validation_notes", columnDefinition = "TEXT")
    private String validationNotes;

    @Column(name = "validated_at")
    private Instant validatedAt;

    @Column(name = "coordinate_frame", nullable = false, length = 32)
    private String coordinateFrame = "THREE_JS_Y_UP";

    @Column(name = "coordinate_units", nullable = false, length = 16)
    private String coordinateUnits = "METERS";

    @Convert(converter = Venue3DModelOriginConverter.class)
    @Column(name = "origin_metadata", columnDefinition = "jsonb", nullable = false)
    private Venue3DModelOriginDto originMetadata = new Venue3DModelOriginDto(null, null, null, null, null, null);

    @Convert(converter = Venue3DModelBoundsConverter.class)
    @Column(name = "bounds_metadata", columnDefinition = "jsonb")
    private Venue3DModelBoundsDto boundsMetadata;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "venue_3d_model_levels", joinColumns = @JoinColumn(name = "model_id"))
    @Column(name = "level_id", nullable = false)
    private Set<UUID> supportedLevelIds = new LinkedHashSet<>();

    @Column(name = "is_active", nullable = false)
    private boolean active = false;

    @Column(name = "withdrawn", nullable = false)
    private boolean withdrawn = false;

    @Column(name = "active_asset_id")
    private UUID activeAssetId;

    @Column(name = "created_by", length = 128)
    private String createdBy;

    @Column(name = "updated_by", length = 128)
    private String updatedBy;

    @Column(name = "verified_by", length = 128)
    private String verifiedBy;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "published_by", length = 128)
    private String publishedBy;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "rejected_by", length = 128)
    private String rejectedBy;

    @Column(name = "rejected_at")
    private Instant rejectedAt;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @Column(name = "withdrawn_by", length = 128)
    private String withdrawnBy;

    @Column(name = "withdrawn_at")
    private Instant withdrawnAt;

    @Column(name = "withdrawal_reason", columnDefinition = "TEXT")
    private String withdrawalReason;

    public Venue3DModelManifestEntity() {
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public UUID getCoordinateReferenceId() {
        return coordinateReferenceId;
    }

    public void setCoordinateReferenceId(UUID coordinateReferenceId) {
        this.coordinateReferenceId = coordinateReferenceId;
    }

    public String getModelName() {
        return modelName;
    }

    public void setModelName(String modelName) {
        this.modelName = modelName;
    }

    public String getModelVersion() {
        return modelVersion;
    }

    public void setModelVersion(String modelVersion) {
        this.modelVersion = modelVersion;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getAssetUrl() {
        return assetUrl;
    }

    public void setAssetUrl(String assetUrl) {
        this.assetUrl = assetUrl;
    }

    public String getAssetFormat() {
        return assetFormat;
    }

    public void setAssetFormat(String assetFormat) {
        this.assetFormat = assetFormat;
    }

    public String getChecksumSha256() {
        return checksumSha256;
    }

    public void setChecksumSha256(String checksumSha256) {
        this.checksumSha256 = checksumSha256;
    }

    public Long getAssetSizeBytes() {
        return assetSizeBytes;
    }

    public void setAssetSizeBytes(Long assetSizeBytes) {
        this.assetSizeBytes = assetSizeBytes;
    }

    public String getDracoVersion() {
        return dracoVersion;
    }

    public void setDracoVersion(String dracoVersion) {
        this.dracoVersion = dracoVersion;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus;
    }

    public String getValidationStatus() {
        return validationStatus;
    }

    public void setValidationStatus(String validationStatus) {
        this.validationStatus = validationStatus;
    }

    public String getValidationNotes() {
        return validationNotes;
    }

    public void setValidationNotes(String validationNotes) {
        this.validationNotes = validationNotes;
    }

    public Instant getValidatedAt() {
        return validatedAt;
    }

    public void setValidatedAt(Instant validatedAt) {
        this.validatedAt = validatedAt;
    }

    public String getCoordinateFrame() {
        return coordinateFrame;
    }

    public void setCoordinateFrame(String coordinateFrame) {
        this.coordinateFrame = coordinateFrame;
    }

    public String getCoordinateUnits() {
        return coordinateUnits;
    }

    public void setCoordinateUnits(String coordinateUnits) {
        this.coordinateUnits = coordinateUnits;
    }

    public Venue3DModelOriginDto getOriginMetadata() {
        return originMetadata;
    }

    public void setOriginMetadata(Venue3DModelOriginDto originMetadata) {
        this.originMetadata = originMetadata != null
                ? originMetadata
                : new Venue3DModelOriginDto(null, null, null, null, null, null);
    }

    public Venue3DModelBoundsDto getBoundsMetadata() {
        return boundsMetadata;
    }

    public void setBoundsMetadata(Venue3DModelBoundsDto boundsMetadata) {
        this.boundsMetadata = boundsMetadata;
    }

    public Set<UUID> getSupportedLevelIds() {
        return supportedLevelIds;
    }

    public void setSupportedLevelIds(Set<UUID> supportedLevelIds) {
        this.supportedLevelIds = supportedLevelIds != null ? supportedLevelIds : new LinkedHashSet<>();
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public boolean isWithdrawn() {
        return withdrawn;
    }

    public void setWithdrawn(boolean withdrawn) {
        this.withdrawn = withdrawn;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(String createdBy) {
        this.createdBy = createdBy;
    }

    public String getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(String updatedBy) {
        this.updatedBy = updatedBy;
    }

    public String getVerifiedBy() {
        return verifiedBy;
    }

    public void setVerifiedBy(String verifiedBy) {
        this.verifiedBy = verifiedBy;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }

    public void setVerifiedAt(Instant verifiedAt) {
        this.verifiedAt = verifiedAt;
    }

    public String getPublishedBy() {
        return publishedBy;
    }

    public void setPublishedBy(String publishedBy) {
        this.publishedBy = publishedBy;
    }

    public Instant getPublishedAt() {
        return publishedAt;
    }

    public void setPublishedAt(Instant publishedAt) {
        this.publishedAt = publishedAt;
    }

    public String getRejectedBy() {
        return rejectedBy;
    }

    public void setRejectedBy(String rejectedBy) {
        this.rejectedBy = rejectedBy;
    }

    public Instant getRejectedAt() {
        return rejectedAt;
    }

    public void setRejectedAt(Instant rejectedAt) {
        this.rejectedAt = rejectedAt;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public void setRejectionReason(String rejectionReason) {
        this.rejectionReason = rejectionReason;
    }

    public String getWithdrawnBy() {
        return withdrawnBy;
    }

    public void setWithdrawnBy(String withdrawnBy) {
        this.withdrawnBy = withdrawnBy;
    }

    public Instant getWithdrawnAt() {
        return withdrawnAt;
    }

    public void setWithdrawnAt(Instant withdrawnAt) {
        this.withdrawnAt = withdrawnAt;
    }

    public String getWithdrawalReason() {
        return withdrawalReason;
    }

    public void setWithdrawalReason(String withdrawalReason) {
        this.withdrawalReason = withdrawalReason;
    }

    public UUID getActiveAssetId() {
        return activeAssetId;
    }

    public void setActiveAssetId(UUID activeAssetId) {
        this.activeAssetId = activeAssetId;
    }
}
