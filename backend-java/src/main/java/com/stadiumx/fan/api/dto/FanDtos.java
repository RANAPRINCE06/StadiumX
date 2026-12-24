package com.stadiumx.fan.api.dto;

import com.stadiumx.groups.api.dto.GroupDtos.GroupSummaryDto;
import com.stadiumx.matches.api.dto.MatchAnnouncementDto;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class FanDtos {

    private FanDtos() {}

    public enum FanDataOrigin {
        VERIFIED_DATA,
        ESTIMATED_DATA,
        SIMULATED_DATA,
        UNAVAILABLE_DATA
    }

    public record FanPreferencesDto(
            boolean wheelchairAccessibleRouting,
            boolean reducedWalkingPreference,
            String preferredLanguage,
            List<String> foodPreferences,
            List<String> facilityPreferences,
            int arrivalLeadMinutes,
            boolean checklistRemindersEnabled,
            boolean inAppNotificationsEnabled,
            boolean matchdayRemindersEnabled,
            boolean groupUpdatesEnabled,
            boolean ticketUpdatesEnabled,
            boolean gateFacilityAlertsEnabled,
            boolean announcementsEnabled,
            boolean emailNotificationsEnabled,
            boolean smsNotificationsEnabled,
            boolean pushNotificationsEnabled,
            boolean consentPersonalization,
            boolean externalChannelsConfigured,
            Instant updatedAt
    ) {}

    public record UpdateFanPreferencesRequest(
            @NotNull Boolean wheelchairAccessibleRouting,
            @NotNull Boolean reducedWalkingPreference,
            @NotBlank @Size(max = 16) String preferredLanguage,
            List<String> foodPreferences,
            List<String> facilityPreferences,
            @NotNull @Min(15) @Max(360) Integer arrivalLeadMinutes,
            @NotNull Boolean checklistRemindersEnabled,
            @NotNull Boolean inAppNotificationsEnabled,
            @NotNull Boolean matchdayRemindersEnabled,
            @NotNull Boolean groupUpdatesEnabled,
            @NotNull Boolean ticketUpdatesEnabled,
            @NotNull Boolean gateFacilityAlertsEnabled,
            @NotNull Boolean announcementsEnabled,
            @NotNull Boolean consentPersonalization
    ) {}

    public record ChecklistItemDto(
            UUID id,
            String itemKey,
            String label,
            String category,
            boolean completed,
            Instant completedAt,
            int sortOrder
    ) {}

    public record UpsertChecklistItemRequest(
            @NotBlank @Size(max = 64) String itemKey,
            @NotBlank @Size(max = 200) String label,
            @Size(max = 40) String category,
            Boolean completed
    ) {}

    public record CreateOrUpdatePlanRequest(
            @NotNull UUID stadiumId,
            UUID matchId,
            UUID ticketId,
            @Size(max = 160) String planTitle,
            Instant suggestedArrivalAt,
            Boolean accessibleRoutePreferred,
            @Size(max = 600) String notes
    ) {}

    public record MatchdayTimelineEntryDto(
            String id,
            Instant timestamp,
            String title,
            String detail,
            String category,
            FanDataOrigin dataOrigin
    ) {}

    public record MatchdayPlanDto(
            UUID id,
            UUID stadiumId,
            UUID matchId,
            UUID ticketId,
            String planTitle,
            Instant suggestedArrivalAt,
            boolean accessibleRoutePreferred,
            String notes,
            String recommendedGateCode,
            String mappedSeatLabel,
            String mappedSectionCode,
            Integer estimatedWalkingSeconds,
            String walkingEstimateNote,
            FanDataOrigin provenanceStatus,
            List<ChecklistItemDto> checklist,
            List<MatchdayTimelineEntryDto> timeline,
            List<MatchAnnouncementDto> announcements,
            Instant updatedAt
    ) {}

    public record RecordNavigationActivityRequest(
            @NotNull UUID stadiumId,
            UUID matchId,
            @NotBlank @Size(max = 120) String originLabel,
            @NotBlank @Size(max = 120) String destinationLabel,
            @Size(max = 40) String destinationType,
            @Min(0) @Max(14400) Integer estimatedDurationSeconds,
            Boolean accessibleRoute,
            String dataOrigin
    ) {}

    public record NavigationActivityDto(
            UUID id,
            UUID stadiumId,
            UUID matchId,
            String originLabel,
            String destinationLabel,
            String destinationType,
            Integer estimatedDurationSeconds,
            boolean accessibleRoute,
            FanDataOrigin dataOrigin,
            Instant visitedAt
    ) {}

    public record FacilityDiscoveryItemDto(
            UUID id,
            UUID stadiumId,
            UUID levelId,
            String category,
            String rawType,
            String name,
            String operatingStatus,
            boolean operatingStatusVerified,
            boolean accessible,
            Double localX,
            Double localY,
            Double localZ,
            boolean coordinatesAvailable,
            Integer estimatedWalkSeconds,
            String routingNote,
            FanDataOrigin dataOrigin
    ) {}

    public record FanRecommendationDto(
            String id,
            String category,
            String title,
            String description,
            String whyThisAppears,
            String modelLabel,
            double confidenceScore,
            FanDataOrigin dataOrigin,
            String actionTarget,
            String actionLabel
    ) {}

    public record FanDashboardDto(
            UUID stadiumId,
            String stadiumCode,
            String stadiumName,
            List<MatchSummaryDto> upcomingAndActiveMatches,
            List<CustomerTicketDto> linkedTickets,
            MatchdayPlanDto activePlan,
            List<FacilityDiscoveryItemDto> recommendedFacilities,
            List<MatchAnnouncementDto> announcements,
            NotificationPageDto notifications,
            List<NavigationActivityDto> recentNavigation,
            List<GroupSummaryDto> groups,
            List<FanRecommendationDto> recommendations,
            FanPreferencesDto preferences,
            String personalizationNotice,
            Instant generatedAt
    ) {}
}
