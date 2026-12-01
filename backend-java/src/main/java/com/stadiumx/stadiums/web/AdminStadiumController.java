package com.stadiumx.stadiums.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.CreateCoordinateReferenceCommand;
import com.stadiumx.stadiums.api.dto.CreateNavigationEdgeCommand;
import com.stadiumx.stadiums.api.dto.CreateNavigationNodeCommand;
import com.stadiumx.stadiums.api.dto.CreateSeatingSectionCommand;
import com.stadiumx.stadiums.api.dto.CreateStadiumFacilityCommand;
import com.stadiumx.stadiums.api.dto.CreateStadiumLevelCommand;
import com.stadiumx.stadiums.api.dto.CreateVenueGateCommand;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SeatingSectionDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/stadiums")
@Tag(name = "Admin Stadium Management", description = "Administrative endpoints for stadium spatial modeling and venue configuration")
@PreAuthorize("hasRole('COMMAND_ADMIN')")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class AdminStadiumController {

    private final StadiumPublicService stadiumPublicService;

    public AdminStadiumController(StadiumPublicService stadiumPublicService) {
        this.stadiumPublicService = stadiumPublicService;
    }

    @PostMapping("/{stadiumId}/levels")
    @Operation(summary = "Add vertical level to stadium")
    public ResponseEntity<ApiResponse<StadiumLevelDto>> createLevel(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateStadiumLevelCommand command
    ) {
        CreateStadiumLevelCommand cmdWithId = new CreateStadiumLevelCommand(
                stadiumId,
                command.levelIndex(),
                command.name(),
                command.elevationMeters(),
                command.levelType(),
                command.localOriginMetadata(),
                command.status()
        );
        StadiumLevelDto created = stadiumPublicService.createStadiumLevel(cmdWithId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @PostMapping("/{stadiumId}/coordinate-reference")
    @Operation(summary = "Set spatial coordinate reference parameters for stadium")
    public ResponseEntity<ApiResponse<SpatialCoordinateReferenceDto>> createCoordinateReference(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateCoordinateReferenceCommand command
    ) {
        CreateCoordinateReferenceCommand cmdWithId = new CreateCoordinateReferenceCommand(
                stadiumId,
                command.geographicSrid(),
                command.projectedSrid(),
                command.localOriginLongitude(),
                command.localOriginLatitude(),
                command.localOriginElevation(),
                command.trueNorthBearingDegrees(),
                command.unitOfMeasure(),
                command.transformationParameters(),
                command.coordinateVersion(),
                command.provenanceStatus()
        );
        SpatialCoordinateReferenceDto created = stadiumPublicService.createCoordinateReference(cmdWithId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @PostMapping("/{stadiumId}/gates")
    @Operation(summary = "Register venue entry gate / turnstile")
    public ResponseEntity<ApiResponse<VenueGateDto>> createGate(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateVenueGateCommand command
    ) {
        CreateVenueGateCommand cmdWithId = new CreateVenueGateCommand(
                stadiumId,
                command.levelId(),
                command.gateCode(),
                command.name(),
                command.gateType(),
                command.geographicLongitude(),
                command.geographicLatitude(),
                command.localX(),
                command.localY(),
                command.turnstileCount(),
                command.isAccessible(),
                command.status(),
                command.provenanceStatus()
        );
        VenueGateDto created = stadiumPublicService.createVenueGate(cmdWithId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @PostMapping("/{stadiumId}/sections")
    @Operation(summary = "Register seating section / stand")
    public ResponseEntity<ApiResponse<SeatingSectionDto>> createSection(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateSeatingSectionCommand command
    ) {
        CreateSeatingSectionCommand cmdWithId = new CreateSeatingSectionCommand(
                stadiumId,
                command.levelId(),
                command.sectionCode(),
                command.name(),
                command.tier(),
                command.capacity(),
                command.status(),
                command.provenanceStatus()
        );
        SeatingSectionDto created = stadiumPublicService.createSeatingSection(cmdWithId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @PostMapping("/{stadiumId}/facilities")
    @Operation(summary = "Register stadium facility / amenity")
    public ResponseEntity<ApiResponse<StadiumFacilityDto>> createFacility(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateStadiumFacilityCommand command
    ) {
        CreateStadiumFacilityCommand cmdWithId = new CreateStadiumFacilityCommand(
                stadiumId,
                command.levelId(),
                command.facilityType(),
                command.name(),
                command.geographicLongitude(),
                command.geographicLatitude(),
                command.localX(),
                command.localY(),
                command.accessibilityAttributes(),
                command.operatingStatus(),
                command.provenanceStatus()
        );
        StadiumFacilityDto created = stadiumPublicService.createStadiumFacility(cmdWithId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @PostMapping("/{stadiumId}/navigation-nodes")
    @Operation(summary = "Register indoor navigation waypoint / node")
    public ResponseEntity<ApiResponse<NavigationNodeDto>> createNavigationNode(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateNavigationNodeCommand command
    ) {
        CreateNavigationNodeCommand cmdWithId = new CreateNavigationNodeCommand(
                stadiumId,
                command.levelId(),
                command.nodeCode(),
                command.nodeType(),
                command.localX(),
                command.localY(),
                command.elevationMeters(),
                command.accessibilityAttributes(),
                command.status(),
                command.provenanceStatus()
        );
        NavigationNodeDto created = stadiumPublicService.createNavigationNode(cmdWithId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @PostMapping("/{stadiumId}/navigation-edges")
    @Operation(summary = "Register navigable graph corridor / edge connecting two nodes")
    public ResponseEntity<ApiResponse<NavigationEdgeDto>> createNavigationEdge(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateNavigationEdgeCommand command
    ) {
        CreateNavigationEdgeCommand cmdWithId = new CreateNavigationEdgeCommand(
                stadiumId,
                command.sourceNodeId(),
                command.targetNodeId(),
                command.distanceMeters(),
                command.travelMode(),
                command.isBidirectional(),
                command.accessibilityAttributes(),
                command.traversalStatus(),
                command.provenanceStatus()
        );
        NavigationEdgeDto created = stadiumPublicService.createNavigationEdge(cmdWithId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }
}
