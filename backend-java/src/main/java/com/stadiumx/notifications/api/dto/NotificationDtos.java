package com.stadiumx.notifications.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class NotificationDtos {

    private NotificationDtos() {}

    public enum NotificationCategory {
        MATCHDAY_REMINDER,
        ANNOUNCEMENT,
        GROUP_INVITE,
        GROUP_UPDATE,
        MEETING_POINT,
        TICKET_UPDATE,
        GATE_FACILITY_CHANGE,
        NAVIGATION_WARNING
    }

    public enum NotificationSeverity {
        INFO,
        WARNING,
        CRITICAL
    }

    public record CreateNotificationCommand(
            UUID userId,
            UUID stadiumId,
            UUID matchId,
            UUID groupId,
            NotificationCategory category,
            NotificationSeverity severity,
            String title,
            String message,
            String idempotencyKey,
            String dataOrigin
    ) {}

    public record FanNotificationDto(
            UUID id,
            UUID stadiumId,
            UUID matchId,
            UUID groupId,
            NotificationCategory category,
            NotificationSeverity severity,
            String title,
            String message,
            String dataOrigin,
            boolean read,
            Instant readAt,
            Instant createdAt
    ) {}

    public record NotificationPageDto(
            List<FanNotificationDto> items,
            int page,
            int size,
            long totalElements,
            int totalPages,
            long unreadCount,
            boolean externalProvidersConfigured,
            String deliveryModeNote
    ) {}
}
