package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "operational_tasks")
public class OperationalTaskEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "incident_id")
    private UUID incidentId;

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "zone_code", length = 64)
    private String zoneCode;

    @Column(name = "gate_code", length = 64)
    private String gateCode;

    @Column(name = "assignee_uid", length = 128)
    private String assigneeUid;

    @Column(name = "assignee_role", length = 40)
    private String assigneeRole;

    @Column(name = "shift_status", nullable = false, length = 24)
    private String shiftStatus = "ON_DUTY";

    @Column(name = "task_status", nullable = false, length = 24)
    private String taskStatus = "OPEN";

    @Column(name = "priority", nullable = false, length = 24)
    private String priority = "MEDIUM";

    @Column(name = "created_by_uid", nullable = false, length = 128)
    private String createdByUid;

    @Column(name = "acknowledged_at")
    private Instant acknowledgedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public UUID getMatchId() { return matchId; }
    public void setMatchId(UUID matchId) { this.matchId = matchId; }
    public UUID getIncidentId() { return incidentId; }
    public void setIncidentId(UUID incidentId) { this.incidentId = incidentId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }
    public String getGateCode() { return gateCode; }
    public void setGateCode(String gateCode) { this.gateCode = gateCode; }
    public String getAssigneeUid() { return assigneeUid; }
    public void setAssigneeUid(String assigneeUid) { this.assigneeUid = assigneeUid; }
    public String getAssigneeRole() { return assigneeRole; }
    public void setAssigneeRole(String assigneeRole) { this.assigneeRole = assigneeRole; }
    public String getShiftStatus() { return shiftStatus; }
    public void setShiftStatus(String shiftStatus) { this.shiftStatus = shiftStatus; }
    public String getTaskStatus() { return taskStatus; }
    public void setTaskStatus(String taskStatus) { this.taskStatus = taskStatus; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public String getCreatedByUid() { return createdByUid; }
    public void setCreatedByUid(String createdByUid) { this.createdByUid = createdByUid; }
    public Instant getAcknowledgedAt() { return acknowledgedAt; }
    public void setAcknowledgedAt(Instant acknowledgedAt) { this.acknowledgedAt = acknowledgedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
}
