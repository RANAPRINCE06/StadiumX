package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.GateValidationOutcome;
import com.stadiumx.ticketing.api.dto.LinkTicketCommand;
import java.time.Instant;
import java.util.UUID;

public interface TicketCredentialValidationProvider {

    ValidationOutcome validateTicketCredential(
            LinkTicketCommand command,
            UUID stadiumId,
            String matchCode
    );

    default GateCredentialCheckResult verifyPresentedCredential(
            PresentedCredentialSnapshot ticket,
            String presentedSignature,
            String presentedRawCredential,
            UUID scannerStadiumId,
            UUID scannerMatchId,
            String scannerMatchCode,
            Instant now
    ) {
        throw new UnsupportedOperationException("verifyPresentedCredential not implemented");
    }

    record ValidationOutcome(
            boolean accepted,
            String validationStatus,
            String providerCode,
            String message,
            UUID matchedOfficialSeatId,
            UUID matchedSectionId,
            String standName,
            String sectionCode,
            String blockCode,
            String rowCode,
            String seatNumber,
            String tierLabel,
            String recommendedGateCode,
            UUID recommendedGateId,
            String spatialProvenanceStatus
    ) {
    }

    record PresentedCredentialSnapshot(
            UUID ticketId,
            String ticketCode,
            UUID ownerUserId,
            UUID paymentReconciliationId,
            String paymentStatus,
            String issuanceStatus,
            UUID matchId,
            String eventId,
            UUID stadiumId,
            UUID officialSeatId,
            String credentialSalt,
            String credentialFingerprint,
            String ticketStatus,
            String validationStatus,
            Instant expiresAt
    ) {
    }

    record GateCredentialCheckResult(
            boolean accepted,
            GateValidationOutcome outcome,
            String verificationSource,
            String message
    ) {
    }
}
