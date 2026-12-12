package com.stadiumx.ticketing.internal;

import com.stadiumx.ticketing.api.TicketingProviderGateway;
import com.stadiumx.ticketing.api.dto.ProviderAvailabilityResult;
import com.stadiumx.ticketing.api.dto.ProviderConnectionStatus;
import com.stadiumx.ticketing.api.dto.ProviderHealthResult;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class UnconfiguredTicketingProviderGateway implements TicketingProviderGateway {

    public static final String PROVIDER_CODE = "UNCONFIGURED_DEFAULT";

    @Override
    public String getProviderCode() {
        return PROVIDER_CODE;
    }

    @Override
    public String getDisplayName() {
        return "Official Ticketing Provider (Not Configured)";
    }

    @Override
    public String getAdapterType() {
        return "NONE";
    }

    @Override
    public ProviderHealthResult checkHealth() {
        return new ProviderHealthResult(
                PROVIDER_CODE,
                ProviderConnectionStatus.UNCONFIGURED,
                "No live ticketing provider endpoint or credentials are configured.",
                Instant.now(),
                0L
        );
    }

    @Override
    public ProviderAvailabilityResult fetchAvailability(UUID stadiumId, String eventId) {
        return new ProviderAvailabilityResult(
                PROVIDER_CODE,
                ProviderConnectionStatus.UNCONFIGURED,
                List.of(),
                Instant.now(),
                0,
                "PROVIDER_UNCONFIGURED",
                "Official ticketing provider integration is not configured; checkout remains disabled."
        );
    }
}
