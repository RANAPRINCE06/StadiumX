package com.stadiumx.incidents.internal;

import com.stadiumx.incidents.api.dto.OperationsDtos.OperationsRealtimeEvent;
import com.stadiumx.incidents.api.dto.OperationsEnums.DataOrigin;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Lightweight, zero-extra-broker Server-Sent Events (SSE) broadcaster for authenticated
 * stadium operations streams (`STAFF`, `INCIDENT_RESPONDER`, `COMMAND_ADMIN`).
 * Enforces monotonic event sequencing, emitter cleanup, and deduplication identifiers.
 */
@Component
public class OperationsRealtimeBroadcaster {

    private static final Logger log = LoggerFactory.getLogger(OperationsRealtimeBroadcaster.class);
    private static final long SSE_TIMEOUT_MS = 180_000L; // 3-minute cycle with client reconnect

    private final AtomicLong sequence = new AtomicLong(1);
    private final Map<UUID, CopyOnWriteArrayList<SseEmitter>> emittersByStadium = new ConcurrentHashMap<>();

    public long nextSequence() {
        return sequence.getAndIncrement();
    }

    public SseEmitter subscribe(UUID stadiumId) {
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        emittersByStadium.computeIfAbsent(stadiumId, k -> new CopyOnWriteArrayList<>()).add(emitter);

        Runnable cleanup = () -> removeEmitter(stadiumId, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(ex -> cleanup.run());

        try {
            emitter.send(SseEmitter.event()
                    .id("conn-" + System.currentTimeMillis())
                    .name("connected")
                    .data(Map.of(
                            "stadiumId", stadiumId.toString(),
                            "connectedAt", Instant.now().toString(),
                            "lastSeq", sequence.get() - 1
                    )));
        } catch (IOException ex) {
            removeEmitter(stadiumId, emitter);
        }
        return emitter;
    }

    public OperationsRealtimeEvent publish(
            UUID stadiumId,
            String eventType,
            String entityType,
            String entityId,
            DataOrigin dataOrigin,
            String summary,
            Object payload
    ) {
        long seq = nextSequence();
        String eventId = "ops-" + stadiumId.toString().substring(0, 8) + "-" + seq;
        OperationsRealtimeEvent event = new OperationsRealtimeEvent(
                seq,
                eventId,
                stadiumId,
                eventType,
                entityType,
                entityId,
                dataOrigin != null ? dataOrigin : DataOrigin.LIVE_DATA,
                summary,
                Instant.now(),
                payload
        );

        List<SseEmitter> list = emittersByStadium.get(stadiumId);
        if (list == null || list.isEmpty()) {
            return event;
        }
        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event()
                        .id(eventId)
                        .name(eventType)
                        .data(event));
            } catch (Exception ex) {
                log.debug("Removing disconnected operations SSE emitter for stadium {}", stadiumId);
                removeEmitter(stadiumId, emitter);
            }
        }
        return event;
    }

    public int getActiveSubscriberCount(UUID stadiumId) {
        List<SseEmitter> list = emittersByStadium.get(stadiumId);
        return list == null ? 0 : list.size();
    }

    private void removeEmitter(UUID stadiumId, SseEmitter emitter) {
        List<SseEmitter> list = emittersByStadium.get(stadiumId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emittersByStadium.remove(stadiumId);
            }
        }
    }
}
