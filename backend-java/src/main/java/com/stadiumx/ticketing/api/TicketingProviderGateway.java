package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.ProviderAvailabilityResult;
import com.stadiumx.ticketing.api.dto.ProviderHealthResult;
import java.util.UUID;

public interface TicketingProviderGateway {

    String getProviderCode();

    String getDisplayName();

    String getAdapterType();

    ProviderHealthResult checkHealth();

    ProviderAvailabilityResult fetchAvailability(UUID stadiumId, String eventId);
}
