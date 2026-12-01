package com.stadiumx.navigation.internal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Immutable parsed view of node/edge JSONB accessibility attributes.
 */
public record NavigationEdgeAttributes(
        boolean stairs,
        boolean elevator,
        boolean escalator,
        boolean ramp,
        boolean wheelchairExplicitlyDisabled,
        boolean stepFreeExplicitlyFalse
) {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    public static final NavigationEdgeAttributes EMPTY =
            new NavigationEdgeAttributes(false, false, false, false, false, false);

    public static NavigationEdgeAttributes parse(String json) {
        if (json == null || json.isBlank() || "{}".equals(json.trim())) {
            return EMPTY;
        }
        try {
            JsonNode root = MAPPER.readTree(json);
            if (!root.isObject()) {
                return EMPTY;
            }
            boolean stairs = root.path("stairs").asBoolean(false);
            boolean elevator = root.path("elevator").asBoolean(false);
            boolean escalator = root.path("escalator").asBoolean(false);
            boolean ramp = root.path("ramp").asBoolean(false);

            boolean wcDisabled = root.has("wheelchair_accessible") && !root.path("wheelchair_accessible").asBoolean(true);
            boolean stepFreeFalse = (root.has("step_free") && !root.path("step_free").asBoolean(true))
                    || (root.has("aisle_step_free") && !root.path("aisle_step_free").asBoolean(true));

            return new NavigationEdgeAttributes(stairs, elevator, escalator, ramp, wcDisabled, stepFreeFalse);
        } catch (Exception ex) {
            String lower = json.toLowerCase().replaceAll("\\s+", "");
            boolean stairs = lower.contains("\"stairs\":true");
            boolean elevator = lower.contains("\"elevator\":true");
            boolean escalator = lower.contains("\"escalator\":true");
            boolean ramp = lower.contains("\"ramp\":true");
            boolean wcDisabled = lower.contains("\"wheelchair_accessible\":false");
            boolean stepFreeFalse = lower.contains("\"step_free\":false") || lower.contains("\"aisle_step_free\":false");
            return new NavigationEdgeAttributes(stairs, elevator, escalator, ramp, wcDisabled, stepFreeFalse);
        }
    }
}
