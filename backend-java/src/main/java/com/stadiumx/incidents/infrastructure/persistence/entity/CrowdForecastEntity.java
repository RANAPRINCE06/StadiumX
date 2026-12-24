package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "crowd_forecasts")
public class CrowdForecastEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "zone_code", nullable = false, length = 64)
    private String zoneCode;

    @Column(name = "horizon_minutes", nullable = false)
    private int horizonMinutes;

    @Column(name = "predicted_occupancy", nullable = false)
    private int predictedOccupancy;

    @Column(name = "predicted_density_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal predictedDensityPct;

    @Column(name = "predicted_level", nullable = false, length = 24)
    private String predictedLevel;

    @Column(name = "estimated_queue_pressure", nullable = false)
    private int estimatedQueuePressure;

    @Column(name = "confidence_score", nullable = false, precision = 4, scale = 3)
    private BigDecimal confidenceScore;

    @Column(name = "confidence_level", nullable = false, length = 24)
    private String confidenceLevel;

    @Column(name = "model_type", nullable = false, length = 48)
    private String modelType = "BASELINE_EMA_TREND_V1";

    @Column(name = "source_data_origin", nullable = false, length = 24)
    private String sourceDataOrigin;

    @Column(name = "data_origin", nullable = false, length = 24)
    private String dataOrigin = "PREDICTED_DATA";

    @Column(name = "sample_count", nullable = false)
    private int sampleCount;

    @Column(name = "explanation", nullable = false, columnDefinition = "TEXT")
    private String explanation;

    @Column(name = "source_latest_measured_at")
    private Instant sourceLatestMeasuredAt;

    @Column(name = "generated_at", nullable = false)
    private Instant generatedAt = Instant.now();

    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public UUID getMatchId() { return matchId; }
    public void setMatchId(UUID matchId) { this.matchId = matchId; }
    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }
    public int getHorizonMinutes() { return horizonMinutes; }
    public void setHorizonMinutes(int horizonMinutes) { this.horizonMinutes = horizonMinutes; }
    public int getPredictedOccupancy() { return predictedOccupancy; }
    public void setPredictedOccupancy(int predictedOccupancy) { this.predictedOccupancy = predictedOccupancy; }
    public BigDecimal getPredictedDensityPct() { return predictedDensityPct; }
    public void setPredictedDensityPct(BigDecimal predictedDensityPct) { this.predictedDensityPct = predictedDensityPct; }
    public String getPredictedLevel() { return predictedLevel; }
    public void setPredictedLevel(String predictedLevel) { this.predictedLevel = predictedLevel; }
    public int getEstimatedQueuePressure() { return estimatedQueuePressure; }
    public void setEstimatedQueuePressure(int estimatedQueuePressure) { this.estimatedQueuePressure = estimatedQueuePressure; }
    public BigDecimal getConfidenceScore() { return confidenceScore; }
    public void setConfidenceScore(BigDecimal confidenceScore) { this.confidenceScore = confidenceScore; }
    public String getConfidenceLevel() { return confidenceLevel; }
    public void setConfidenceLevel(String confidenceLevel) { this.confidenceLevel = confidenceLevel; }
    public String getModelType() { return modelType; }
    public void setModelType(String modelType) { this.modelType = modelType; }
    public String getSourceDataOrigin() { return sourceDataOrigin; }
    public void setSourceDataOrigin(String sourceDataOrigin) { this.sourceDataOrigin = sourceDataOrigin; }
    public String getDataOrigin() { return dataOrigin; }
    public void setDataOrigin(String dataOrigin) { this.dataOrigin = dataOrigin; }
    public int getSampleCount() { return sampleCount; }
    public void setSampleCount(int sampleCount) { this.sampleCount = sampleCount; }
    public String getExplanation() { return explanation; }
    public void setExplanation(String explanation) { this.explanation = explanation; }
    public Instant getSourceLatestMeasuredAt() { return sourceLatestMeasuredAt; }
    public void setSourceLatestMeasuredAt(Instant sourceLatestMeasuredAt) { this.sourceLatestMeasuredAt = sourceLatestMeasuredAt; }
    public Instant getGeneratedAt() { return generatedAt; }
    public void setGeneratedAt(Instant generatedAt) { this.generatedAt = generatedAt; }
}
