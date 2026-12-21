package com.stadiumx.stadiums.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.stadiums.api.SpatialMappingService;
import com.stadiumx.stadiums.api.dto.SpatialGateMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialMappingDecisionCommand;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportResultDto;
import com.stadiumx.stadiums.api.dto.SpatialSeatMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialSectionMappingDto;
import com.stadiumx.stadiums.api.dto.StadiumSpatialMappingBundleDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Spatial Seat & Gate Mappings", description = "Verified public and RBAC operator spatial mapping endpoints")
public class SpatialMappingController {

    private final SpatialMappingService spatialMappingService;

    public SpatialMappingController(SpatialMappingService spatialMappingService) {
        this.spatialMappingService = spatialMappingService;
    }

    @GetMapping("/stadiums/{stadiumId}/spatial-mappings")
    @Operation(summary = "Get verified and published spatial section, gate, and official seat mappings for a stadium")
    public ResponseEntity<ApiResponse<StadiumSpatialMappingBundleDto>> getPublicSpatialMappings(
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) String sectionCode
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                spatialMappingService.getPublicSpatialMappings(stadiumId, sectionCode)
        ));
    }

    @GetMapping("/stadiums/{stadiumId}/spatial-mappings/seats")
    @Operation(summary = "Get verified and published official seats within a section")
    public ResponseEntity<ApiResponse<List<SpatialSeatMappingDto>>> getPublicSectionSeats(
            @PathVariable UUID stadiumId,
            @RequestParam String sectionCode
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                spatialMappingService.getPublicVerifiedSeatsForSection(stadiumId, sectionCode)
        ));
    }

    @GetMapping("/staff/stadiums/{stadiumId}/spatial-mappings")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Operator view of all section, gate, and seat mappings across every provenance status")
    public ResponseEntity<ApiResponse<StadiumSpatialMappingBundleDto>> getOperatorSpatialMappings(
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) String sectionCode
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                spatialMappingService.getOperatorSpatialMappings(stadiumId, sectionCode)
        ));
    }

    @PostMapping("/staff/stadiums/{stadiumId}/spatial-mappings/import/preview")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Dry-run validation of structured section, gate, and seat mapping payloads")
    public ResponseEntity<ApiResponse<SpatialMappingImportResultDto>> previewImport(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody SpatialMappingImportCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                spatialMappingService.previewImport(stadiumId, command, resolveActor(principal))
        ));
    }

    @PostMapping("/staff/stadiums/{stadiumId}/spatial-mappings/import")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Validate and commit structured section, gate, and seat mapping payloads into non-public provenance")
    public ResponseEntity<ApiResponse<SpatialMappingImportResultDto>> commitImport(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody SpatialMappingImportCommand command,
            Principal principal
    ) {
        SpatialMappingImportResultDto result = spatialMappingService.commitImport(
                stadiumId, command, resolveActor(principal)
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(result));
    }

    @PostMapping("/admin/stadiums/{stadiumId}/spatial-mappings/sections/{sectionId}/decision")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Verify, publish, reject, or withdraw a seating section mapping")
    public ResponseEntity<ApiResponse<SpatialSectionMappingDto>> governSection(
            @PathVariable UUID stadiumId,
            @PathVariable UUID sectionId,
            @RequestBody SpatialMappingDecisionCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                spatialMappingService.governSection(stadiumId, sectionId, command, resolveActor(principal))
        ));
    }

    @PostMapping("/admin/stadiums/{stadiumId}/spatial-mappings/gates/{gateId}/decision")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Verify, publish, reject, withdraw, or update section associations for a gate mapping")
    public ResponseEntity<ApiResponse<SpatialGateMappingDto>> governGate(
            @PathVariable UUID stadiumId,
            @PathVariable UUID gateId,
            @RequestBody SpatialMappingDecisionCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                spatialMappingService.governGate(stadiumId, gateId, command, resolveActor(principal))
        ));
    }

    @PostMapping("/admin/stadiums/{stadiumId}/spatial-mappings/seats/{seatId}/decision")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Verify, publish, reject, or withdraw an official seat mapping")
    public ResponseEntity<ApiResponse<SpatialSeatMappingDto>> governSeat(
            @PathVariable UUID stadiumId,
            @PathVariable UUID seatId,
            @RequestBody SpatialMappingDecisionCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                spatialMappingService.governSeat(stadiumId, seatId, command, resolveActor(principal))
        ));
    }

    private static String resolveActor(Principal principal) {
        return principal != null && principal.getName() != null && !principal.getName().isBlank()
                ? principal.getName()
                : "unknown-operator";
    }
}
