package com.stadiumx.ticketing.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.ticketing.api.CustomerTicketWalletService;
import com.stadiumx.ticketing.api.dto.GateValidationRequest;
import com.stadiumx.ticketing.api.dto.GateValidationResultDto;
import com.stadiumx.ticketing.api.dto.TicketValidationAuditDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/ticketing/gate")
@Tag(name = "Staff Gate Entry Validation", description = "RBAC-protected cryptographic ticket verification at stadium turnstiles")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class GateValidationController {

    private final CustomerTicketWalletService walletService;

    public GateValidationController(CustomerTicketWalletService walletService) {
        this.walletService = walletService;
    }

    @PostMapping("/validate")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @Operation(summary = "Validate a presented QR payload or ticket credential with transactional double-entry lock")
    public ResponseEntity<ApiResponse<GateValidationResultDto>> validateGateTicket(
            Principal principal,
            @Valid @RequestBody GateValidationRequest request
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                walletService.validateTicketForGateEntry(principal.getName(), request)
        ));
    }

    @GetMapping("/validation-history")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @Operation(summary = "Retrieve recent persisted gate turnstile validation audits for operators")
    public ResponseEntity<ApiResponse<List<TicketValidationAuditDto>>> getRecentGateHistory(
            Principal principal
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                walletService.getRecentGateValidationHistory(principal.getName())
        ));
    }
}
