package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "operational_event_history")
public class OperationalEventHistoryEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "event_seq")
    private Long eventSeq;

    @Column(name = "event_type", nullable = false, length = 64)
    private String eventType;

    @Column(name = "entity_type", nullable = false, length = 48)
    private String entityType;

    @Column(name = "entity_id", length = 64)
    private String entityId;

    @Column(name = "actor_uid", length = 128)
    private String actorUid;

    @Column(name = "actor_role", length = 40)
    private String actorRole;

    @Column(name = "data_origin", nullable = false, length = 24)
    private String dataOrigin = "LIVE_DATA";

    @Column(name = "summary", nullable = false, length = 512)
    private String summary;

    @Column(name = "details_json", columnDefinition = "TEXT")
    private String detailsJson;

    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public Long getEventSeq() { return eventSeq; }
    public void setEventSeq(Long eventSeq) { this.eventSeq = eventSeq; }
    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }
    public String getEntityType() { return entityType; }
    public void setEntityType(String entityType) { this.entityType = entityType; }
    public String getEntityId() { return entityId; }
    public void setEntityId(String entityId) { this.entityId = entityId; }
    public String getActorUid() { return actorUid; }
    public void setActorUid(String actorUid) { this.actorUid = actorUid; }
    public String getActorRole() { return actorRole; }
    public void setActorRole(String actorRole) { this.actorRole = actorRole; }
    public String getDataOrigin() { return dataOrigin; }
    public void setDataOrigin(String dataOrigin) { this.dataOrigin = dataOrigin; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getDetailsJson() { return detailsJson; }
    public void setDetailsJson(String detailsJson) { this.detailsJson = detailsJson; }
}
