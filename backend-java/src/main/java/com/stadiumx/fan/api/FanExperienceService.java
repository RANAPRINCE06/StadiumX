package com.stadiumx.fan.api;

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
import java.util.List;
import java.util.UUID;

public interface FanExperienceService {

    FanDashboardDto getDashboard(String firebaseUid, UUID stadiumId);

    FanPreferencesDto getPreferences(String firebaseUid);

    FanPreferencesDto updatePreferences(String firebaseUid, UpdateFanPreferencesRequest request);

    List<MatchdayPlanDto> getPlans(String firebaseUid, UUID stadiumId);

    MatchdayPlanDto upsertPlan(String firebaseUid, CreateOrUpdatePlanRequest request);

    ChecklistItemDto toggleChecklistItem(String firebaseUid, UUID planId, UUID itemId, boolean completed);

    ChecklistItemDto addChecklistItem(String firebaseUid, UUID planId, UpsertChecklistItemRequest request);

    NavigationActivityDto recordNavigationActivity(String firebaseUid, RecordNavigationActivityRequest request);

    List<NavigationActivityDto> getRecentNavigationActivity(String firebaseUid, UUID stadiumId);

    List<FacilityDiscoveryItemDto> discoverFacilities(
            String firebaseUid,
            UUID stadiumId,
            String category,
            String query,
            boolean accessibleOnly
    );

    List<FanRecommendationDto> getRecommendations(String firebaseUid, UUID stadiumId, UUID matchId);
}
