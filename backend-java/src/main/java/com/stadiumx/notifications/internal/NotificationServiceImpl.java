package com.stadiumx.notifications.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.notifications.api.NotificationPublicService;
import com.stadiumx.notifications.api.dto.NotificationDtos.CreateNotificationCommand;
import com.stadiumx.notifications.api.dto.NotificationDtos.FanNotificationDto;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationCategory;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationPageDto;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationSeverity;
import com.stadiumx.notifications.infrastructure.persistence.FanNotificationRepository;
import com.stadiumx.notifications.infrastructure.persistence.entity.FanNotificationEntity;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationServiceImpl implements NotificationPublicService {

    private static final Set<String> ALLOWED_ORIGINS = Set.of(
            "VERIFIED_DATA", "ESTIMATED_DATA", "SIMULATED_DATA", "UNAVAILABLE_DATA"
    );
    private static final int MAX_PAGE_SIZE = 50;

    private final FanNotificationRepository notificationRepo;
    private final UserPublicService userPublicService;
    private final FanNotificationBroadcaster broadcaster;

    public NotificationServiceImpl(
            FanNotificationRepository notificationRepo,
            UserPublicService userPublicService,
            FanNotificationBroadcaster broadcaster
    ) {
        this.notificationRepo = notificationRepo;
        this.userPublicService = userPublicService;
        this.broadcaster = broadcaster;
    }

    @Override
    @Transactional
    public Optional<FanNotificationDto> publishInApp(CreateNotificationCommand command) {
        if (command == null || command.userId() == null) {
            throw new BusinessValidationException("Notification recipient userId is required.");
        }
        if (command.idempotencyKey() == null || command.idempotencyKey().isBlank()) {
            throw new BusinessValidationException("Notification idempotencyKey is required.");
        }
        if (notificationRepo.findByIdempotencyKey(command.idempotencyKey().trim()).isPresent()) {
            return Optional.empty(); // Deduplicated cleanly
        }

        FanNotificationEntity entity = new FanNotificationEntity();
        entity.setUserId(command.userId());
        entity.setStadiumId(command.stadiumId());
        entity.setMatchId(command.matchId());
        entity.setGroupId(command.groupId());
        entity.setCategory((command.category() != null ? command.category() : NotificationCategory.MATCHDAY_REMINDER).name());
        entity.setSeverity((command.severity() != null ? command.severity() : NotificationSeverity.INFO).name());
        entity.setTitle(truncate(command.title(), 180));
        entity.setMessage(sanitizeMessage(truncate(command.message(), 600)));
        entity.setIdempotencyKey(truncate(command.idempotencyKey().trim(), 180));
        entity.setDataOrigin(normalizeOrigin(command.dataOrigin()));

        FanNotificationDto dto = toDto(notificationRepo.save(entity));
        broadcaster.pushToUser(command.userId(), dto);
        return Optional.of(dto);
    }

    @Override
    @Transactional(readOnly = true)
    public NotificationPageDto getNotificationsForUser(String firebaseUid, boolean unreadOnly, int page, int size) {
        UserProfileDto user = requireUser(firebaseUid);
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(MAX_PAGE_SIZE, size));
        Pageable pageable = PageRequest.of(safePage, safeSize);

        Page<FanNotificationEntity> result = unreadOnly
                ? notificationRepo.findByUserIdAndReadAtIsNullOrderByCreatedAtDesc(user.id(), pageable)
                : notificationRepo.findByUserIdOrderByCreatedAtDesc(user.id(), pageable);

        List<FanNotificationDto> items = result.getContent().stream().map(NotificationServiceImpl::toDto).toList();
        long unread = notificationRepo.countByUserIdAndReadAtIsNull(user.id());
        return new NotificationPageDto(
                items,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages(),
                unread,
                false,
                "In-app notifications active (SSE + polling fallback). Real SMS, email, and push delivery are disabled because no external provider is configured."
        );
    }

    @Override
    @Transactional
    public FanNotificationDto markRead(String firebaseUid, UUID notificationId) {
        UserProfileDto user = requireUser(firebaseUid);
        FanNotificationEntity entity = notificationRepo.findByIdAndUserId(notificationId, user.id())
                .orElseThrow(() -> new ResourceNotFoundException("FanNotification", notificationId));
        if (entity.getReadAt() == null) {
            entity.setReadAt(Instant.now());
            entity = notificationRepo.save(entity);
        }
        return toDto(entity);
    }

    @Override
    @Transactional
    public int markAllRead(String firebaseUid) {
        UserProfileDto user = requireUser(firebaseUid);
        return notificationRepo.markAllReadByUserId(user.id(), Instant.now());
    }

    @Override
    @Transactional(readOnly = true)
    public long countUnreadForUser(UUID userId) {
        return userId == null ? 0L : notificationRepo.countByUserIdAndReadAtIsNull(userId);
    }

    private UserProfileDto requireUser(String firebaseUid) {
        if (firebaseUid == null || firebaseUid.isBlank()) {
            throw new UnauthorizedException("Authentication required.");
        }
        return userPublicService.findByFirebaseUid(firebaseUid.trim())
                .orElseThrow(() -> new UnauthorizedException("Authenticated user profile not found."));
    }

    private static String normalizeOrigin(String raw) {
        if (raw == null) return "VERIFIED_DATA";
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        return ALLOWED_ORIGINS.contains(upper) ? upper : "UNAVAILABLE_DATA";
    }

    private static String truncate(String val, int max) {
        if (val == null) return "";
        String trimmed = val.trim();
        return trimmed.length() > max ? trimmed.substring(0, max) : trimmed;
    }

    private static String sanitizeMessage(String msg) {
        // Guardrail: prevent accidental QR, payment, or invite-token leakage into notification payloads
        String lower = msg.toLowerCase(Locale.ROOT);
        if (lower.contains("qr_secret")
                || lower.contains("hmac")
                || lower.contains("client_secret")
                || lower.contains("sk_live_")
                || lower.contains("sk_test_")
                || lower.contains("whsec_")
                || lower.contains("rawinvitetoken")
                || lower.contains("authorization: bearer")) {
            return "Updated matchday details are available inside your authenticated StadiumX app.";
        }
        return msg;
    }

    private static FanNotificationDto toDto(FanNotificationEntity e) {
        return new FanNotificationDto(
                e.getId(),
                e.getStadiumId(),
                e.getMatchId(),
                e.getGroupId(),
                NotificationCategory.valueOf(e.getCategory()),
                NotificationSeverity.valueOf(e.getSeverity()),
                e.getTitle(),
                e.getMessage(),
                e.getDataOrigin(),
                e.getReadAt() != null,
                e.getReadAt(),
                e.getCreatedAt()
        );
    }
}
