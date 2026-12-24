package com.stadiumx.fan.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "matchday_plans")
public class MatchdayPlanEntity extends BaseEntity {

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "ticket_id")
    private UUID ticketId;

    @Column(name = "plan_title", nullable = false, length = 160)
    private String planTitle;

    @Column(name = "suggested_arrival_at")
    private Instant suggestedArrivalAt;

    @Column(name = "accessible_route_preferred", nullable = false)
    private boolean accessibleRoutePreferred = false;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "ESTIMATED_DATA";

    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public UUID getMatchId() { return matchId; }
    public void setMatchId(UUID matchId) { this.matchId = matchId; }
    public UUID getTicketId() { return ticketId; }
    public void setTicketId(UUID ticketId) { this.ticketId = ticketId; }
    public String getPlanTitle() { return planTitle; }
    public void setPlanTitle(String planTitle) { this.planTitle = planTitle; }
    public Instant getSuggestedArrivalAt() { return suggestedArrivalAt; }
    public void setSuggestedArrivalAt(Instant suggestedArrivalAt) { this.suggestedArrivalAt = suggestedArrivalAt; }
    public boolean isAccessibleRoutePreferred() { return accessibleRoutePreferred; }
    public void setAccessibleRoutePreferred(boolean accessibleRoutePreferred) { this.accessibleRoutePreferred = accessibleRoutePreferred; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getProvenanceStatus() { return provenanceStatus; }
    public void setProvenanceStatus(String provenanceStatus) { this.provenanceStatus = provenanceStatus; }
}
