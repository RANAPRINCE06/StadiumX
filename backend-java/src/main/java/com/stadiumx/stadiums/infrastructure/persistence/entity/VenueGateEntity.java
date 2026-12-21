package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import org.locationtech.jts.geom.Point;

@Entity
@Table(name = "venue_gates")
public class VenueGateEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "level_id")
    private UUID levelId;

    @Column(name = "gate_code", nullable = false, length = 32)
    private String gateCode;

    @Column(name = "name", nullable = false, length = 128)
    private String name;

    @Column(name = "gate_type", nullable = false, length = 32)
    private String gateType = "PEDESTRIAN_OUTER";

    @Column(name = "geographic_location", columnDefinition = "geometry(Point, 4326)")
    private Point geographicLocation;

    @Column(name = "local_location", columnDefinition = "geometry(Point, 0)")
    private Point localLocation;

    @Column(name = "turnstile_count", nullable = false)
    private int turnstileCount = 1;

    @Column(name = "is_accessible", nullable = false)
    private boolean isAccessible = true;

    @Column(name = "status", nullable = false, length = 32)
    private String status = "OPERATIONAL";

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "DRAFT";

    public VenueGateEntity() {
    }

    public VenueGateEntity(UUID stadiumId, UUID levelId, String gateCode, String name, String gateType,
                           Point geographicLocation, Point localLocation, int turnstileCount,
                           boolean isAccessible, String status, String provenanceStatus) {
        this.stadiumId = stadiumId;
        this.levelId = levelId;
        this.gateCode = gateCode;
        this.name = name;
        this.gateType = gateType != null ? gateType : "PEDESTRIAN_OUTER";
        this.geographicLocation = geographicLocation;
        this.localLocation = localLocation;
        this.turnstileCount = turnstileCount;
        this.isAccessible = isAccessible;
        this.status = status != null ? status : "OPERATIONAL";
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

    public String getGateCode() {
        return gateCode;
    }

    public void setGateCode(String gateCode) {
        this.gateCode = gateCode;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getGateType() {
        return gateType;
    }

    public void setGateType(String gateType) {
        this.gateType = gateType;
    }

    public Point getGeographicLocation() {
        return geographicLocation;
    }

    public void setGeographicLocation(Point geographicLocation) {
        this.geographicLocation = geographicLocation;
    }

    public Point getLocalLocation() {
        return localLocation;
    }

    public void setLocalLocation(Point localLocation) {
        this.localLocation = localLocation;
    }

    public int getTurnstileCount() {
        return turnstileCount;
    }

    public void setTurnstileCount(int turnstileCount) {
        this.turnstileCount = turnstileCount;
    }

    public boolean isAccessible() {
        return isAccessible;
    }

    public void setAccessible(boolean accessible) {
        isAccessible = accessible;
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

    @jakarta.persistence.Column(name = "local_elevation_z")
    private Double localElevationZ;

    @jakarta.persistence.Column(name = "associated_sections", length = 1000)
    private String associatedSections;

    @jakarta.persistence.Column(name = "entry_restrictions", length = 255)
    private String entryRestrictions;

    @jakarta.persistence.Column(name = "source_attribution", length = 255)
    private String sourceAttribution;

    @jakarta.persistence.Column(name = "verified_by", length = 128)
    private String verifiedBy;

    @jakarta.persistence.Column(name = "verified_at")
    private java.time.Instant verifiedAt;

    @jakarta.persistence.Column(name = "rejection_reason", length = 512)
    private String rejectionReason;

    public Double getLocalElevationZ() {
        return localElevationZ;
    }

    public void setLocalElevationZ(Double localElevationZ) {
        this.localElevationZ = localElevationZ;
    }

    public String getAssociatedSections() {
        return associatedSections;
    }

    public void setAssociatedSections(String associatedSections) {
        this.associatedSections = associatedSections;
    }

    public String getEntryRestrictions() {
        return entryRestrictions;
    }

    public void setEntryRestrictions(String entryRestrictions) {
        this.entryRestrictions = entryRestrictions;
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
