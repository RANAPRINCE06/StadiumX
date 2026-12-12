package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.StadiumBookingReadinessDto;
import com.stadiumx.ticketing.api.dto.TicketingProviderStatusDto;
import java.util.List;
import java.util.UUID;

public interface TicketingReadinessService {

    StadiumBookingReadinessDto getPublicBookingReadiness(UUID stadiumId, String eventId);

    StadiumBookingReadinessDto getOperatorBookingReadiness(UUID stadiumId, String eventId);

    List<TicketingProviderStatusDto> getProviderStatuses();

    TicketingProviderStatusDto evaluateAndCheckProvider(String providerCode, UUID stadiumId, String eventId);
}
