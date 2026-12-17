package com.stadiumx.ticketing.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;

@Entity
@Table(
        name = "payment_webhook_events",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_payment_webhook_event_id", columnNames = {"provider_event_id"})
        }
)
public class PaymentWebhookEventEntity extends BaseEntity {

    @Column(name = "provider", nullable = false, length = 32)
    private String provider = "STRIPE";

    @Column(name = "provider_event_id", nullable = false, length = 128)
    private String providerEventId;

    @Column(name = "event_type", nullable = false, length = 96)
    private String eventType;

    @Column(name = "provider_payment_intent_id", length = 128)
    private String providerPaymentIntentId;

    @Column(name = "processing_outcome", nullable = false, length = 48)
    private String processingOutcome;

    @Column(name = "payload_sha256", nullable = false, length = 64)
    private String payloadSha256;

    @Column(name = "received_at", nullable = false)
    private Instant receivedAt = Instant.now();

    public PaymentWebhookEventEntity() {
    }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public String getProviderEventId() { return providerEventId; }
    public void setProviderEventId(String providerEventId) { this.providerEventId = providerEventId; }

    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }

    public String getProviderPaymentIntentId() { return providerPaymentIntentId; }
    public void setProviderPaymentIntentId(String providerPaymentIntentId) { this.providerPaymentIntentId = providerPaymentIntentId; }

    public String getProcessingOutcome() { return processingOutcome; }
    public void setProcessingOutcome(String processingOutcome) { this.processingOutcome = processingOutcome; }

    public String getPayloadSha256() { return payloadSha256; }
    public void setPayloadSha256(String payloadSha256) { this.payloadSha256 = payloadSha256; }

    public Instant getReceivedAt() { return receivedAt; }
    public void setReceivedAt(Instant receivedAt) { this.receivedAt = receivedAt; }
}
