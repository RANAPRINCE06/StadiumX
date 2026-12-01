package com.stadiumx.stadiums.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.StadiumSpatialService;
import com.stadiumx.stadiums.api.dto.CreateStadiumCommand;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SeatingSectionDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/stadiums")
@Tag(name = "Stadiums", description = "Stadium catalog, spatial foundation, and venue structure")
public class StadiumController {

    private final StadiumPublicService stadiumPublicService;
    private final StadiumSpatialService stadiumSpatialService;

    public StadiumController(StadiumPublicService stadiumPublicService, StadiumSpatialService stadiumSpatialService) {
        this.stadiumPublicService = stadiumPublicService;
        this.stadiumSpatialService = stadiumSpatialService;
    }

    @GetMapping
    @Operation(summary = "List all registered cricket stadiums")
    public ResponseEntity<ApiResponse<List<StadiumDto>>> getAllStadiums() {
        List<StadiumDto> stadiums = stadiumPublicService.getAllStadiums();
        return ResponseEntity.ok(ApiResponse.success(stadiums));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get stadium by UUID")
    public ResponseEntity<ApiResponse<StadiumDto>> getStadiumById(@PathVariable UUID id) {
        StadiumDto stadium = stadiumPublicService.getStadiumById(id);
        return ResponseEntity.ok(ApiResponse.success(stadium));
    }

    @GetMapping("/code/{code}")
    @Operation(summary = "Get stadium by unique code")
    public ResponseEntity<ApiResponse<StadiumDto>> getStadiumByCode(@PathVariable String code) {
        StadiumDto stadium = stadiumPublicService.getStadiumByCode(code);
        return ResponseEntity.ok(ApiResponse.success(stadium));
    }

    @GetMapping("/{id}/levels")
    @Operation(summary = "Get structural vertical levels for a stadium")
    public ResponseEntity<ApiResponse<List<StadiumLevelDto>>> getStadiumLevels(@PathVariable UUID id) {
        List<StadiumLevelDto> levels = stadiumPublicService.getLevelsByStadiumId(id);
        return ResponseEntity.ok(ApiResponse.success(levels));
    }

    @GetMapping("/{id}/gates")
    @Operation(summary = "Get entry gates and turnstiles for a stadium")
    public ResponseEntity<ApiResponse<List<VenueGateDto>>> getStadiumGates(@PathVariable UUID id) {
        List<VenueGateDto> gates = stadiumPublicService.getGatesByStadiumId(id);
        return ResponseEntity.ok(ApiResponse.success(gates));
    }

    @GetMapping("/{id}/sections")
    @Operation(summary = "Get seating sections and stands for a stadium")
    public ResponseEntity<ApiResponse<List<SeatingSectionDto>>> getStadiumSections(@PathVariable UUID id) {
        List<SeatingSectionDto> sections = stadiumPublicService.getSectionsByStadiumId(id);
        return ResponseEntity.ok(ApiResponse.success(sections));
    }

    @GetMapping("/{id}/facilities")
    @Operation(summary = "Get amenities and facilities for a stadium (restrooms, food, first aid, water, etc.)")
    public ResponseEntity<ApiResponse<List<StadiumFacilityDto>>> getStadiumFacilities(
            @PathVariable UUID id,
            @RequestParam(required = false) String facilityType
    ) {
        List<StadiumFacilityDto> facilities = stadiumPublicService.getFacilitiesByStadiumId(id, facilityType);
        return ResponseEntity.ok(ApiResponse.success(facilities));
    }

    @GetMapping("/{id}/coordinate-reference")
    @Operation(summary = "Get active spatial coordinate reference system parameters for a stadium")
    public ResponseEntity<ApiResponse<SpatialCoordinateReferenceDto>> getCoordinateReference(@PathVariable UUID id) {
        SpatialCoordinateReferenceDto ref = stadiumPublicService.getActiveCoordinateReference(id);
        return ResponseEntity.ok(ApiResponse.success(ref));
    }

    @GetMapping("/{id}/navigation-nodes")
    @Operation(summary = "Get indoor navigation graph nodes for a stadium (defaults to verified/published only)")
    public ResponseEntity<ApiResponse<List<NavigationNodeDto>>> getNavigationNodes(
            @PathVariable UUID id,
            @RequestParam(required = false) UUID levelId,
            @RequestParam(defaultValue = "false") boolean includeUnverified
    ) {
        if (includeUnverified) {
            enforceOperatorPrivilegeForUnverifiedGeometry();
        }
        List<NavigationNodeDto> nodes = stadiumPublicService.getNavigationNodesByStadiumId(id, levelId, includeUnverified);
        return ResponseEntity.ok(ApiResponse.success(nodes));
    }

    @GetMapping("/{id}/navigation-edges")
    @Operation(summary = "Get indoor navigation graph edges for a stadium (defaults to verified/published only)")
    public ResponseEntity<ApiResponse<List<NavigationEdgeDto>>> getNavigationEdges(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "false") boolean includeUnverified
    ) {
        if (includeUnverified) {
            enforceOperatorPrivilegeForUnverifiedGeometry();
        }
        List<NavigationEdgeDto> edges = stadiumPublicService.getNavigationEdgesByStadiumId(id, includeUnverified);
        return ResponseEntity.ok(ApiResponse.success(edges));
    }

    private void enforceOperatorPrivilegeForUnverifiedGeometry() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            throw new com.stadiumx.common.exception.UnauthorizedException("Authentication required to inspect unverified navigation geometry");
        }
        boolean isOperator = auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_COMMAND_ADMIN".equals(a.getAuthority()) || "ROLE_STAFF".equals(a.getAuthority()));
        if (!isOperator) {
            throw new AccessDeniedException("COMMAND_ADMIN or STAFF role required to access unverified navigation geometry");
        }
    }

    @GetMapping("/{id}/spatial/nearby-gates")
    @Operation(summary = "Find entry gates within radius of geographic coordinates (PostGIS ST_DWithin)")
    public ResponseEntity<ApiResponse<List<VenueGateDto>>> getNearbyGates(
            @PathVariable UUID id,
            @RequestParam double longitude,
            @RequestParam double latitude,
            @RequestParam(defaultValue = "150.0") double radiusMeters
    ) {
        List<VenueGateDto> gates = stadiumSpatialService.findGatesNear(id, longitude, latitude, radiusMeters);
        return ResponseEntity.ok(ApiResponse.success(gates));
    }

    @GetMapping("/{id}/spatial/nearby-facilities")
    @Operation(summary = "Find facilities near geographic coordinates (PostGIS ST_DWithin)")
    public ResponseEntity<ApiResponse<List<StadiumFacilityDto>>> getNearbyFacilities(
            @PathVariable UUID id,
            @RequestParam double longitude,
            @RequestParam double latitude,
            @RequestParam(defaultValue = "100.0") double radiusMeters,
            @RequestParam(required = false) String facilityType
    ) {
        List<StadiumFacilityDto> facilities = stadiumSpatialService.findFacilitiesNearGeographic(id, longitude, latitude, radiusMeters, facilityType);
        return ResponseEntity.ok(ApiResponse.success(facilities));
    }

    @GetMapping("/{id}/spatial/transform-coordinates")
    @Operation(summary = "Transform geographic coordinates (SRID 4326) to metric local Cartesian frame (SRID 0)")
    public ResponseEntity<ApiResponse<SpatialPointDto>> transformCoordinates(
            @PathVariable UUID id,
            @RequestParam double longitude,
            @RequestParam double latitude
    ) {
        SpatialPointDto localPt = stadiumSpatialService.convertGlobalToLocal(id, longitude, latitude);
        return ResponseEntity.ok(ApiResponse.success(localPt));
    }

    @PostMapping
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @Operation(summary = "Register a new stadium (Admin Only)", security = @SecurityRequirement(name = "FirebaseBearerAuth"))
    public ResponseEntity<ApiResponse<StadiumDto>> createStadium(@Valid @RequestBody CreateStadiumCommand command) {
        StadiumDto created = stadiumPublicService.createStadium(command);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }
}
