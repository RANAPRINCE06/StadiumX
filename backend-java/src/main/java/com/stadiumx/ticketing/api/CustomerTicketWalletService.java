package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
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
}
