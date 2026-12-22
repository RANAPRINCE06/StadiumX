package com.stadiumx.matches.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "matches",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_matches_code", columnNames = {"match_code"})
        }
)
public class MatchEntity extends BaseEntity {

    @Column(name = "match_code", nullable = false, length = 64)
    private String matchCode;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "competition", length = 128)
    private String competition;

    @Column(name = "home_team", nullable = false, length = 96)
    private String homeTeam;

    @Column(name = "away_team", nullable = false, length = 96)
    private String awayTeam;

    @Column(name = "match_status", nullable = false, length = 32)
    private String matchStatus = "UPCOMING";

    @Column(name = "scheduled_start_at", nullable = false)
    private Instant scheduledStartAt;

    @Column(name = "gates_open_at")
    private Instant gatesOpenAt;

    @Column(name = "scheduled_end_at")
    private Instant scheduledEndAt;

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "stadium_code", nullable = false, length = 32)
    private String stadiumCode;

    @Column(name = "venue_name", nullable = false, length = 255)
    private String venueName;

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "VERIFIED";

    @Column(name = "live_data_available", nullable = false)
    private boolean liveDataAvailable = false;

    @Column(name = "score_summary", length = 255)
    private String scoreSummary;

    @Column(name = "matchday_notes", columnDefinition = "TEXT")
    private String matchdayNotes;

    @Column(name = "created_by", length = 128)
    private String createdBy;

    public MatchEntity() {
    }

    public String getMatchCode() {
        return matchCode;
    }

    public void setMatchCode(String matchCode) {
        this.matchCode = matchCode;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getCompetition() {
        return competition;
    }

    public void setCompetition(String competition) {
        this.competition = competition;
    }

    public String getHomeTeam() {
        return homeTeam;
    }

    public void setHomeTeam(String homeTeam) {
        this.homeTeam = homeTeam;
    }

    public String getAwayTeam() {
        return awayTeam;
    }

    public void setAwayTeam(String awayTeam) {
        this.awayTeam = awayTeam;
    }

    public String getMatchStatus() {
        return matchStatus;
    }

    public void setMatchStatus(String matchStatus) {
        this.matchStatus = matchStatus;
    }

    public Instant getScheduledStartAt() {
        return scheduledStartAt;
    }

    public void setScheduledStartAt(Instant scheduledStartAt) {
        this.scheduledStartAt = scheduledStartAt;
    }

    public Instant getGatesOpenAt() {
        return gatesOpenAt;
    }

    public void setGatesOpenAt(Instant gatesOpenAt) {
        this.gatesOpenAt = gatesOpenAt;
    }

    public Instant getScheduledEndAt() {
        return scheduledEndAt;
    }

    public void setScheduledEndAt(Instant scheduledEndAt) {
        this.scheduledEndAt = scheduledEndAt;
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public String getStadiumCode() {
        return stadiumCode;
    }

    public void setStadiumCode(String stadiumCode) {
        this.stadiumCode = stadiumCode;
    }

    public String getVenueName() {
        return venueName;
    }

    public void setVenueName(String venueName) {
        this.venueName = venueName;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus;
    }

    public boolean isLiveDataAvailable() {
        return liveDataAvailable;
    }

    public void setLiveDataAvailable(boolean liveDataAvailable) {
        this.liveDataAvailable = liveDataAvailable;
    }

    public String getScoreSummary() {
        return scoreSummary;
    }

    public void setScoreSummary(String scoreSummary) {
        this.scoreSummary = scoreSummary;
    }

    public String getMatchdayNotes() {
        return matchdayNotes;
    }

    public void setMatchdayNotes(String matchdayNotes) {
        this.matchdayNotes = matchdayNotes;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(String createdBy) {
        this.createdBy = createdBy;
    }
}
