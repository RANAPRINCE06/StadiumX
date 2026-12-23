package com.stadiumx.ticketing.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.ticketing.api.CustomerTicketWalletService;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketQrCredentialDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import com.stadiumx.ticketing.api.dto.LinkTicketCommand;
import com.stadiumx.ticketing.api.dto.TicketMatchdayResolutionDto;
import com.stadiumx.ticketing.api.dto.TicketValidationAuditDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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

    @PostMapping("/tickets/link")
    @Operation(summary = "Validate and link a ticket credential to an authenticated user's wallet for a match")
    public ResponseEntity<ApiResponse<CustomerTicketDto>> linkMatchTicket(
            Principal principal,
            @Valid @RequestBody LinkTicketCommand command
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        CustomerTicketDto linked = walletService.linkMatchTicket(principal.getName(), command);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(linked));
    }

    @GetMapping("/tickets/{ticketId}/matchday-context")
    @Operation(summary = "Resolve verified seat, section, gate, match announcements, and navigation eligibility for an owned ticket")
    public ResponseEntity<ApiResponse<TicketMatchdayResolutionDto>> getTicketMatchdayContext(
            Principal principal,
            Authentication authentication,
            @PathVariable UUID ticketId
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        boolean isPrivilegedStaff = hasStaffOrAdminRole(authentication);
        return ResponseEntity.ok(ApiResponse.success(
                walletService.getTicketMatchdayResolution(principal.getName(), ticketId, isPrivilegedStaff)
        ));
    }

    @GetMapping("/tickets/{ticketId}/validation-history")
    @Operation(summary = "Inspect validation audit history for an owned wallet ticket")
    public ResponseEntity<ApiResponse<List<TicketValidationAuditDto>>> getTicketValidationHistory(
            Principal principal,
            @PathVariable UUID ticketId
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                walletService.getTicketValidationHistory(principal.getName(), ticketId)
        ));
    }

    @GetMapping("/tickets/{ticketId}/qr-credential")
    @Operation(summary = "Retrieve derived server-signed QR presentation payload for an owned valid ticket")
    public ResponseEntity<ApiResponse<CustomerTicketQrCredentialDto>> getTicketQrCredential(
            Principal principal,
            @PathVariable UUID ticketId
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                walletService.getTicketQrCredential(principal.getName(), ticketId)
        ));
    }

    private static boolean hasStaffOrAdminRole(Authentication auth) {
        if (auth == null || auth.getAuthorities() == null) {
            return false;
        }
        for (GrantedAuthority authority : auth.getAuthorities()) {
            String role = authority != null ? authority.getAuthority() : null;
            if ("ROLE_STAFF".equals(role) || "ROLE_COMMAND_ADMIN".equals(role)) {
                return true;
            }
        }
        return false;
    }
}
