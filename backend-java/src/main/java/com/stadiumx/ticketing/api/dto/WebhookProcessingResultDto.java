package com.stadiumx.ticketing.api.dto;

public record WebhookProcessingResultDto(
        boolean received,
        boolean duplicate,
        String providerEventId,
        String eventType,
        String processingOutcome
) {
}
