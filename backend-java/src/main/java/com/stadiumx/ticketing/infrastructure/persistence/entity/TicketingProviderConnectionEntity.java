package com.stadiumx.ticketing.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;

@Entity
@Table(
        name = "ticketing_provider_connections",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_ticketing_provider_code", columnNames = {"provider_code"})
        }
)
public class TicketingProviderConnectionEntity extends BaseEntity {

    @Column(name = "provider_code", nullable = false, length = 64)
    private String providerCode;

    @Column(name = "display_name", nullable = false, length = 128)
    private String displayName;

    @Column(name = "adapter_type", nullable = false, length = 64)
    private String adapterType;

    @Column(name = "connection_status", nullable = false, length = 32)
    private String connectionStatus = "UNCONFIGURED";

    @Column(name = "is_enabled", nullable = false)
    private boolean enabled = false;

    @Column(name = "endpoint_base_url", length = 512)
    private String endpointBaseUrl;

    @Column(name = "freshness_ttl_seconds", nullable = false)
    private int freshnessTtlSeconds = 300;

    @Column(name = "last_health_check_at")
    private Instant lastHealthCheckAt;

    @Column(name = "last_error_code", length = 64)
    private String lastErrorCode;

    @Column(name = "last_error_message", columnDefinition = "TEXT")
    private String lastErrorMessage;

    public TicketingProviderConnectionEntity() {
    }

    public String getProviderCode() {
        return providerCode;
    }

    public void setProviderCode(String providerCode) {
        this.providerCode = providerCode;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public String getAdapterType() {
        return adapterType;
    }

    public void setAdapterType(String adapterType) {
        this.adapterType = adapterType;
    }

    public String getConnectionStatus() {
        return connectionStatus;
    }

    public void setConnectionStatus(String connectionStatus) {
        this.connectionStatus = connectionStatus;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getEndpointBaseUrl() {
        return endpointBaseUrl;
    }

    public void setEndpointBaseUrl(String endpointBaseUrl) {
        this.endpointBaseUrl = endpointBaseUrl;
    }

    public int getFreshnessTtlSeconds() {
        return freshnessTtlSeconds;
    }

    public void setFreshnessTtlSeconds(int freshnessTtlSeconds) {
        this.freshnessTtlSeconds = freshnessTtlSeconds;
    }

    public Instant getLastHealthCheckAt() {
        return lastHealthCheckAt;
    }

    public void setLastHealthCheckAt(Instant lastHealthCheckAt) {
        this.lastHealthCheckAt = lastHealthCheckAt;
    }

    public String getLastErrorCode() {
        return lastErrorCode;
    }

    public void setLastErrorCode(String lastErrorCode) {
        this.lastErrorCode = lastErrorCode;
    }

    public String getLastErrorMessage() {
        return lastErrorMessage;
    }

    public void setLastErrorMessage(String lastErrorMessage) {
        this.lastErrorMessage = lastErrorMessage;
    }
}
