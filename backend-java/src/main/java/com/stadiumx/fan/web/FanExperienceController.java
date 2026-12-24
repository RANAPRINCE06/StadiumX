package com.stadiumx.fan.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.fan.api.FanExperienceService;
import com.stadiumx.fan.api.dto.FanDtos.ChecklistItemDto;
import com.stadiumx.fan.api.dto.FanDtos.CreateOrUpdatePlanRequest;
import com.stadiumx.fan.api.dto.FanDtos.FacilityDiscoveryItemDto;
import com.stadiumx.fan.api.dto.FanDtos.FanDashboardDto;
import com.stadiumx.fan.api.dto.FanDtos.FanPreferencesDto;
import com.stadiumx.fan.api.dto.FanDtos.FanRecommendationDto;
import com.stadiumx.fan.api.dto.FanDtos.MatchdayPlanDto;
import com.stadiumx.fan.api.dto.FanDtos.NavigationActivityDto;
import com.stadiumx.fan.api.dto.FanDtos.RecordNavigationActivityRequest;
import com.stadiumx.fan.api.dto.FanDtos.UpdateFanPreferencesRequest;
import com.stadiumx.fan.api.dto.FanDtos.UpsertChecklistItemRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/fan")
@Tag(name = "Intelligent Fan Experience", description = "Phase 10 personalized fan dashboard, matchday planner, facility discovery, recommendations, and accessibility preferences")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class FanExperienceController {

    private final FanExperienceService fanService;

    public FanExperienceController(FanExperienceService fanService) {
        this.fanService = fanService;
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Retrieve unified personalized fan dashboard for the authenticated user")
    public ResponseEntity<ApiResponse<FanDashboardDto>> getDashboard(
            Principal principal,
            @RequestParam(required = false) UUID stadiumId
    ) {
        return ResponseEntity.ok(ApiResponse.success(fanService.getDashboard(principal.getName(), stadiumId)));
    }

    @GetMapping("/preferences")
    public ResponseEntity<ApiResponse<FanPreferencesDto>> getPreferences(Principal principal) {
        return ResponseEntity.ok(ApiResponse.success(fanService.getPreferences(principal.getName())));
    }

    @PutMapping("/preferences")
    public ResponseEntity<ApiResponse<FanPreferencesDto>> updatePreferences(
            Principal principal,
            @Valid @RequestBody UpdateFanPreferencesRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(fanService.updatePreferences(principal.getName(), request)));
    }

    @GetMapping("/plans")
    public ResponseEntity<ApiResponse<List<MatchdayPlanDto>>> getPlans(
            Principal principal,
            @RequestParam(required = false) UUID stadiumId
    ) {
        return ResponseEntity.ok(ApiResponse.success(fanService.getPlans(principal.getName(), stadiumId)));
    }

    @PostMapping("/plans")
    public ResponseEntity<ApiResponse<MatchdayPlanDto>> upsertPlan(
            Principal principal,
            @Valid @RequestBody CreateOrUpdatePlanRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(fanService.upsertPlan(principal.getName(), request)));
    }

    @PostMapping("/plans/{planId}/checklist")
    public ResponseEntity<ApiResponse<ChecklistItemDto>> addChecklistItem(
            Principal principal,
            @PathVariable UUID planId,
            @Valid @RequestBody UpsertChecklistItemRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(fanService.addChecklistItem(principal.getName(), planId, request)));
    }

    @PutMapping("/plans/{planId}/checklist/{itemId}")
    public ResponseEntity<ApiResponse<ChecklistItemDto>> toggleChecklistItem(
            Principal principal,
            @PathVariable UUID planId,
            @PathVariable UUID itemId,
            @RequestParam boolean completed
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                fanService.toggleChecklistItem(principal.getName(), planId, itemId, completed)
        ));
    }

    @GetMapping("/navigation-activity")
    public ResponseEntity<ApiResponse<List<NavigationActivityDto>>> getRecentNavigation(
            Principal principal,
            @RequestParam(required = false) UUID stadiumId
    ) {
        return ResponseEntity.ok(ApiResponse.success(fanService.getRecentNavigationActivity(principal.getName(), stadiumId)));
    }

    @PostMapping("/navigation-activity")
    public ResponseEntity<ApiResponse<NavigationActivityDto>> recordNavigation(
            Principal principal,
            @Valid @RequestBody RecordNavigationActivityRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(fanService.recordNavigationActivity(principal.getName(), request)));
    }

    @GetMapping("/stadiums/{stadiumId}/facilities")
    public ResponseEntity<ApiResponse<List<FacilityDiscoveryItemDto>>> discoverFacilities(
            Principal principal,
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "false") boolean accessibleOnly
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                fanService.discoverFacilities(principal.getName(), stadiumId, category, query, accessibleOnly)
        ));
    }

    @GetMapping("/recommendations")
    public ResponseEntity<ApiResponse<List<FanRecommendationDto>>> getRecommendations(
            Principal principal,
            @RequestParam(required = false) UUID stadiumId,
            @RequestParam(required = false) UUID matchId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                fanService.getRecommendations(principal.getName(), stadiumId, matchId)
        ));
    }
}
