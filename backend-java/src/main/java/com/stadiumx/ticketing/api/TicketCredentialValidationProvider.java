package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.LinkTicketCommand;
import java.util.UUID;

public interface TicketCredentialValidationProvider {

    ValidationOutcome validateTicketCredential(
            LinkTicketCommand command,
            UUID stadiumId,
            String matchCode
    );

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
}
