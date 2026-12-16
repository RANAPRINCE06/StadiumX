package com.stadiumx.ticketing.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.ticketing.api.CustomerTicketWalletService;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.security.Principal;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/ticketing/wallet")
@Tag(name = "Customer Ticket Wallet", description = "Authenticated persistent customer ticket wallet")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class CustomerTicketWalletController {

    private final CustomerTicketWalletService walletService;

    public CustomerTicketWalletController(CustomerTicketWalletService walletService) {
        this.walletService = walletService;
    }

    @GetMapping("/tickets")
    @Operation(summary = "List persisted tickets belonging strictly to the authenticated user")
    public ResponseEntity<ApiResponse<CustomerTicketPageDto>> getMyTickets(
            Principal principal,
            @RequestParam(required = false) CustomerTicketStatus status,
            @RequestParam(required = false) UUID stadiumId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                walletService.getWalletTicketsForUser(principal.getName(), status, stadiumId, page, size)
        ));
    }

    @GetMapping("/tickets/{ticketId}")
    @Operation(summary = "Retrieve a single persisted wallet ticket owned by the authenticated user")
    public ResponseEntity<ApiResponse<CustomerTicketDto>> getMyTicketById(
            Principal principal,
            @PathVariable UUID ticketId
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                walletService.getWalletTicketByIdForUser(principal.getName(), ticketId)
        ));
    }
}
