package com.stadiumx.notifications.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.notifications.api.NotificationPublicService;
import com.stadiumx.notifications.api.dto.NotificationDtos.FanNotificationDto;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationPageDto;
import com.stadiumx.notifications.internal.FanNotificationBroadcaster;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.security.Principal;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1/fan/notifications")
@Tag(name = "Fan Notifications", description = "Authenticated in-app fan notification center with deduplication and SSE streaming")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class FanNotificationController {

    private final NotificationPublicService notificationService;
    private final FanNotificationBroadcaster broadcaster;
    private final UserPublicService userPublicService;

    public FanNotificationController(
            NotificationPublicService notificationService,
            FanNotificationBroadcaster broadcaster,
            UserPublicService userPublicService
    ) {
        this.notificationService = notificationService;
        this.broadcaster = broadcaster;
        this.userPublicService = userPublicService;
    }

    @GetMapping
    @Operation(summary = "List authenticated user's in-app notifications (paginated)")
    public ResponseEntity<ApiResponse<NotificationPageDto>> listNotifications(
            Principal principal,
            @RequestParam(defaultValue = "false") boolean unreadOnly,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                notificationService.getNotificationsForUser(principal.getName(), unreadOnly, page, size)
        ));
    }

    @PostMapping("/{notificationId}/read")
    @Operation(summary = "Mark a notification as read (owner only)")
    public ResponseEntity<ApiResponse<FanNotificationDto>> markRead(
            Principal principal,
            @PathVariable UUID notificationId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                notificationService.markRead(principal.getName(), notificationId)
        ));
    }

    @PostMapping("/read-all")
    @Operation(summary = "Mark all notifications as read for the authenticated user")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> markAllRead(Principal principal) {
        int updated = notificationService.markAllRead(principal.getName());
        return ResponseEntity.ok(ApiResponse.success(Map.of("updatedCount", updated)));
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Authenticated per-user SSE stream for in-app notifications")
    public SseEmitter streamNotifications(Principal principal) {
        UserProfileDto user = userPublicService.findByFirebaseUid(principal.getName())
                .orElseThrow(() -> new UnauthorizedException("Authenticated user not found."));
        return broadcaster.subscribe(user.id());
    }
}
