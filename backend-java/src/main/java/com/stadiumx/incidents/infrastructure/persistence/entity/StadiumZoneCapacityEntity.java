package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "stadium_zone_capacity")
public class StadiumZoneCapacityEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "zone_code", nullable = false, length = 64)
    private String zoneCode;

    @Column(name = "zone_name", nullable = false, length = 160)
    private String zoneName;

    @Column(name = "zone_type", nullable = false, length = 32)
    private String zoneType = "SECTION";

    @Column(name = "seating_section_id")
    private UUID seatingSectionId;

    @Column(name = "gate_id")
    private UUID gateId;

    @Column(name = "max_capacity", nullable = false)
    private int maxCapacity = 1000;

    @Column(name = "warning_threshold_pct", nullable = false)
    private int warningThresholdPct = 75;

    @Column(name = "critical_threshold_pct", nullable = false)
    private int criticalThresholdPct = 90;

    @Column(name = "is_restricted", nullable = false)
    private boolean restricted = false;

    @Column(name = "restriction_reason", length = 512)
    private String restrictionReason;

    @Column(name = "local_x")
    private Double localX;

    @Column(name = "local_y")
    private Double localY;

    @Column(name = "local_z")
    private Double localZ;

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "ESTIMATED";

    @Column(name = "updated_by_uid", length = 128)
    private String updatedByUid;

    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }
    public String getZoneName() { return zoneName; }
    public void setZoneName(String zoneName) { this.zoneName = zoneName; }
    public String getZoneType() { return zoneType; }
    public void setZoneType(String zoneType) { this.zoneType = zoneType; }
    public UUID getSeatingSectionId() { return seatingSectionId; }
    public void setSeatingSectionId(UUID seatingSectionId) { this.seatingSectionId = seatingSectionId; }
    public UUID getGateId() { return gateId; }
    public void setGateId(UUID gateId) { this.gateId = gateId; }
    public int getMaxCapacity() { return maxCapacity; }
    public void setMaxCapacity(int maxCapacity) { this.maxCapacity = maxCapacity; }
    public int getWarningThresholdPct() { return warningThresholdPct; }
    public void setWarningThresholdPct(int warningThresholdPct) { this.warningThresholdPct = warningThresholdPct; }
    public int getCriticalThresholdPct() { return criticalThresholdPct; }
    public void setCriticalThresholdPct(int criticalThresholdPct) { this.criticalThresholdPct = criticalThresholdPct; }
    public boolean isRestricted() { return restricted; }
    public void setRestricted(boolean restricted) { this.restricted = restricted; }
    public String getRestrictionReason() { return restrictionReason; }
    public void setRestrictionReason(String restrictionReason) { this.restrictionReason = restrictionReason; }
    public Double getLocalX() { return localX; }
    public void setLocalX(Double localX) { this.localX = localX; }
    public Double getLocalY() { return localY; }
    public void setLocalY(Double localY) { this.localY = localY; }
    public Double getLocalZ() { return localZ; }
    public void setLocalZ(Double localZ) { this.localZ = localZ; }
    public String getProvenanceStatus() { return provenanceStatus; }
    public void setProvenanceStatus(String provenanceStatus) { this.provenanceStatus = provenanceStatus; }
    public String getUpdatedByUid() { return updatedByUid; }
    public void setUpdatedByUid(String updatedByUid) { this.updatedByUid = updatedByUid; }
}
