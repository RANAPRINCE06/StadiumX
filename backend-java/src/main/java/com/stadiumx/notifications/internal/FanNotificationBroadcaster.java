package com.stadiumx.notifications.internal;

import com.stadiumx.notifications.api.dto.NotificationDtos.FanNotificationDto;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Authenticated per-user Server-Sent Events (SSE) broadcaster for in-app fan notifications.
 * Mirrors Phase 8's zero-extra-broker pattern with client polling fallback.
 * Strictly isolated by authenticated userId so fans only receive their own notifications.
 */
@Component
public class FanNotificationBroadcaster {

    private static final Logger log = LoggerFactory.getLogger(FanNotificationBroadcaster.class);
    private static final long SSE_TIMEOUT_MS = 180_000L;

    private final Map<UUID, CopyOnWriteArrayList<SseEmitter>> emittersByUser = new ConcurrentHashMap<>();

    public SseEmitter subscribe(UUID userId) {
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        emittersByUser.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>()).add(emitter);

        Runnable cleanup = () -> removeEmitter(userId, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(ex -> cleanup.run());

        try {
            emitter.send(SseEmitter.event()
                    .id("notif-conn-" + System.currentTimeMillis())
                    .name("connected")
                    .data(Map.of(
                            "connectedAt", Instant.now().toString(),
                            "deliveryMode", "IN_APP_SSE_WITH_POLLING_FALLBACK"
                    )));
        } catch (IOException ex) {
            removeEmitter(userId, emitter);
        }
        return emitter;
    }

    public void pushToUser(UUID userId, FanNotificationDto dto) {
        List<SseEmitter> list = emittersByUser.get(userId);
        if (list == null || list.isEmpty()) {
            return;
        }
        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event()
                        .id(dto.id().toString())
                        .name("notification")
                        .data(dto));
            } catch (Exception ex) {
                log.debug("Removing disconnected fan notification SSE emitter");
                removeEmitter(userId, emitter);
            }
        }
    }

    private void removeEmitter(UUID userId, SseEmitter emitter) {
        List<SseEmitter> list = emittersByUser.get(userId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emittersByUser.remove(userId);
            }
        }
    }
}
