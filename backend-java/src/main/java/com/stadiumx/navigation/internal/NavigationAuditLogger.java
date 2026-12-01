package com.stadiumx.navigation.internal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Structured audit logger for privileged navigation operations (simulation previews,
 * staff/emergency routes, graph cache invalidations, and unauthorized access attempts).
 */
@Component
public class NavigationAuditLogger {

    private static final Logger auditLog = LoggerFactory.getLogger("com.stadiumx.audit.navigation");
    private static final int MAX_RETAINED_AUDIT_EVENTS = 1000;

    private final List<NavigationAuditEvent> recentEvents = new CopyOnWriteArrayList<>();

    public void logEvent(String action, String actorUid, String roles, UUID stadiumId, String details) {
        Instant now = Instant.now();
        String safeActor = actorUid != null ? actorUid : "ANONYMOUS";
        String safeRoles = roles != null ? roles : "NONE";

        auditLog.info("[NAVIGATION_AUDIT] action={} actorUid={} roles={} stadiumId={} timestamp={} details={}",
                action, safeActor, safeRoles, stadiumId, now, details);

        recentEvents.add(new NavigationAuditEvent(action, safeActor, safeRoles, stadiumId, details, now));
        if (recentEvents.size() > MAX_RETAINED_AUDIT_EVENTS) {
            recentEvents.remove(0);
        }
    }

    public List<NavigationAuditEvent> getRecentEvents() {
        return List.copyOf(recentEvents);
    }

    public record NavigationAuditEvent(
            String action,
            String actorUid,
            String roles,
            UUID stadiumId,
            String details,
            Instant timestamp
    ) {
    }
}
