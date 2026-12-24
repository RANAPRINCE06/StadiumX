package com.stadiumx.incidents.api;

import com.stadiumx.incidents.api.dto.AnalyticsDtos.AnalyticsFilter;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.CrowdForecastDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.DecideRecommendationRequest;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.PredictiveEvaluationResultDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.RecommendationDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.StadiumIntelligenceDashboardDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.ThresholdConfigDto;
import com.stadiumx.incidents.api.dto.AnalyticsDtos.UpsertThresholdRequest;
import java.util.List;
import java.util.UUID;

public interface AnalyticsPublicService {

    StadiumIntelligenceDashboardDto getDashboard(String actorUid, UUID stadiumId, AnalyticsFilter filter);

    List<CrowdForecastDto> generateAndPersistForecasts(String actorUid, UUID stadiumId, UUID matchId, String zoneCode);

    List<CrowdForecastDto> getLatestForecasts(UUID stadiumId, String zoneCode);

    PredictiveEvaluationResultDto evaluatePredictiveAlerts(String actorUid, UUID stadiumId, UUID matchId);

    List<RecommendationDto> generateRecommendations(String actorUid, UUID stadiumId, UUID matchId);

    List<RecommendationDto> getRecommendations(UUID stadiumId);

    RecommendationDto decideRecommendation(String actorUid, UUID stadiumId, UUID recommendationId, DecideRecommendationRequest request);

    List<ThresholdConfigDto> getThresholds(UUID stadiumId);

    ThresholdConfigDto upsertThreshold(String actorUid, UUID stadiumId, UpsertThresholdRequest request);

    String exportAnalyticsCsv(String actorUid, UUID stadiumId, AnalyticsFilter filter);
}
