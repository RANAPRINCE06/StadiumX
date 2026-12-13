package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "stadium_onboarding_reviews")
public class StadiumOnboardingReviewEntity extends BaseEntity {

    @Column(name = "package_id", nullable = false)
    private UUID packageId;

    @Column(name = "action_type", nullable = false, length = 32)
    private String actionType;

    @Column(name = "decision", length = 32)
    private String decision;

    @Column(name = "previous_status", nullable = false, length = 32)
    private String previousStatus;

    @Column(name = "new_status", nullable = false, length = 32)
    private String newStatus;

    @Column(name = "actor", nullable = false, length = 128)
    private String actor;

    @Column(name = "actor_role", length = 32)
    private String actorRole;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "quality_error_count", nullable = false)
    private int qualityErrorCount = 0;

    @Column(name = "quality_warning_count", nullable = false)
    private int qualityWarningCount = 0;

    public StadiumOnboardingReviewEntity() {
    }

    public UUID getPackageId() {
        return packageId;
    }

    public void setPackageId(UUID packageId) {
        this.packageId = packageId;
    }

    public String getActionType() {
        return actionType;
    }

    public void setActionType(String actionType) {
        this.actionType = actionType;
    }

    public String getDecision() {
        return decision;
    }

    public void setDecision(String decision) {
        this.decision = decision;
    }

    public String getPreviousStatus() {
        return previousStatus;
    }

    public void setPreviousStatus(String previousStatus) {
        this.previousStatus = previousStatus;
    }

    public String getNewStatus() {
        return newStatus;
    }

    public void setNewStatus(String newStatus) {
        this.newStatus = newStatus;
    }

    public String getActor() {
        return actor;
    }

    public void setActor(String actor) {
        this.actor = actor;
    }

    public String getActorRole() {
        return actorRole;
    }

    public void setActorRole(String actorRole) {
        this.actorRole = actorRole;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public int getQualityErrorCount() {
        return qualityErrorCount;
    }

    public void setQualityErrorCount(int qualityErrorCount) {
        this.qualityErrorCount = qualityErrorCount;
    }

    public int getQualityWarningCount() {
        return qualityWarningCount;
    }

    public void setQualityWarningCount(int qualityWarningCount) {
        this.qualityWarningCount = qualityWarningCount;
    }
}
