package com.stadiumx.groups.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "matchday_groups")
public class MatchdayGroupEntity extends BaseEntity {

    @Column(name = "owner_user_id", nullable = false)
    private UUID ownerUserId;

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "meeting_point_label", length = 160)
    private String meetingPointLabel;

    @Column(name = "meeting_point_zone", length = 64)
    private String meetingPointZone;

    @Column(name = "meeting_point_local_x")
    private Double meetingPointLocalX;

    @Column(name = "meeting_point_local_y")
    private Double meetingPointLocalY;

    @Column(name = "meeting_point_local_z")
    private Double meetingPointLocalZ;

    @Column(name = "meeting_point_provenance", nullable = false, length = 32)
    private String meetingPointProvenance = "UNAVAILABLE_DATA";

    @Column(name = "meeting_time")
    private Instant meetingTime;

    @Column(name = "status", nullable = false, length = 24)
    private String status = "ACTIVE";

    public UUID getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(UUID ownerUserId) { this.ownerUserId = ownerUserId; }
    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public UUID getMatchId() { return matchId; }
    public void setMatchId(UUID matchId) { this.matchId = matchId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getMeetingPointLabel() { return meetingPointLabel; }
    public void setMeetingPointLabel(String meetingPointLabel) { this.meetingPointLabel = meetingPointLabel; }
    public String getMeetingPointZone() { return meetingPointZone; }
    public void setMeetingPointZone(String meetingPointZone) { this.meetingPointZone = meetingPointZone; }
    public Double getMeetingPointLocalX() { return meetingPointLocalX; }
    public void setMeetingPointLocalX(Double meetingPointLocalX) { this.meetingPointLocalX = meetingPointLocalX; }
    public Double getMeetingPointLocalY() { return meetingPointLocalY; }
    public void setMeetingPointLocalY(Double meetingPointLocalY) { this.meetingPointLocalY = meetingPointLocalY; }
    public Double getMeetingPointLocalZ() { return meetingPointLocalZ; }
    public void setMeetingPointLocalZ(Double meetingPointLocalZ) { this.meetingPointLocalZ = meetingPointLocalZ; }
    public String getMeetingPointProvenance() { return meetingPointProvenance; }
    public void setMeetingPointProvenance(String meetingPointProvenance) { this.meetingPointProvenance = meetingPointProvenance; }
    public Instant getMeetingTime() { return meetingTime; }
    public void setMeetingTime(Instant meetingTime) { this.meetingTime = meetingTime; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
