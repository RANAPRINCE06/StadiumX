package com.stadiumx.ticketing.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "payment_reconciliations",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_payment_reconciliation_idempotency", columnNames = {"idempotency_key"}),
                @UniqueConstraint(name = "uq_payment_reconciliation_owner_checkout", columnNames = {"owner_user_id", "checkout_reference"}),
                @UniqueConstraint(name = "uq_payment_reconciliation_intent", columnNames = {"provider_payment_intent_id"})
        }
)
public class PaymentReconciliationEntity extends BaseEntity {

    @Column(name = "owner_user_id", nullable = false)
    private UUID ownerUserId;

    @Column(name = "owner_firebase_uid", nullable = false, length = 128)
    private String ownerFirebaseUid;

    @Column(name = "checkout_reference", nullable = false, length = 96)
    private String checkoutReference;

    @Column(name = "idempotency_key", nullable = false, length = 128)
    private String idempotencyKey;

    @Column(name = "provider", nullable = false, length = 32)
    private String provider = "STRIPE";

    @Column(name = "provider_payment_intent_id", length = 128)
    private String providerPaymentIntentId;

    @Column(name = "payment_status", nullable = false, length = 32)
    private String paymentStatus = "PENDING";

    @Column(name = "issuance_status", nullable = false, length = 32)
    private String issuanceStatus = "NOT_STARTED";

    @Column(name = "currency", nullable = false, length = 8)
    private String currency = "USD";

    @Column(name = "amount_cents", nullable = false)
    private long amountCents;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "subtotal_cents", nullable = false)
    private long subtotalCents = 0L;

    @Column(name = "tax_cents", nullable = false)
    private long taxCents = 0L;

    @Column(name = "fee_cents", nullable = false)
    private long feeCents = 0L;

    @Column(name = "tax_rate_bps", nullable = false)
    private int taxRateBps = 1800;

    @Column(name = "refunded_at")
    private Instant refundedAt;

    @Column(name = "stadium_id")
    private UUID stadiumId;

    @Column(name = "stadium_code", length = 32)
    private String stadiumCode;

    @Column(name = "venue_name", length = 255)
    private String venueName;

    @Column(name = "event_id", nullable = false, length = 128)
    private String eventId;

    @Column(name = "event_title", nullable = false, length = 255)
    private String eventTitle;

    @Column(name = "event_starts_at")
    private Instant eventStartsAt;

    @Column(name = "requested_seat_ids_json", nullable = false, columnDefinition = "TEXT")
    private String requestedSeatIdsJson;

    @Column(name = "last_webhook_event_id", length = 128)
    private String lastWebhookEventId;

    @Column(name = "failure_code", length = 64)
    private String failureCode;

    @Column(name = "failure_message", columnDefinition = "TEXT")
    private String failureMessage;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    @Column(name = "issued_at")
    private Instant issuedAt;

    public PaymentReconciliationEntity() {
    }

    public UUID getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(UUID ownerUserId) { this.ownerUserId = ownerUserId; }

    public String getOwnerFirebaseUid() { return ownerFirebaseUid; }
    public void setOwnerFirebaseUid(String ownerFirebaseUid) { this.ownerFirebaseUid = ownerFirebaseUid; }

    public String getCheckoutReference() { return checkoutReference; }
    public void setCheckoutReference(String checkoutReference) { this.checkoutReference = checkoutReference; }

    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public String getProviderPaymentIntentId() { return providerPaymentIntentId; }
    public void setProviderPaymentIntentId(String providerPaymentIntentId) { this.providerPaymentIntentId = providerPaymentIntentId; }

    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }

    public String getIssuanceStatus() { return issuanceStatus; }
    public void setIssuanceStatus(String issuanceStatus) { this.issuanceStatus = issuanceStatus; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public long getAmountCents() { return amountCents; }
    public void setAmountCents(long amountCents) { this.amountCents = amountCents; }

    public UUID getMatchId() { return matchId; }
    public void setMatchId(UUID matchId) { this.matchId = matchId; }

    public long getSubtotalCents() { return subtotalCents; }
    public void setSubtotalCents(long subtotalCents) { this.subtotalCents = subtotalCents; }

    public long getTaxCents() { return taxCents; }
    public void setTaxCents(long taxCents) { this.taxCents = taxCents; }

    public long getFeeCents() { return feeCents; }
    public void setFeeCents(long feeCents) { this.feeCents = feeCents; }

    public int getTaxRateBps() { return taxRateBps; }
    public void setTaxRateBps(int taxRateBps) { this.taxRateBps = taxRateBps; }

    public Instant getRefundedAt() { return refundedAt; }
    public void setRefundedAt(Instant refundedAt) { this.refundedAt = refundedAt; }

    public UUID getStadiumId() { return stadiumId; }
    public void setStadiumId(UUID stadiumId) { this.stadiumId = stadiumId; }

    public String getStadiumCode() { return stadiumCode; }
    public void setStadiumCode(String stadiumCode) { this.stadiumCode = stadiumCode; }

    public String getVenueName() { return venueName; }
    public void setVenueName(String venueName) { this.venueName = venueName; }

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }

    public String getEventTitle() { return eventTitle; }
    public void setEventTitle(String eventTitle) { this.eventTitle = eventTitle; }

    public Instant getEventStartsAt() { return eventStartsAt; }
    public void setEventStartsAt(Instant eventStartsAt) { this.eventStartsAt = eventStartsAt; }

    public String getRequestedSeatIdsJson() { return requestedSeatIdsJson; }
    public void setRequestedSeatIdsJson(String requestedSeatIdsJson) { this.requestedSeatIdsJson = requestedSeatIdsJson; }

    public String getLastWebhookEventId() { return lastWebhookEventId; }
    public void setLastWebhookEventId(String lastWebhookEventId) { this.lastWebhookEventId = lastWebhookEventId; }

    public String getFailureCode() { return failureCode; }
    public void setFailureCode(String failureCode) { this.failureCode = failureCode; }

    public String getFailureMessage() { return failureMessage; }
    public void setFailureMessage(String failureMessage) { this.failureMessage = failureMessage; }

    public Instant getConfirmedAt() { return confirmedAt; }
    public void setConfirmedAt(Instant confirmedAt) { this.confirmedAt = confirmedAt; }

    public Instant getIssuedAt() { return issuedAt; }
    public void setIssuedAt(Instant issuedAt) { this.issuedAt = issuedAt; }
}
