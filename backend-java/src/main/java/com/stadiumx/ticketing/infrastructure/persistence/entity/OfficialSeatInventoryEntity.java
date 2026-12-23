package com.stadiumx.ticketing.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "official_seat_inventory",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_official_seat_stadium_code", columnNames = {"stadium_id", "official_seat_code"})
        }
)
public class OfficialSeatInventoryEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "event_id", length = 128)
    private String eventId;

    @Column(name = "seating_section_id", nullable = false)
    private UUID seatingSectionId;

    @Column(name = "section_code", nullable = false, length = 32)
    private String sectionCode;

    @Column(name = "row_code", nullable = false, length = 16)
    private String rowCode;

    @Column(name = "seat_number", nullable = false, length = 32)
    private String seatNumber;

    @Column(name = "official_seat_code", nullable = false, length = 64)
    private String officialSeatCode;

    @Column(name = "spatial_object_id")
    private UUID spatialObjectId;

    @Column(name = "spatial_object_type", length = 32)
    private String spatialObjectType;

    @Column(name = "provider_code", length = 64)
    private String providerCode;

    @Column(name = "external_seat_ref", length = 128)
    private String externalSeatRef;

    @Column(name = "source_attribution", length = 255)
    private String sourceAttribution;

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "PENDING_VERIFICATION";

    @Column(name = "availability_status", nullable = false, length = 32)
    private String availabilityStatus = "UNKNOWN";

    @Column(name = "availability_updated_at")
    private Instant availabilityUpdatedAt;

    @Column(name = "created_by", length = 128)
    private String createdBy;

    @Column(name = "verified_by", length = 128)
    private String verifiedBy;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "published_by", length = 128)
    private String publishedBy;

    @Column(name = "published_at")
    private Instant publishedAt;

    public OfficialSeatInventoryEntity() {
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public String getEventId() {
        return eventId;
    }

    public void setEventId(String eventId) {
        this.eventId = eventId;
    }

    public UUID getSeatingSectionId() {
        return seatingSectionId;
    }

    public void setSeatingSectionId(UUID seatingSectionId) {
        this.seatingSectionId = seatingSectionId;
    }

    public String getSectionCode() {
        return sectionCode;
    }

    public void setSectionCode(String sectionCode) {
        this.sectionCode = sectionCode;
    }

    public String getRowCode() {
        return rowCode;
    }

    public void setRowCode(String rowCode) {
        this.rowCode = rowCode;
    }

    public String getSeatNumber() {
        return seatNumber;
    }

    public void setSeatNumber(String seatNumber) {
        this.seatNumber = seatNumber;
    }

    public String getOfficialSeatCode() {
        return officialSeatCode;
    }

    public void setOfficialSeatCode(String officialSeatCode) {
        this.officialSeatCode = officialSeatCode;
    }

    public UUID getSpatialObjectId() {
        return spatialObjectId;
    }

    public void setSpatialObjectId(UUID spatialObjectId) {
        this.spatialObjectId = spatialObjectId;
    }

    public String getSpatialObjectType() {
        return spatialObjectType;
    }

    public void setSpatialObjectType(String spatialObjectType) {
        this.spatialObjectType = spatialObjectType;
    }

    public String getProviderCode() {
        return providerCode;
    }

    public void setProviderCode(String providerCode) {
        this.providerCode = providerCode;
    }

    public String getExternalSeatRef() {
        return externalSeatRef;
    }

    public void setExternalSeatRef(String externalSeatRef) {
        this.externalSeatRef = externalSeatRef;
    }

    public String getSourceAttribution() {
        return sourceAttribution;
    }

    public void setSourceAttribution(String sourceAttribution) {
        this.sourceAttribution = sourceAttribution;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus;
    }

    public String getAvailabilityStatus() {
        return availabilityStatus;
    }

    public void setAvailabilityStatus(String availabilityStatus) {
        this.availabilityStatus = availabilityStatus;
    }

    public Instant getAvailabilityUpdatedAt() {
        return availabilityUpdatedAt;
    }

    public void setAvailabilityUpdatedAt(Instant availabilityUpdatedAt) {
        this.availabilityUpdatedAt = availabilityUpdatedAt;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(String createdBy) {
        this.createdBy = createdBy;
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

    @jakarta.persistence.Column(name = "tier", length = 32)
    private String tier;

    @jakarta.persistence.Column(name = "stand_name", length = 128)
    private String standName;

    @jakarta.persistence.Column(name = "block_code", length = 32)
    private String blockCode;

    @jakarta.persistence.Column(name = "local_x")
    private Double localX;

    @jakarta.persistence.Column(name = "local_y")
    private Double localY;

    @jakarta.persistence.Column(name = "local_z")
    private Double localZ;

    @jakarta.persistence.Column(name = "rejection_reason", length = 512)
    private String rejectionReason;

    @jakarta.persistence.Column(name = "price_cents")
    private Long priceCents;

    public String getTier() {
        return tier;
    }

    public void setTier(String tier) {
        this.tier = tier;
    }

    public String getStandName() {
        return standName;
    }

    public void setStandName(String standName) {
        this.standName = standName;
    }

    public String getBlockCode() {
        return blockCode;
    }

    public void setBlockCode(String blockCode) {
        this.blockCode = blockCode;
    }

    public Double getLocalX() {
        return localX;
    }

    public void setLocalX(Double localX) {
        this.localX = localX;
    }

    public Double getLocalY() {
        return localY;
    }

    public void setLocalY(Double localY) {
        this.localY = localY;
    }

    public Double getLocalZ() {
        return localZ;
    }

    public void setLocalZ(Double localZ) {
        this.localZ = localZ;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public void setRejectionReason(String rejectionReason) {
        this.rejectionReason = rejectionReason;
    }

    public Long getPriceCents() {
        return priceCents;
    }

    public void setPriceCents(Long priceCents) {
        this.priceCents = priceCents;
    }
}
