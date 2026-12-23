package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "emergency_events")
public class EmergencyEventEntity extends BaseEntity {

    @Column(name = "emergency_code", nullable = false, length = 48, unique = true)
    private String emergencyCode;

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "incident_id")
    private UUID incidentId;

    @Column(name = "emergency_type", nullable = false, length = 48)
    private String emergencyType;

    @Column(name = "status", nullable = false, length = 24)
    private String status = "ACTIVE";

    @Column(name = "is_simulation", nullable = false)
    private boolean simulation = true;

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Column(name = "affected_zones_json", nullable = false, columnDefinition = "TEXT")
    private String affectedZonesJson = "[]";

    @Column(name = "restricted_zones_json", nullable = false, columnDefinition = "TEXT")
    private String restrictedZonesJson = "[]";

    @Column(name = "exit_gate_codes_json", nullable = false, columnDefinition = "TEXT")
    private String exitGateCodesJson = "[]";

    @Column(name = "route_provenance_note", columnDefinition = "TEXT")
    private String routeProvenanceNote;

    @Column(name = "activated_by_uid", nullable = false, length = 128)
    private String activatedByUid;

    @Column(name = "resolved_by_uid", length = 128)
    private String resolvedByUid;

    @Column(name = "activated_at", nullable = false)
    private Instant activatedAt = Instant.now();

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    public String getEmergencyCode() { return emergencyCode; }
    public void setEmergencyCode(String emergencyCode) { this.emergencyCode = emergencyCode; }
    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public UUID getMatchId() { return matchId; }
    public void setMatchId(UUID matchId) { this.matchId = matchId; }
    public UUID getIncidentId() { return incidentId; }
    public void setIncidentId(UUID incidentId) { this.incidentId = incidentId; }
    public String getEmergencyType() { return emergencyType; }
    public void setEmergencyType(String emergencyType) { this.emergencyType = emergencyType; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public boolean isSimulation() { return simulation; }
    public void setSimulation(boolean simulation) { this.simulation = simulation; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getAffectedZonesJson() { return affectedZonesJson; }
    public void setAffectedZonesJson(String affectedZonesJson) { this.affectedZonesJson = affectedZonesJson; }
    public String getRestrictedZonesJson() { return restrictedZonesJson; }
    public void setRestrictedZonesJson(String restrictedZonesJson) { this.restrictedZonesJson = restrictedZonesJson; }
    public String getExitGateCodesJson() { return exitGateCodesJson; }
    public void setExitGateCodesJson(String exitGateCodesJson) { this.exitGateCodesJson = exitGateCodesJson; }
    public String getRouteProvenanceNote() { return routeProvenanceNote; }
    public void setRouteProvenanceNote(String routeProvenanceNote) { this.routeProvenanceNote = routeProvenanceNote; }
    public String getActivatedByUid() { return activatedByUid; }
    public void setActivatedByUid(String activatedByUid) { this.activatedByUid = activatedByUid; }
    public String getResolvedByUid() { return resolvedByUid; }
    public void setResolvedByUid(String resolvedByUid) { this.resolvedByUid = resolvedByUid; }
    public Instant getActivatedAt() { return activatedAt; }
    public void setActivatedAt(Instant activatedAt) { this.activatedAt = activatedAt; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(Instant resolvedAt) { this.resolvedAt = resolvedAt; }
}
