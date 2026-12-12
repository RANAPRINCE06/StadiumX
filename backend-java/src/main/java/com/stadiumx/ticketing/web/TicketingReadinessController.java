package com.stadiumx.ticketing.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import com.stadiumx.ticketing.api.TicketingReadinessService;
import com.stadiumx.ticketing.api.dto.OfficialSeatInventoryDto;
import com.stadiumx.ticketing.api.dto.StadiumBookingReadinessDto;
import com.stadiumx.ticketing.api.dto.TicketingProviderStatusDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/ticketing")
@Tag(name = "Ticketing Readiness & Official Seat Inventory", description = "Verified official seat inventory and provider readiness boundaries")
public class TicketingReadinessController {

    private final TicketingReadinessService readinessService;
    private final OfficialSeatInventoryService officialSeatInventoryService;

    public TicketingReadinessController(
            TicketingReadinessService readinessService,
            OfficialSeatInventoryService officialSeatInventoryService
    ) {
        this.readinessService = readinessService;
        this.officialSeatInventoryService = officialSeatInventoryService;
    }

    @GetMapping("/stadiums/{stadiumId}/readiness")
    @Operation(summary = "Retrieve public booking and verified data readiness for a stadium")
    public ResponseEntity<ApiResponse<StadiumBookingReadinessDto>> getPublicBookingReadiness(
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) String eventId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                readinessService.getPublicBookingReadiness(stadiumId, eventId)
        ));
    }

    @GetMapping("/stadiums/{stadiumId}/readiness/operator")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Retrieve operator booking readiness including pending unpublished inventory counts")
    public ResponseEntity<ApiResponse<StadiumBookingReadinessDto>> getOperatorBookingReadiness(
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) String eventId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                readinessService.getOperatorBookingReadiness(stadiumId, eventId)
        ));
    }

    @GetMapping("/stadiums/{stadiumId}/seats")
    @Operation(summary = "List VERIFIED/PUBLISHED official seats for a stadium")
    public ResponseEntity<ApiResponse<List<OfficialSeatInventoryDto>>> getPublishedSeats(
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) String eventId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                officialSeatInventoryService.getPublishedSeatsForStadium(stadiumId, eventId)
        ));
    }

    @GetMapping("/stadiums/{stadiumId}/seats/all")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "List all official seats (including non-public provenance) for staff inspection")
    public ResponseEntity<ApiResponse<List<OfficialSeatInventoryDto>>> getAllSeatsForOperator(
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) String eventId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                officialSeatInventoryService.getAllSeatsForOperator(stadiumId, eventId)
        ));
    }

    @GetMapping("/providers/status")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "List configured ticketing provider adapter connection statuses")
    public ResponseEntity<ApiResponse<List<TicketingProviderStatusDto>>> getProviderStatuses() {
        return ResponseEntity.ok(ApiResponse.success(readinessService.getProviderStatuses()));
    }

    @PostMapping("/providers/{providerCode}/health-check")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Run an on-demand health and availability check against a ticketing provider adapter")
    public ResponseEntity<ApiResponse<TicketingProviderStatusDto>> checkProviderHealth(
            @PathVariable String providerCode,
            @RequestParam(required = false) UUID stadiumId,
            @RequestParam(required = false) String eventId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                readinessService.evaluateAndCheckProvider(providerCode, stadiumId, eventId)
        ));
    }
}
