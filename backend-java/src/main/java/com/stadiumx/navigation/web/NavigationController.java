package com.stadiumx.navigation.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.navigation.api.NavigationPublicService;
import com.stadiumx.navigation.api.dto.RoutePreviewRequest;
import com.stadiumx.navigation.api.dto.RouteRequest;
import com.stadiumx.navigation.api.dto.RouteResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/stadiums/{stadiumId}/navigation")
@Tag(name = "Indoor Navigation", description = "High-speed graph routing engine, A* pathfinding, accessibility routing, and turn-by-turn guidance")
public class NavigationController {

    private final NavigationPublicService navigationPublicService;

    public NavigationController(NavigationPublicService navigationPublicService) {
        this.navigationPublicService = navigationPublicService;
    }

    @PostMapping("/routes")
    @Operation(summary = "Calculate optimal indoor route between nodes or spatial points (privileged modes require authentication)")
    public ResponseEntity<ApiResponse<RouteResponse>> calculateRoute(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody RouteRequest request
    ) {
        RouteResponse response = navigationPublicService.calculateRoute(stadiumId, request);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/routes/{routeId}")
    @PreAuthorize("isAuthenticated()")
    @Operation(
            summary = "Retrieve cached calculated route by ID (owner or COMMAND_ADMIN only)",
            security = @SecurityRequirement(name = "FirebaseBearerAuth")
    )
    public ResponseEntity<ApiResponse<RouteResponse>> getCachedRoute(
            @PathVariable UUID stadiumId,
            @PathVariable UUID routeId
    ) {
        RouteResponse response = navigationPublicService.getCachedRoute(stadiumId, routeId);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/routes/preview")
    @PreAuthorize("hasAnyRole('COMMAND_ADMIN', 'STAFF')")
    @Operation(
            summary = "Calculate simulation route preview against unverified or draft geometry (Admin/Staff only)",
            security = @SecurityRequirement(name = "FirebaseBearerAuth")
    )
    public ResponseEntity<ApiResponse<RouteResponse>> previewRoute(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody RoutePreviewRequest request
    ) {
        RouteResponse response = navigationPublicService.previewRoute(stadiumId, request);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @DeleteMapping("/cache")
    @PreAuthorize("hasAnyRole('COMMAND_ADMIN', 'STAFF')")
    @Operation(
            summary = "Invalidate graph cache for stadium (Admin/Staff only)",
            security = @SecurityRequirement(name = "FirebaseBearerAuth")
    )
    public ResponseEntity<ApiResponse<String>> invalidateCache(@PathVariable UUID stadiumId) {
        navigationPublicService.invalidateStadiumGraph(stadiumId);
        return ResponseEntity.ok(ApiResponse.success("Navigation graph cache invalidated for stadium " + stadiumId));
    }
}
