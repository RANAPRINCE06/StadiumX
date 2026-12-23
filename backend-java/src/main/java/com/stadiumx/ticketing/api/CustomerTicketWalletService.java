package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketQrCredentialDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import com.stadiumx.ticketing.api.dto.GateValidationRequest;
import com.stadiumx.ticketing.api.dto.GateValidationResultDto;
import com.stadiumx.ticketing.api.dto.LinkTicketCommand;
import com.stadiumx.ticketing.api.dto.TicketMatchdayResolutionDto;
import com.stadiumx.ticketing.api.dto.TicketValidationAuditDto;
import java.util.List;
import java.util.UUID;

public interface CustomerTicketWalletService {

    CustomerTicketPageDto getWalletTicketsForUser(
            String firebaseUid,
            CustomerTicketStatus statusFilter,
            UUID stadiumId,
            int page,
            int size
    );

    CustomerTicketDto getWalletTicketByIdForUser(String firebaseUid, UUID ticketId);

    default CustomerTicketDto linkMatchTicket(String firebaseUid, LinkTicketCommand command) {
        throw new UnsupportedOperationException("linkMatchTicket not implemented");
    }

    default CustomerTicketQrCredentialDto getTicketQrCredential(String firebaseUid, UUID ticketId) {
        throw new UnsupportedOperationException("getTicketQrCredential not implemented");
    }

    default TicketMatchdayResolutionDto getTicketMatchdayResolution(
            String firebaseUid,
            UUID ticketId,
            boolean isPrivilegedStaff
    ) {
        throw new UnsupportedOperationException("getTicketMatchdayResolution not implemented");
    }

    default List<TicketValidationAuditDto> getTicketValidationHistory(String firebaseUid, UUID ticketId) {
        return List.of();
    }

    default GateValidationResultDto validateTicketForGateEntry(
            String staffFirebaseUid,
            GateValidationRequest request
    ) {
        throw new UnsupportedOperationException("validateTicketForGateEntry not implemented");
    }

    default List<TicketValidationAuditDto> getRecentGateValidationHistory(String staffFirebaseUid) {
        return List.of();
    }
}
