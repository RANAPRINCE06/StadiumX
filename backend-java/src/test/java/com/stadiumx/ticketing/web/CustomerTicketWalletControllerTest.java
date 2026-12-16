package com.stadiumx.ticketing.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.ticketing.api.CustomerTicketWalletService;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;

class CustomerTicketWalletControllerTest {

    @Test
    @DisplayName("Controller rejects missing Principal with 401 and binds authenticated Principal name cleanly")
    void controllerEnforcesPrincipalAndNeverSerializesSecrets() throws Exception {
        AtomicReference<String> capturedUid = new AtomicReference<>();
        UUID sampleId = UUID.randomUUID();
        CustomerTicketDto sampleDto = new CustomerTicketDto(
                sampleId,
                "TKT-CTRL-01",
                "BK-CTRL-01",
                "evt-1",
                "Champions Final",
                Instant.now(),
                null,
                "NMS-AHM",
                "Narendra Modi Stadium",
                null,
                null,
                "South Stand",
                "C-12",
                "CAT1",
                "GATE-3",
                CustomerTicketStatus.VALID,
                "UNVERIFIED",
                Instant.now().plusSeconds(3600),
                Instant.now(),
                Instant.now()
        );

        CustomerTicketWalletService service = new CustomerTicketWalletService() {
            @Override
            public CustomerTicketPageDto getWalletTicketsForUser(
                    String firebaseUid,
                    CustomerTicketStatus statusFilter,
                    UUID stadiumId,
                    int page,
                    int size
            ) {
                capturedUid.set(firebaseUid);
                return new CustomerTicketPageDto(List.of(sampleDto), page, size, 1, 1);
            }

            @Override
            public CustomerTicketDto getWalletTicketByIdForUser(String firebaseUid, UUID ticketId) {
                capturedUid.set(firebaseUid);
                return sampleDto;
            }
        };

        CustomerTicketWalletController controller = new CustomerTicketWalletController(service);

        assertEquals(401, controller.getMyTickets(null, null, null, 0, 20).getStatusCode().value());
        assertEquals(401, controller.getMyTicketById(null, sampleId).getStatusCode().value());

        Principal principal = () -> "auth-firebase-uid-123";
        ResponseEntity<ApiResponse<CustomerTicketPageDto>> pageResp =
                controller.getMyTickets(principal, CustomerTicketStatus.VALID, null, 0, 20);
        assertEquals(200, pageResp.getStatusCode().value());
        assertEquals("auth-firebase-uid-123", capturedUid.get());
        assertNotNull(pageResp.getBody());
        assertTrue(pageResp.getBody().success());

        ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule());
        String json = mapper.writeValueAsString(pageResp.getBody());
        assertTrue(json.contains("TKT-CTRL-01"));
        assertFalse(json.contains("qrTokenHash"));
        assertFalse(json.contains("ownerFirebaseUid"));
        assertFalse(json.contains("qrCodeSignature"));
    }
}
