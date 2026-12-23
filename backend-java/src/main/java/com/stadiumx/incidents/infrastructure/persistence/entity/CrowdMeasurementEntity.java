package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "crowd_measurements")
public class CrowdMeasurementEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "zone_code", nullable = false, length = 64)
    private String zoneCode;

    @Column(name = "occupancy_count", nullable = false)
    private int occupancyCount;

    @Column(name = "max_capacity", nullable = false)
    private int maxCapacity;

    @Column(name = "density_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal densityPct;

    @Column(name = "density_level", nullable = false, length = 24)
    private String densityLevel;

    @Column(name = "queue_length", nullable = false)
    private int queueLength;

    @Column(name = "entry_rate_per_min", nullable = false)
    private int entryRatePerMin;

    @Column(name = "exit_rate_per_min", nullable = false)
    private int exitRatePerMin;

    @Column(name = "data_origin", nullable = false, length = 24)
    private String dataOrigin = "SIMULATED_DATA";

    @Column(name = "source_system", nullable = false, length = 64)
    private String sourceSystem = "OPERATIONS_SIMULATOR";

    @Column(name = "measured_at", nullable = false)
    private Instant measuredAt = Instant.now();

    @Column(name = "recorded_by_uid", length = 128)
    private String recordedByUid;

    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public UUID getMatchId() { return matchId; }
    public void setMatchId(UUID matchId) { this.matchId = matchId; }
    public String getZoneCode() { return zoneCode; }
    public void setZoneCode(String zoneCode) { this.zoneCode = zoneCode; }
    public int getOccupancyCount() { return occupancyCount; }
    public void setOccupancyCount(int occupancyCount) { this.occupancyCount = occupancyCount; }
    public int getMaxCapacity() { return maxCapacity; }
    public void setMaxCapacity(int maxCapacity) { this.maxCapacity = maxCapacity; }
    public BigDecimal getDensityPct() { return densityPct; }
    public void setDensityPct(BigDecimal densityPct) { this.densityPct = densityPct; }
    public String getDensityLevel() { return densityLevel; }
    public void setDensityLevel(String densityLevel) { this.densityLevel = densityLevel; }
    public int getQueueLength() { return queueLength; }
    public void setQueueLength(int queueLength) { this.queueLength = queueLength; }
    public int getEntryRatePerMin() { return entryRatePerMin; }
    public void setEntryRatePerMin(int entryRatePerMin) { this.entryRatePerMin = entryRatePerMin; }
    public int getExitRatePerMin() { return exitRatePerMin; }
    public void setExitRatePerMin(int exitRatePerMin) { this.exitRatePerMin = exitRatePerMin; }
    public String getDataOrigin() { return dataOrigin; }
    public void setDataOrigin(String dataOrigin) { this.dataOrigin = dataOrigin; }
    public String getSourceSystem() { return sourceSystem; }
    public void setSourceSystem(String sourceSystem) { this.sourceSystem = sourceSystem; }
    public Instant getMeasuredAt() { return measuredAt; }
    public void setMeasuredAt(Instant measuredAt) { this.measuredAt = measuredAt; }
    public String getRecordedByUid() { return recordedByUid; }
    public void setRecordedByUid(String recordedByUid) { this.recordedByUid = recordedByUid; }
}
