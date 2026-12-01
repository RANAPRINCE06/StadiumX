package com.stadiumx.navigation.internal;

import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.navigation.api.dto.RoutePreferences;
import com.stadiumx.navigation.api.dto.TravelMode;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Enforces server-side authorization invariants for simulation previews, privileged travel modes
 * (STAFF_ONLY, EMERGENCY), cache invalidation, and cached route ownership.
 * Never trusts client-supplied roles or user identifiers.
 */
@Component
public class NavigationAuthorizationService {

    private static final Set<String> SIMULATION_AND_CACHE_ROLES = Set.of("ROLE_COMMAND_ADMIN", "ROLE_STAFF");
    private static final Set<String> PRIVILEGED_ROUTE_ROLES = Set.of("ROLE_COMMAND_ADMIN", "ROLE_STAFF", "ROLE_INCIDENT_RESPONDER");

    private final NavigationAuditLogger auditLogger;
    private final NavigationMetrics metrics;

    public NavigationAuthorizationService() {
        this(new NavigationAuditLogger(), new NavigationMetrics());
    }

    @Autowired
    public NavigationAuthorizationService(NavigationAuditLogger auditLogger, NavigationMetrics metrics) {
        this.auditLogger = auditLogger;
        this.metrics = metrics;
    }

    public CallerIdentity currentCaller() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            return new CallerIdentity(null, Set.of());
        }
        Set<String> authorities = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toUnmodifiableSet());
        return new CallerIdentity(auth.getName(), authorities);
    }

    public CallerIdentity authorizeRouteCalculation(UUID stadiumId, RoutePreferences prefs) {
        CallerIdentity caller = currentCaller();

        if (prefs.simulationMode()) {
            enforceAnyRole(
                    caller,
                    SIMULATION_AND_CACHE_ROLES,
                    stadiumId,
                    "UNAUTHORIZED_SIMULATION_ATTEMPT",
                    "Authentication required for simulation navigation mode",
                    "COMMAND_ADMIN or STAFF role required to access unverified/draft simulation routing"
            );
            auditLogger.logEvent(
                    "SIMULATION_ROUTE_CALCULATION",
                    caller.uid(),
                    caller.rolesSummary(),
                    stadiumId,
                    "travelMode=" + prefs.travelMode() + ", algorithm=" + prefs.algorithm()
            );
        }

        if (prefs.travelMode() == TravelMode.STAFF_ONLY) {
            enforceAnyRole(
                    caller,
                    PRIVILEGED_ROUTE_ROLES,
                    stadiumId,
                    "UNAUTHORIZED_STAFF_ROUTE_ATTEMPT",
                    "Authentication required for STAFF_ONLY routing",
                    "STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN role required for STAFF_ONLY routing"
            );
            auditLogger.logEvent(
                    "STAFF_ONLY_ROUTE_CALCULATION",
                    caller.uid(),
                    caller.rolesSummary(),
                    stadiumId,
                    "simulation=" + prefs.simulationMode()
            );
        } else if (prefs.travelMode() == TravelMode.EMERGENCY) {
            enforceAnyRole(
                    caller,
                    PRIVILEGED_ROUTE_ROLES,
                    stadiumId,
                    "UNAUTHORIZED_EMERGENCY_ROUTE_ATTEMPT",
                    "Authentication required for EMERGENCY routing policy",
                    "Authorized operator role required for EMERGENCY routing"
            );
            auditLogger.logEvent(
                    "EMERGENCY_ROUTE_CALCULATION",
                    caller.uid(),
                    caller.rolesSummary(),
                    stadiumId,
                    "simulation=" + prefs.simulationMode()
            );
        }

        return caller;
    }

    public CallerIdentity authorizeSimulationPreview(UUID stadiumId) {
        CallerIdentity caller = currentCaller();
        enforceAnyRole(
                caller,
                SIMULATION_AND_CACHE_ROLES,
                stadiumId,
                "UNAUTHORIZED_SIMULATION_PREVIEW_ATTEMPT",
                "Authentication required for simulation route preview",
                "COMMAND_ADMIN or STAFF role required for simulation route preview"
        );
        auditLogger.logEvent("SIMULATION_ROUTE_PREVIEW", caller.uid(), caller.rolesSummary(), stadiumId, "preview=true");
        return caller;
    }

    public void authorizeCacheInvalidation(UUID stadiumId) {
        CallerIdentity caller = currentCaller();
        enforceAnyRole(
                caller,
                SIMULATION_AND_CACHE_ROLES,
                stadiumId,
                "UNAUTHORIZED_CACHE_INVALIDATION_ATTEMPT",
                "Authentication required to invalidate navigation graph cache",
                "COMMAND_ADMIN or STAFF role required to invalidate navigation graph cache"
        );
        auditLogger.logEvent("GRAPH_CACHE_INVALIDATION", caller.uid(), caller.rolesSummary(), stadiumId, "manual=true");
    }

    public void authorizeCachedRouteAccess(UUID stadiumId, UUID routeId, String ownerUid, boolean privileged) {
        CallerIdentity caller = currentCaller();
        if (!caller.isAuthenticated()) {
            metrics.recordUnauthorizedAttempt();
            auditLogger.logEvent("UNAUTHORIZED_ROUTE_RETRIEVAL", null, "NONE", stadiumId, "routeId=" + routeId);
            throw new UnauthorizedException("Authentication required to retrieve cached route");
        }

        boolean isAdmin = caller.hasAnyRole(Set.of("ROLE_COMMAND_ADMIN"));

        if (privileged && !caller.hasAnyRole(PRIVILEGED_ROUTE_ROLES)) {
            metrics.recordUnauthorizedAttempt();
            auditLogger.logEvent("UNAUTHORIZED_PRIVILEGED_ROUTE_RETRIEVAL", caller.uid(), caller.rolesSummary(), stadiumId, "routeId=" + routeId);
            throw new AccessDeniedException("Insufficient privileges to view privileged/simulation route");
        }

        if (ownerUid == null || (!ownerUid.equals(caller.uid()) && !isAdmin)) {
            metrics.recordUnauthorizedAttempt();
            auditLogger.logEvent("UNAUTHORIZED_CROSS_USER_ROUTE_RETRIEVAL", caller.uid(), caller.rolesSummary(), stadiumId,
                    "routeId=" + routeId + ", ownerUid=" + ownerUid);
            throw new AccessDeniedException("Access denied: route belongs to another user");
        }

        if (isAdmin && !ownerUid.equals(caller.uid())) {
            auditLogger.logEvent("ADMIN_ROUTE_INSPECTION", caller.uid(), caller.rolesSummary(), stadiumId,
                    "routeId=" + routeId + ", ownerUid=" + ownerUid);
        }
    }

    private void enforceAnyRole(
            CallerIdentity caller,
            Set<String> requiredRoles,
            UUID stadiumId,
            String auditAction,
            String unauthenticatedMessage,
            String forbiddenMessage
    ) {
        if (!caller.isAuthenticated()) {
            metrics.recordUnauthorizedAttempt();
            auditLogger.logEvent(auditAction, null, "NONE", stadiumId, "unauthenticated");
            throw new UnauthorizedException(unauthenticatedMessage);
        }
        if (!caller.hasAnyRole(requiredRoles)) {
            metrics.recordUnauthorizedAttempt();
            auditLogger.logEvent(auditAction, caller.uid(), caller.rolesSummary(), stadiumId, "forbidden");
            throw new AccessDeniedException(forbiddenMessage);
        }
    }

    public record CallerIdentity(String uid, Set<String> authorities) {
        public boolean isAuthenticated() {
            return uid != null && !uid.isBlank();
        }

        public boolean hasAnyRole(Set<String> allowedRoles) {
            return authorities.stream().anyMatch(allowedRoles::contains);
        }

        public String rolesSummary() {
            return authorities.isEmpty() ? "NONE" : String.join(",", authorities);
        }
    }
}
