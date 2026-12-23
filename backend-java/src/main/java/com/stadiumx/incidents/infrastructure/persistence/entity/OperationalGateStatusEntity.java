package com.stadiumx.incidents.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "operational_gate_status")
public class OperationalGateStatusEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "gate_id")
    private UUID gateId;

    @Column(name = "gate_code", nullable = false, length = 64)
    private String gateCode;

    @Column(name = "operational_status", nullable = false, length = 32)
    private String operationalStatus = "OPEN";

    @Column(name = "queue_count", nullable = false)
    private int queueCount;

    @Column(name = "throughput_per_min", nullable = false)
    private int throughputPerMin;

    @Column(name = "wait_time_minutes", nullable = false)
    private int waitTimeMinutes;

    @Column(name = "is_emergency_exit", nullable = false)
    private boolean emergencyExit = false;

    @Column(name = "reason", length = 512)
    private String reason;

    @Column(name = "data_origin", nullable = false, length = 24)
    private String dataOrigin = "UNAVAILABLE_DATA";

    @Column(name = "updated_by_uid", length = 128)
    private String updatedByUid;

    @Column(name = "status_updated_at", nullable = false)
    private Instant statusUpdatedAt = Instant.now();

    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }
    public UUID getGateId() { return gateId; }
    public void setGateId(UUID gateId) { this.gateId = gateId; }
    public String getGateCode() { return gateCode; }
    public void setGateCode(String gateCode) { this.gateCode = gateCode; }
    public String getOperationalStatus() { return operationalStatus; }
    public void setOperationalStatus(String operationalStatus) { this.operationalStatus = operationalStatus; }
    public int getQueueCount() { return queueCount; }
    public void setQueueCount(int queueCount) { this.queueCount = queueCount; }
    public int getThroughputPerMin() { return throughputPerMin; }
    public void setThroughputPerMin(int throughputPerMin) { this.throughputPerMin = throughputPerMin; }
    public int getWaitTimeMinutes() { return waitTimeMinutes; }
    public void setWaitTimeMinutes(int waitTimeMinutes) { this.waitTimeMinutes = waitTimeMinutes; }
    public boolean isEmergencyExit() { return emergencyExit; }
    public void setEmergencyExit(boolean emergencyExit) { this.emergencyExit = emergencyExit; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getDataOrigin() { return dataOrigin; }
    public void setDataOrigin(String dataOrigin) { this.dataOrigin = dataOrigin; }
    public String getUpdatedByUid() { return updatedByUid; }
    public void setUpdatedByUid(String updatedByUid) { this.updatedByUid = updatedByUid; }
    public Instant getStatusUpdatedAt() { return statusUpdatedAt; }
    public void setStatusUpdatedAt(Instant statusUpdatedAt) { this.statusUpdatedAt = statusUpdatedAt; }
}
