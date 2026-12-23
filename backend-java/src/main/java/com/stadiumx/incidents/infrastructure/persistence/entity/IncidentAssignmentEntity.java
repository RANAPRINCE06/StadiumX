package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "incident_assignments")
public class IncidentAssignmentEntity extends BaseEntity {

    @Column(name = "incident_id", nullable = false)
    private UUID incidentId;

    @Column(name = "assignee_user_id")
    private UUID assigneeUserId;

    @Column(name = "assignee_uid", nullable = false, length = 128)
    private String assigneeUid;

    @Column(name = "assignee_display_name", length = 160)
    private String assigneeDisplayName;

    @Column(name = "assignee_role", nullable = false, length = 40)
    private String assigneeRole;

    @Column(name = "assignment_status", nullable = false, length = 24)
    private String assignmentStatus = "ASSIGNED";

    @Column(name = "assigned_by_uid", nullable = false, length = 128)
    private String assignedByUid;

    @Column(name = "notes", length = 512)
    private String notes;

    @Column(name = "acknowledged_at")
    private Instant acknowledgedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    public UUID getIncidentId() { return incidentId; }
    public void setIncidentId(UUID incidentId) { this.incidentId = incidentId; }
    public UUID getAssigneeUserId() { return assigneeUserId; }
    public void setAssigneeUserId(UUID assigneeUserId) { this.assigneeUserId = assigneeUserId; }
    public String getAssigneeUid() { return assigneeUid; }
    public void setAssigneeUid(String assigneeUid) { this.assigneeUid = assigneeUid; }
    public String getAssigneeDisplayName() { return assigneeDisplayName; }
    public void setAssigneeDisplayName(String assigneeDisplayName) { this.assigneeDisplayName = assigneeDisplayName; }
    public String getAssigneeRole() { return assigneeRole; }
    public void setAssigneeRole(String assigneeRole) { this.assigneeRole = assigneeRole; }
    public String getAssignmentStatus() { return assignmentStatus; }
    public void setAssignmentStatus(String assignmentStatus) { this.assignmentStatus = assignmentStatus; }
    public String getAssignedByUid() { return assignedByUid; }
    public void setAssignedByUid(String assignedByUid) { this.assignedByUid = assignedByUid; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getAcknowledgedAt() { return acknowledgedAt; }
    public void setAcknowledgedAt(Instant acknowledgedAt) { this.acknowledgedAt = acknowledgedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
}
