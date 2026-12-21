package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import org.locationtech.jts.geom.Polygon;

@Entity
@Table(name = "seating_sections")
public class SeatingSectionEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "level_id", nullable = false)
    private UUID levelId;

    @Column(name = "section_code", nullable = false, length = 32)
    private String sectionCode;

    @Column(name = "name", nullable = false, length = 128)
    private String name;

    @Column(name = "tier", nullable = false, length = 32)
    private String tier = "GENERAL_STAND";

    @Column(name = "capacity", nullable = false)
    private int capacity = 0;

    @Column(name = "geographic_boundary", columnDefinition = "geometry(Polygon, 4326)")
    private Polygon geographicBoundary;

    @Column(name = "local_boundary", columnDefinition = "geometry(Polygon, 0)")
    private Polygon localBoundary;

    @Column(name = "status", nullable = false, length = 32)
    private String status = "ACTIVE";

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "DRAFT";

    public SeatingSectionEntity() {
    }

    public SeatingSectionEntity(UUID stadiumId, UUID levelId, String sectionCode, String name, String tier,
                                int capacity, Polygon geographicBoundary, Polygon localBoundary,
                                String status, String provenanceStatus) {
        this.stadiumId = stadiumId;
        this.levelId = levelId;
        this.sectionCode = sectionCode;
        this.name = name;
        this.tier = tier != null ? tier : "GENERAL_STAND";
        this.capacity = capacity;
        this.geographicBoundary = geographicBoundary;
        this.localBoundary = localBoundary;
        this.status = status != null ? status : "ACTIVE";
        this.provenanceStatus = provenanceStatus != null ? provenanceStatus : "DRAFT";
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public UUID getLevelId() {
        return levelId;
    }

    public void setLevelId(UUID levelId) {
        this.levelId = levelId;
    }

    public String getSectionCode() {
        return sectionCode;
    }

    public void setSectionCode(String sectionCode) {
        this.sectionCode = sectionCode;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getTier() {
        return tier;
    }

    public void setTier(String tier) {
        this.tier = tier;
    }

    public int getCapacity() {
        return capacity;
    }

    public void setCapacity(int capacity) {
        this.capacity = capacity;
    }

    public Polygon getGeographicBoundary() {
        return geographicBoundary;
    }

    public void setGeographicBoundary(Polygon geographicBoundary) {
        this.geographicBoundary = geographicBoundary;
    }

    public Polygon getLocalBoundary() {
        return localBoundary;
    }

    public void setLocalBoundary(Polygon localBoundary) {
        this.localBoundary = localBoundary;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus;
    }

    @jakarta.persistence.Column(name = "stand_name", length = 128)
    private String standName;

    @jakarta.persistence.Column(name = "block_code", length = 32)
    private String blockCode;

    @jakarta.persistence.Column(name = "local_center_x")
    private Double localCenterX;

    @jakarta.persistence.Column(name = "local_center_y")
    private Double localCenterY;

    @jakarta.persistence.Column(name = "local_center_z")
    private Double localCenterZ;

    @jakarta.persistence.Column(name = "source_attribution", length = 255)
    private String sourceAttribution;

    @jakarta.persistence.Column(name = "verified_by", length = 128)
    private String verifiedBy;

    @jakarta.persistence.Column(name = "verified_at")
    private java.time.Instant verifiedAt;

    @jakarta.persistence.Column(name = "rejection_reason", length = 512)
    private String rejectionReason;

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

    public Double getLocalCenterX() {
        return localCenterX;
    }

    public void setLocalCenterX(Double localCenterX) {
        this.localCenterX = localCenterX;
    }

    public Double getLocalCenterY() {
        return localCenterY;
    }

    public void setLocalCenterY(Double localCenterY) {
        this.localCenterY = localCenterY;
    }

    public Double getLocalCenterZ() {
        return localCenterZ;
    }

    public void setLocalCenterZ(Double localCenterZ) {
        this.localCenterZ = localCenterZ;
    }

    public String getSourceAttribution() {
        return sourceAttribution;
    }

    public void setSourceAttribution(String sourceAttribution) {
        this.sourceAttribution = sourceAttribution;
    }

    public String getVerifiedBy() {
        return verifiedBy;
    }

    public void setVerifiedBy(String verifiedBy) {
        this.verifiedBy = verifiedBy;
    }

    public java.time.Instant getVerifiedAt() {
        return verifiedAt;
    }

    public void setVerifiedAt(java.time.Instant verifiedAt) {
        this.verifiedAt = verifiedAt;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public void setRejectionReason(String rejectionReason) {
        this.rejectionReason = rejectionReason;
    }
}
