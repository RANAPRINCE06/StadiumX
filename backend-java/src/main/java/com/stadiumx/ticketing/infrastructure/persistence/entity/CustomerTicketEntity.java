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
        name = "customer_tickets",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_customer_ticket_code", columnNames = {"ticket_code"})
        }
)
public class CustomerTicketEntity extends BaseEntity {

    @Column(name = "owner_user_id", nullable = false)
    private UUID ownerUserId;

    @Column(name = "owner_firebase_uid", nullable = false, length = 128)
    private String ownerFirebaseUid;

    @Column(name = "ticket_code", nullable = false, length = 64)
    private String ticketCode;

    @Column(name = "booking_reference", length = 64)
    private String bookingReference;

    @Column(name = "event_id", length = 128)
    private String eventId;

    @Column(name = "event_title", nullable = false, length = 255)
    private String eventTitle;

    @Column(name = "event_starts_at")
    private Instant eventStartsAt;

    @Column(name = "stadium_id")
    private UUID stadiumId;

    @Column(name = "stadium_code", length = 32)
    private String stadiumCode;

    @Column(name = "venue_name", length = 255)
    private String venueName;

    @Column(name = "seating_section_id")
    private UUID seatingSectionId;

    @Column(name = "official_seat_id")
    private UUID officialSeatId;

    @Column(name = "section_label", length = 128)
    private String sectionLabel;

    @Column(name = "seat_label", length = 64)
    private String seatLabel;

    @Column(name = "tier_label", length = 64)
    private String tierLabel;

    @Column(name = "gate_code", length = 64)
    private String gateCode;

    @Column(name = "ticket_status", nullable = false, length = 32)
    private String ticketStatus = "VALID";

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "UNVERIFIED";

    @Column(name = "qr_token_hash", length = 128)
    private String qrTokenHash;

    @Column(name = "expires_at")
    private Instant expiresAt;

    public CustomerTicketEntity() {
    }

    public UUID getOwnerUserId() {
        return ownerUserId;
    }

    public void setOwnerUserId(UUID ownerUserId) {
        this.ownerUserId = ownerUserId;
    }

    public String getOwnerFirebaseUid() {
        return ownerFirebaseUid;
    }

    public void setOwnerFirebaseUid(String ownerFirebaseUid) {
        this.ownerFirebaseUid = ownerFirebaseUid;
    }

    public String getTicketCode() {
        return ticketCode;
    }

    public void setTicketCode(String ticketCode) {
        this.ticketCode = ticketCode;
    }

    public String getBookingReference() {
        return bookingReference;
    }

    public void setBookingReference(String bookingReference) {
        this.bookingReference = bookingReference;
    }

    public String getEventId() {
        return eventId;
    }

    public void setEventId(String eventId) {
        this.eventId = eventId;
    }

    public String getEventTitle() {
        return eventTitle;
    }

    public void setEventTitle(String eventTitle) {
        this.eventTitle = eventTitle;
    }

    public Instant getEventStartsAt() {
        return eventStartsAt;
    }

    public void setEventStartsAt(Instant eventStartsAt) {
        this.eventStartsAt = eventStartsAt;
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public String getStadiumCode() {
        return stadiumCode;
    }

    public void setStadiumCode(String stadiumCode) {
        this.stadiumCode = stadiumCode;
    }

    public String getVenueName() {
        return venueName;
    }

    public void setVenueName(String venueName) {
        this.venueName = venueName;
    }

    public UUID getSeatingSectionId() {
        return seatingSectionId;
    }

    public void setSeatingSectionId(UUID seatingSectionId) {
        this.seatingSectionId = seatingSectionId;
    }

    public UUID getOfficialSeatId() {
        return officialSeatId;
    }

    public void setOfficialSeatId(UUID officialSeatId) {
        this.officialSeatId = officialSeatId;
    }

    public String getSectionLabel() {
        return sectionLabel;
    }

    public void setSectionLabel(String sectionLabel) {
        this.sectionLabel = sectionLabel;
    }

    public String getSeatLabel() {
        return seatLabel;
    }

    public void setSeatLabel(String seatLabel) {
        this.seatLabel = seatLabel;
    }

    public String getTierLabel() {
        return tierLabel;
    }

    public void setTierLabel(String tierLabel) {
        this.tierLabel = tierLabel;
    }

    public String getGateCode() {
        return gateCode;
    }

    public void setGateCode(String gateCode) {
        this.gateCode = gateCode;
    }

    public String getTicketStatus() {
        return ticketStatus;
    }

    public void setTicketStatus(String ticketStatus) {
        this.ticketStatus = ticketStatus;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus;
    }

    public String getQrTokenHash() {
        return qrTokenHash;
    }

    public void setQrTokenHash(String qrTokenHash) {
        this.qrTokenHash = qrTokenHash;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(Instant expiresAt) {
        this.expiresAt = expiresAt;
    }

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "credential_fingerprint", length = 128)
    private String credentialFingerprint;

    @Column(name = "masked_credential", length = 64)
    private String maskedCredential;

    @Column(name = "validation_status", nullable = false, length = 32)
    private String validationStatus = "PENDING_VALIDATION";

    @Column(name = "stand_name", length = 128)
    private String standName;

    @Column(name = "section_code", length = 32)
    private String sectionCode;

    @Column(name = "block_code", length = 32)
    private String blockCode;

    @Column(name = "row_code", length = 16)
    private String rowCode;

    @Column(name = "seat_number", length = 32)
    private String seatNumber;

    @Column(name = "recommended_gate_code", length = 64)
    private String recommendedGateCode;

    @Column(name = "recommended_gate_id")
    private UUID recommendedGateId;

    @Column(name = "spatial_provenance_status", length = 32)
    private String spatialProvenanceStatus;

    @Column(name = "payment_reconciliation_id")
    private UUID paymentReconciliationId;

    @Column(name = "credential_salt", length = 64)
    private String credentialSalt;

    @Column(name = "validated_at")
    private Instant validatedAt;

    @Column(name = "validated_gate_code", length = 64)
    private String validatedGateCode;

    @Column(name = "validated_by_uid", length = 128)
    private String validatedByUid;

    public UUID getMatchId() {
        return matchId;
    }

    public void setMatchId(UUID matchId) {
        this.matchId = matchId;
    }

    public String getCredentialFingerprint() {
        return credentialFingerprint;
    }

    public void setCredentialFingerprint(String credentialFingerprint) {
        this.credentialFingerprint = credentialFingerprint;
    }

    public String getMaskedCredential() {
        return maskedCredential;
    }

    public void setMaskedCredential(String maskedCredential) {
        this.maskedCredential = maskedCredential;
    }

    public String getValidationStatus() {
        return validationStatus;
    }

    public void setValidationStatus(String validationStatus) {
        this.validationStatus = validationStatus;
    }

    public String getStandName() {
        return standName;
    }

    public void setStandName(String standName) {
        this.standName = standName;
    }

    public String getSectionCode() {
        return sectionCode;
    }

    public void setSectionCode(String sectionCode) {
        this.sectionCode = sectionCode;
    }

    public String getBlockCode() {
        return blockCode;
    }

    public void setBlockCode(String blockCode) {
        this.blockCode = blockCode;
    }

    public String getRowCode() {
        return rowCode;
    }

    public void setRowCode(String rowCode) {
        this.rowCode = rowCode;
    }

    public String getSeatNumber() {
        return seatNumber;
    }

    public void setSeatNumber(String seatNumber) {
        this.seatNumber = seatNumber;
    }

    public String getRecommendedGateCode() {
        return recommendedGateCode;
    }

    public void setRecommendedGateCode(String recommendedGateCode) {
        this.recommendedGateCode = recommendedGateCode;
    }

    public UUID getRecommendedGateId() {
        return recommendedGateId;
    }

    public void setRecommendedGateId(UUID recommendedGateId) {
        this.recommendedGateId = recommendedGateId;
    }

    public String getSpatialProvenanceStatus() {
        return spatialProvenanceStatus;
    }

    public void setSpatialProvenanceStatus(String spatialProvenanceStatus) {
        this.spatialProvenanceStatus = spatialProvenanceStatus;
    }

    public UUID getPaymentReconciliationId() {
        return paymentReconciliationId;
    }

    public void setPaymentReconciliationId(UUID paymentReconciliationId) {
        this.paymentReconciliationId = paymentReconciliationId;
    }

    public String getCredentialSalt() {
        return credentialSalt;
    }

    public void setCredentialSalt(String credentialSalt) {
        this.credentialSalt = credentialSalt;
    }

    public Instant getValidatedAt() {
        return validatedAt;
    }

    public void setValidatedAt(Instant validatedAt) {
        this.validatedAt = validatedAt;
    }

    public String getValidatedGateCode() {
        return validatedGateCode;
    }

    public void setValidatedGateCode(String validatedGateCode) {
        this.validatedGateCode = validatedGateCode;
    }

    public String getValidatedByUid() {
        return validatedByUid;
    }

    public void setValidatedByUid(String validatedByUid) {
        this.validatedByUid = validatedByUid;
    }
}
