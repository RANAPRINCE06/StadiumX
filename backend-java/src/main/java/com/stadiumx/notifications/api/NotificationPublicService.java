package com.stadiumx.notifications.api;

import com.stadiumx.notifications.api.dto.NotificationDtos.CreateNotificationCommand;
import com.stadiumx.notifications.api.dto.NotificationDtos.FanNotificationDto;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationPageDto;
import java.util.Optional;
import java.util.UUID;

public interface NotificationPublicService {

    /**
     * Persists and broadcasts an in-app notification with idempotency deduplication.
     * Never dispatches real SMS, email, or push messages without configured providers.
     */
    Optional<FanNotificationDto> publishInApp(CreateNotificationCommand command);

    NotificationPageDto getNotificationsForUser(String firebaseUid, boolean unreadOnly, int page, int size);

    FanNotificationDto markRead(String firebaseUid, UUID notificationId);

    int markAllRead(String firebaseUid);

    long countUnreadForUser(UUID userId);
}
