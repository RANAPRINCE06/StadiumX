package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "operational_recommendations")
public class OperationalRecommendationEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "category", nullable = false, length = 48)
    private String category;

    @Column(name = "priority", nullable = false, length = 24)
    private String priority = "MEDIUM";

    @Column(name = "status", nullable = false, length = 24)
    private String status = "OPEN";

    @Column(name = "idempotency_key", nullable = false, length = 180, unique = true)
    private String idempotencyKey;

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Column(name = "reason", nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(name = "suggested_action", nullable = false, columnDefinition = "TEXT")
    private String suggestedAction;

    @Column(name = "supporting_metrics_json", nullable = false, columnDefinition = "TEXT")
    private String supportingMetricsJson = "{}";

    @Column(name = "zone_code", length = 64)
    private String zoneCode;

    @Column(name = "gate_code", length = 64)
    private String gateCode;

    @Column(name = "incident_id")
    private UUID incidentId;

    @Column(name = "data_origin", nullable = false, length = 24)
    private String dataOrigin = "PREDICTED_DATA";

    @Column(name = "source_data_origin", nullable = false, length = 24)
    private String sourceDataOrigin = "UNAVAILABLE_DATA";

    @Column(name = "confidence_score", nullable = false, precision = 4, scale = 3)
    private BigDecimal confidenceScore = BigDecimal.ZERO;

    @Column(name = "confidence_level", nullable = false, length = 24)
    private String confidenceLevel = "LOW";

    @Column(name = "decided_by_uid", length = 128)
    private String decidedByUid;

    @Column(name = "decided_at")
    private Instant decidedAt;

    @Column(name = "generated_at", nullable = false)
    private Instant generatedAt = Instant.now();

    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public UUID getMatchId() { return matchId; }
    public void setMatchId(UUID matchId) { this.matchId = matchId; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getSuggestedAction() { return suggestedAction; }
    public void setSuggestedAction(String suggestedAction) { this.suggestedAction = suggestedAction; }
    public String getSupportingMetricsJson() { return supportingMetricsJson; }
    public void setSupportingMetricsJson(String supportingMetricsJson) { this.supportingMetricsJson = supportingMetricsJson; }
    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }
    public String getGateCode() { return gateCode; }
    public void setGateCode(String gateCode) { this.gateCode = gateCode; }
    public UUID getIncidentId() { return incidentId; }
    public void setIncidentId(UUID incidentId) { this.incidentId = incidentId; }
    public String getDataOrigin() { return dataOrigin; }
    public void setDataOrigin(String dataOrigin) { this.dataOrigin = dataOrigin; }
    public String getSourceDataOrigin() { return sourceDataOrigin; }
    public void setSourceDataOrigin(String sourceDataOrigin) { this.sourceDataOrigin = sourceDataOrigin; }
    public BigDecimal getConfidenceScore() { return confidenceScore; }
    public void setConfidenceScore(BigDecimal confidenceScore) { this.confidenceScore = confidenceScore; }
    public String getConfidenceLevel() { return confidenceLevel; }
    public void setConfidenceLevel(String confidenceLevel) { this.confidenceLevel = confidenceLevel; }
    public String getDecidedByUid() { return decidedByUid; }
    public void setDecidedByUid(String decidedByUid) { this.decidedByUid = decidedByUid; }
    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant decidedAt) { this.decidedAt = decidedAt; }
    public Instant getGeneratedAt() { return generatedAt; }
    public void setGeneratedAt(Instant generatedAt) { this.generatedAt = generatedAt; }
}
