package com.stadiumx.incidents.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.incidents.api.AnalyticsPublicService;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.AnalyticsFilter;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.CrowdForecastDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.DecideRecommendationRequest;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.PredictiveEvaluationResultDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.RecommendationDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.StadiumIntelligenceDashboardDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.ThresholdConfigDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.UpsertThresholdRequest;
import com.stadiumx.incidents.api.dto.AnalyticsEnums.AnalyticsDataOrigin;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/analytics/stadiums/{stadiumId}")
@PreAuthorize("hasAnyRole('STAFF', 'INCIDENT_RESPONDER', 'COMMAND_ADMIN')")
@Tag(name = "Stadium Intelligence & Predictive Analytics", description = "Phase 9 analytics dashboards, baseline crowd forecasting, predictive advisory alerts, recommendations, and exportable reports")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class AnalyticsController {

    private final AnalyticsPublicService analyticsService;

    public AnalyticsController(AnalyticsPublicService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Retrieve aggregated stadium intelligence dashboard with provenance & filters")
    public ResponseEntity<ApiResponse<StadiumIntelligenceDashboardDto>> getDashboard(
            Principal principal,
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) UUID matchId,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(required = false) String zoneCode,
            @RequestParam(required = false) AnalyticsDataOrigin dataOrigin
    ) {
        AnalyticsFilter filter = new AnalyticsFilter(matchId, from, to, zoneCode, dataOrigin);
        return ResponseEntity.ok(ApiResponse.success(analyticsService.getDashboard(principal.getName(), stadiumId, filter)));
    }

    @GetMapping("/forecasts")
    public ResponseEntity<ApiResponse<List<CrowdForecastDto>>> getForecasts(
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) String zoneCode
    ) {
        return ResponseEntity.ok(ApiResponse.success(analyticsService.getLatestForecasts(stadiumId, zoneCode)));
    }

    @PostMapping("/forecasts/generate")
    @Operation(summary = "Run deterministic BASELINE_EMA_TREND_V1 forecasting across 15, 30, and 60 min horizons")
    public ResponseEntity<ApiResponse<List<CrowdForecastDto>>> generateForecasts(
            Principal principal,
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) UUID matchId,
            @RequestParam(required = false) String zoneCode
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                analyticsService.generateAndPersistForecasts(principal.getName(), stadiumId, matchId, zoneCode)
        ));
    }

    @PostMapping("/predictive-alerts/evaluate")
    @Operation(summary = "Evaluate advisory predictive alerts with cooldown deduplication (never triggers emergencies or closes gates)")
    public ResponseEntity<ApiResponse<PredictiveEvaluationResultDto>> evaluateAlerts(
            Principal principal,
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) UUID matchId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                analyticsService.evaluatePredictiveAlerts(principal.getName(), stadiumId, matchId)
        ));
    }

    @GetMapping("/recommendations")
    public ResponseEntity<ApiResponse<List<RecommendationDto>>> getRecommendations(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(analyticsService.getRecommendations(stadiumId)));
    }

    @PostMapping("/recommendations/generate")
    public ResponseEntity<ApiResponse<List<RecommendationDto>>> generateRecommendations(
            Principal principal,
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) UUID matchId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                analyticsService.generateRecommendations(principal.getName(), stadiumId, matchId)
        ));
    }

    @PostMapping("/recommendations/{recommendationId}/decision")
    public ResponseEntity<ApiResponse<RecommendationDto>> decideRecommendation(
            Principal principal,
            @PathVariable UUID stadiumId,
            @PathVariable UUID recommendationId,
            @Valid @RequestBody DecideRecommendationRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                analyticsService.decideRecommendation(principal.getName(), stadiumId, recommendationId, request)
        ));
    }

    @GetMapping("/thresholds")
    public ResponseEntity<ApiResponse<List<ThresholdConfigDto>>> getThresholds(@PathVariable UUID stadiumId) {
        return ResponseEntity.ok(ApiResponse.success(analyticsService.getThresholds(stadiumId)));
    }

    @PutMapping("/thresholds")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @Operation(summary = "Configure predictive alert thresholds (COMMAND_ADMIN only)")
    public ResponseEntity<ApiResponse<ThresholdConfigDto>> upsertThreshold(
            Principal principal,
            @PathVariable UUID stadiumId,
            @Valid @RequestBody UpsertThresholdRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                analyticsService.upsertThreshold(principal.getName(), stadiumId, request)
        ));
    }

    @GetMapping(value = "/export", produces = "text/csv")
    @Operation(summary = "Export filtered historical occupancy and flow analytics as CSV")
    public ResponseEntity<String> exportCsv(
            Principal principal,
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) UUID matchId,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(required = false) String zoneCode,
            @RequestParam(required = false) AnalyticsDataOrigin dataOrigin
    ) {
        AnalyticsFilter filter = new AnalyticsFilter(matchId, from, to, zoneCode, dataOrigin);
        String csv = analyticsService.exportAnalyticsCsv(principal.getName(), stadiumId, filter);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"stadiumx-analytics.csv\"")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv);
    }
}
