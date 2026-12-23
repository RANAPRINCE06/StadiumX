package com.stadiumx.ticketing.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "ticket_validation_audits")
public class TicketValidationAuditEntity extends BaseEntity {

    @Column(name = "customer_ticket_id")
    private UUID customerTicketId;

    @Column(name = "actor_user_id", nullable = false)
    private UUID actorUserId;

    @Column(name = "actor_firebase_uid", nullable = false, length = 128)
    private String actorFirebaseUid;

    @Column(name = "action_type", nullable = false, length = 48)
    private String actionType;

    @Column(name = "validation_status", nullable = false, length = 32)
    private String validationStatus;

    @Column(name = "provider_code", length = 64)
    private String providerCode;

    @Column(name = "detail_message", length = 512)
    private String detailMessage;

    @Column(name = "gate_code", length = 64)
    private String gateCode;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "validation_outcome", length = 48)
    private String validationOutcome;

    @Column(name = "ticket_code", length = 64)
    private String ticketCode;

    public TicketValidationAuditEntity() {
    }

    public UUID getCustomerTicketId() {
        return customerTicketId;
    }

    public void setCustomerTicketId(UUID customerTicketId) {
        this.customerTicketId = customerTicketId;
    }

    public UUID getActorUserId() {
        return actorUserId;
    }

    public void setActorUserId(UUID actorUserId) {
        this.actorUserId = actorUserId;
    }

    public String getActorFirebaseUid() {
        return actorFirebaseUid;
    }

    public void setActorFirebaseUid(String actorFirebaseUid) {
        this.actorFirebaseUid = actorFirebaseUid;
    }

    public String getActionType() {
        return actionType;
    }

    public void setActionType(String actionType) {
        this.actionType = actionType;
    }

    public String getValidationStatus() {
        return validationStatus;
    }

    public void setValidationStatus(String validationStatus) {
        this.validationStatus = validationStatus;
    }

    public String getProviderCode() {
        return providerCode;
    }

    public void setProviderCode(String providerCode) {
        this.providerCode = providerCode;
    }

    public String getDetailMessage() {
        return detailMessage;
    }

    public void setDetailMessage(String detailMessage) {
        this.detailMessage = detailMessage;
    }

    public String getGateCode() {
        return gateCode;
    }

    public void setGateCode(String gateCode) {
        this.gateCode = gateCode;
    }

    public UUID getMatchId() {
        return matchId;
    }

    public void setMatchId(UUID matchId) {
        this.matchId = matchId;
    }

    public String getValidationOutcome() {
        return validationOutcome;
    }

    public void setValidationOutcome(String validationOutcome) {
        this.validationOutcome = validationOutcome;
    }

    public String getTicketCode() {
        return ticketCode;
    }

    public void setTicketCode(String ticketCode) {
        this.ticketCode = ticketCode;
    }
}
