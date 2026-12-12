package com.stadiumx.ticketing.internal;

import com.stadiumx.ticketing.api.TicketingProviderGateway;
import com.stadiumx.ticketing.api.dto.ProviderAvailabilityResult;
import com.stadiumx.ticketing.api.dto.ProviderConnectionStatus;
import com.stadiumx.ticketing.api.dto.ProviderSeatSnapshot;
import java.net.SocketTimeoutException;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeoutException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class ResilientTicketingProviderEvaluator {

    private static final Set<String> VALID_AVAILABILITY_STATUSES = Set.of(
            "AVAILABLE", "HELD", "BOOKED", "BLOCKED", "UNKNOWN"
    );

    private final Clock clock;

    @Autowired
    public ResilientTicketingProviderEvaluator() {
        this(Clock.systemUTC());
    }

    public ResilientTicketingProviderEvaluator(Clock clock) {
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public record EvaluatedAvailability(
            String providerCode,
            ProviderConnectionStatus status,
            List<ProviderSeatSnapshot> validSeats,
            Instant fetchedAt,
            int freshnessTtlSeconds,
            boolean bookable,
            String errorCode,
            String errorMessage
    ) {
    }

    public EvaluatedAvailability evaluate(TicketingProviderGateway gateway, UUID stadiumId, String eventId) {
        if (gateway == null) {
            return new EvaluatedAvailability(
                    UnconfiguredTicketingProviderGateway.PROVIDER_CODE,
                    ProviderConnectionStatus.UNCONFIGURED,
                    List.of(),
                    null,
                    0,
                    false,
                    "PROVIDER_UNCONFIGURED",
                    "No ticketing provider adapter registered."
            );
        }

        ProviderAvailabilityResult raw;
        try {
            raw = gateway.fetchAvailability(stadiumId, eventId);
        } catch (Exception ex) {
            if (isTimeoutException(ex)) {
                return new EvaluatedAvailability(
                        gateway.getProviderCode(),
                        ProviderConnectionStatus.TIMEOUT,
                        List.of(),
                        Instant.now(clock),
                        0,
                        false,
                        "PROVIDER_TIMEOUT",
                        "Ticketing provider request timed out: " + safeMessage(ex)
                );
            }
            return new EvaluatedAvailability(
                    gateway.getProviderCode(),
                    ProviderConnectionStatus.UNAVAILABLE,
                    List.of(),
                    Instant.now(clock),
                    0,
                    false,
                    "PROVIDER_UNAVAILABLE",
                    "Ticketing provider is currently unavailable: " + safeMessage(ex)
            );
        }

        if (raw == null || raw.status() == null) {
            return new EvaluatedAvailability(
                    gateway.getProviderCode(),
                    ProviderConnectionStatus.MALFORMED,
                    List.of(),
                    Instant.now(clock),
                    0,
                    false,
                    "PROVIDER_MALFORMED_RESPONSE",
                    "Ticketing provider returned a null availability payload."
            );
        }

        if (raw.status() != ProviderConnectionStatus.CONNECTED) {
            return new EvaluatedAvailability(
                    raw.providerCode() != null ? raw.providerCode() : gateway.getProviderCode(),
                    raw.status(),
                    List.of(),
                    raw.fetchedAt(),
                    Math.max(0, raw.freshnessTtlSeconds()),
                    false,
                    raw.errorCode(),
                    raw.errorMessage()
            );
        }

        if (raw.seats() == null || raw.fetchedAt() == null || raw.freshnessTtlSeconds() <= 0) {
            return new EvaluatedAvailability(
                    gateway.getProviderCode(),
                    ProviderConnectionStatus.MALFORMED,
                    List.of(),
                    raw.fetchedAt(),
                    Math.max(0, raw.freshnessTtlSeconds()),
                    false,
                    "PROVIDER_MALFORMED_RESPONSE",
                    "Connected provider response is missing seat array, timestamp, or valid TTL."
            );
        }

        for (ProviderSeatSnapshot snapshot : raw.seats()) {
            if (snapshot == null || snapshot.officialSeatCode() == null || snapshot.officialSeatCode().isBlank()) {
                return new EvaluatedAvailability(
                        gateway.getProviderCode(),
                        ProviderConnectionStatus.MALFORMED,
                        List.of(),
                        raw.fetchedAt(),
                        raw.freshnessTtlSeconds(),
                        false,
                        "PROVIDER_MALFORMED_SEAT",
                        "Provider seat payload contained an empty officialSeatCode."
                );
            }
            String upperCode = snapshot.officialSeatCode().trim().toUpperCase(Locale.ROOT);
            if (upperCode.startsWith("PREVIEW-") || upperCode.startsWith("ESTIMATED-") || upperCode.startsWith("VISUAL-")) {
                return new EvaluatedAvailability(
                        gateway.getProviderCode(),
                        ProviderConnectionStatus.MALFORMED,
                        List.of(),
                        raw.fetchedAt(),
                        raw.freshnessTtlSeconds(),
                        false,
                        "PROVIDER_PREVIEW_SEAT_REJECTED",
                        "Provider attempted to supply a non-official preview seat identifier."
                );
            }
            String avail = snapshot.availabilityStatus() == null
                    ? ""
                    : snapshot.availabilityStatus().trim().toUpperCase(Locale.ROOT);
            if (!VALID_AVAILABILITY_STATUSES.contains(avail)) {
                return new EvaluatedAvailability(
                        gateway.getProviderCode(),
                        ProviderConnectionStatus.MALFORMED,
                        List.of(),
                        raw.fetchedAt(),
                        raw.freshnessTtlSeconds(),
                        false,
                        "PROVIDER_INVALID_AVAILABILITY_STATUS",
                        "Unrecognized availability status from provider: " + snapshot.availabilityStatus()
                );
            }
        }

        Instant expiresAt = raw.fetchedAt().plusSeconds(raw.freshnessTtlSeconds());
        if (expiresAt.isBefore(Instant.now(clock))) {
            return new EvaluatedAvailability(
                    gateway.getProviderCode(),
                    ProviderConnectionStatus.STALE,
                    List.of(),
                    raw.fetchedAt(),
                    raw.freshnessTtlSeconds(),
                    false,
                    "PROVIDER_STALE_AVAILABILITY",
                    "Ticketing provider availability payload exceeded freshness TTL ("
                            + raw.freshnessTtlSeconds() + "s)."
            );
        }

        boolean hasBookableSeats = raw.seats().stream()
                .anyMatch(s -> "AVAILABLE".equalsIgnoreCase(s.availabilityStatus()));

        return new EvaluatedAvailability(
                gateway.getProviderCode(),
                ProviderConnectionStatus.CONNECTED,
                List.copyOf(raw.seats()),
                raw.fetchedAt(),
                raw.freshnessTtlSeconds(),
                hasBookableSeats,
                null,
                null
        );
    }

    private static boolean isTimeoutException(Throwable t) {
        Throwable cursor = t;
        while (cursor != null) {
            if (cursor instanceof TimeoutException || cursor instanceof SocketTimeoutException) {
                return true;
            }
            String msg = cursor.getMessage();
            if (msg != null && msg.toLowerCase(Locale.ROOT).contains("timed out")) {
                return true;
            }
            cursor = cursor.getCause();
        }
        return false;
    }

    private static String safeMessage(Throwable t) {
        return t.getMessage() != null && !t.getMessage().isBlank()
                ? t.getMessage()
                : t.getClass().getSimpleName();
    }
}
