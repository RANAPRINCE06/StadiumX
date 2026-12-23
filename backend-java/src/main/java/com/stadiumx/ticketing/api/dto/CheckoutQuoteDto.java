package com.stadiumx.ticketing.api.dto;

import java.util.List;
import java.util.UUID;

public record CheckoutQuoteDto(
        UUID stadiumId,
        String stadiumCode,
        String venueName,
        String eventId,
        String currency,
        long subtotalCents,
        long taxCents,
        long feeCents,
        long totalCents,
        int taxRateBps,
        boolean paymentApiConfigured,
        List<SeatPriceLineItem> lineItems
) {
    public record SeatPriceLineItem(
            UUID officialSeatId,
            String officialSeatCode,
            String sectionCode,
            String rowCode,
            String seatNumber,
            String tier,
            long unitPriceCents,
            String pricingSource
    ) {
    }
}
