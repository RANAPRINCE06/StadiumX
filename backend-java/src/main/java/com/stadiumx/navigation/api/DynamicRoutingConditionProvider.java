package com.stadiumx.navigation.api;

import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Optional SPI allowing operational modules (e.g., Phase 8 crowd flow & emergency management)
 * to feed real-time congestion penalties, temporary gate closures, and restricted zones into
 * the JGraphT routing engine without creating circular module dependencies.
 */
public interface DynamicRoutingConditionProvider {

    DynamicEdgeConditionSnapshot getActiveConditions(UUID stadiumId);

    record DynamicEdgeConditionSnapshot(
            UUID stadiumId,
            Map<String, String> zoneDensityByCode,
            Set<String> closedGateCodes,
            Set<String> restrictedZoneCodes,
            String dataOrigin,
            Instant updatedAt
    ) {
        public static DynamicEdgeConditionSnapshot empty(UUID stadiumId) {
            return new DynamicEdgeConditionSnapshot(
                    stadiumId,
                    Map.of(),
                    Set.of(),
                    Set.of(),
                    "UNAVAILABLE_DATA",
                    null
            );
        }

        public boolean hasActiveConditions() {
            return (zoneDensityByCode != null && !zoneDensityByCode.isEmpty())
                    || (closedGateCodes != null && !closedGateCodes.isEmpty())
                    || (restrictedZoneCodes != null && !restrictedZoneCodes.isEmpty());
        }
    }
}
