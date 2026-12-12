package com.stadiumx.ticketing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.ticketing.api.TicketingProviderGateway;
import com.stadiumx.ticketing.api.dto.ProviderAvailabilityResult;
import com.stadiumx.ticketing.api.dto.ProviderConnectionStatus;
import com.stadiumx.ticketing.api.dto.ProviderHealthResult;
import com.stadiumx.ticketing.api.dto.ProviderSeatSnapshot;
import com.stadiumx.ticketing.api.dto.RegisterOfficialSeatCommand;
import com.stadiumx.ticketing.infrastructure.persistence.OfficialSeatInventoryRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
import com.stadiumx.ticketing.internal.OfficialSeatInventoryServiceImpl;
import com.stadiumx.ticketing.internal.ResilientTicketingProviderEvaluator;
import com.stadiumx.ticketing.internal.ResilientTicketingProviderEvaluator.EvaluatedAvailability;
import com.stadiumx.ticketing.internal.UnconfiguredTicketingProviderGateway;
import java.net.SocketTimeoutException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class OfficialSeatInventoryAndProviderTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-12T12:00:00Z");
    private final Clock fixedClock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    @Test
    @DisplayName("Rejects PREVIEW-* and ESTIMATED-* identifiers from official seat inventory")
    void rejectsPreviewSeatIdentifiers() {
        OfficialSeatInventoryRepository repo = mock(OfficialSeatInventoryRepository.class);
        OfficialSeatInventoryServiceImpl service = new OfficialSeatInventoryServiceImpl(repo, fixedClock);
        UUID stadiumId = UUID.randomUUID();
        UUID sectionId = UUID.randomUUID();

        assertThrows(
                BusinessValidationException.class,
                () -> service.registerPendingSeatsFromOnboarding(
                        stadiumId,
                        "staff-1",
                        List.of(new RegisterOfficialSeatCommand(
                                sectionId, "EAST", "A", "12",
                                "PREVIEW-NMS-AHM-LOWER-EAST-A12",
                                sectionId, "SEATING_SECTION", null, null, "Test"
                        ))
                )
        );

        assertThrows(
                BusinessValidationException.class,
                () -> service.registerPendingSeatsFromOnboarding(
                        stadiumId,
                        "staff-1",
                        List.of(new RegisterOfficialSeatCommand(
                                sectionId, "EAST", "A", "12",
                                "ESTIMATED-EAST-R1-S12",
                                sectionId, "SEATING_SECTION", null, null, "Test"
                        ))
                )
        );
    }

    @Test
    @DisplayName("Registers valid official seats in non-public PENDING_VERIFICATION provenance")
    void registersSeatsInPendingVerification() {
        OfficialSeatInventoryRepository repo = mock(OfficialSeatInventoryRepository.class);
        when(repo.existsByStadiumIdAndOfficialSeatCodeIgnoreCase(any(), any())).thenReturn(false);
        when(repo.saveAll(any())).thenAnswer(invocation -> {
            List<OfficialSeatInventoryEntity> saved = invocation.getArgument(0);
            for (OfficialSeatInventoryEntity entity : saved) {
                if (entity.getId() == null) {
                    entity.setId(UUID.randomUUID());
                }
            }
            return saved;
        });

        OfficialSeatInventoryServiceImpl service = new OfficialSeatInventoryServiceImpl(repo, fixedClock);
        UUID stadiumId = UUID.randomUUID();
        UUID sectionId = UUID.randomUUID();

        List<UUID> ids = service.registerPendingSeatsFromOnboarding(
                stadiumId,
                "staff-user",
                List.of(new RegisterOfficialSeatCommand(
                        sectionId, "BLK-E1", "R1", "101",
                        "VER-E1-R1-101",
                        sectionId, "SEATING_SECTION", "EXT-TKT", "EXT-101", "Surveyed Seat Export"
                ))
        );

        assertEquals(1, ids.size());
    }

    @Test
    @DisplayName("Evaluates unconfigured, unavailable, timeout, stale, and malformed provider responses safely")
    void evaluatesProviderFailureModesWithoutEnablingCheckout() {
        ResilientTicketingProviderEvaluator evaluator = new ResilientTicketingProviderEvaluator(fixedClock);
        UUID stadiumId = UUID.randomUUID();

        // 1. Unconfigured
        EvaluatedAvailability unconfigured = evaluator.evaluate(
                new UnconfiguredTicketingProviderGateway(), stadiumId, "EVT-1"
        );
        assertEquals(ProviderConnectionStatus.UNCONFIGURED, unconfigured.status());
        assertFalse(unconfigured.bookable());

        // 2. Timeout exception
        TicketingProviderGateway timeoutGateway = stubGateway("EXT_TIMEOUT", () -> {
            throw new RuntimeException(new SocketTimeoutException("read timed out"));
        });
        EvaluatedAvailability timeout = evaluator.evaluate(timeoutGateway, stadiumId, "EVT-1");
        assertEquals(ProviderConnectionStatus.TIMEOUT, timeout.status());
        assertFalse(timeout.bookable());

        // 3. Generic unavailable exception
        TicketingProviderGateway downGateway = stubGateway("EXT_DOWN", () -> {
            throw new IllegalStateException("Connection refused");
        });
        EvaluatedAvailability down = evaluator.evaluate(downGateway, stadiumId, "EVT-1");
        assertEquals(ProviderConnectionStatus.UNAVAILABLE, down.status());
        assertFalse(down.bookable());

        // 4. Stale availability payload (fetched 600s ago with 300s TTL)
        TicketingProviderGateway staleGateway = stubGateway("EXT_STALE", () ->
                new ProviderAvailabilityResult(
                        "EXT_STALE",
                        ProviderConnectionStatus.CONNECTED,
                        List.of(new ProviderSeatSnapshot("VER-E1-R1-101", "EXT-101", "AVAILABLE")),
                        FIXED_NOW.minusSeconds(600),
                        300,
                        null,
                        null
                )
        );
        EvaluatedAvailability stale = evaluator.evaluate(staleGateway, stadiumId, "EVT-1");
        assertEquals(ProviderConnectionStatus.STALE, stale.status());
        assertFalse(stale.bookable());

        // 5. Malformed response containing preview seat identifier
        TicketingProviderGateway malformedGateway = stubGateway("EXT_MALFORMED", () ->
                new ProviderAvailabilityResult(
                        "EXT_MALFORMED",
                        ProviderConnectionStatus.CONNECTED,
                        List.of(new ProviderSeatSnapshot("PREVIEW-NMS-1", "EXT-1", "AVAILABLE")),
                        FIXED_NOW,
                        300,
                        null,
                        null
                )
        );
        EvaluatedAvailability malformed = evaluator.evaluate(malformedGateway, stadiumId, "EVT-1");
        assertEquals(ProviderConnectionStatus.MALFORMED, malformed.status());
        assertFalse(malformed.bookable());

        // 6. Fresh CONNECTED payload with AVAILABLE seat is the only case returning bookable = true
        TicketingProviderGateway healthyGateway = stubGateway("EXT_LIVE", () ->
                new ProviderAvailabilityResult(
                        "EXT_LIVE",
                        ProviderConnectionStatus.CONNECTED,
                        List.of(new ProviderSeatSnapshot("VER-E1-R1-101", "EXT-101", "AVAILABLE")),
                        FIXED_NOW.minusSeconds(30),
                        300,
                        null,
                        null
                )
        );
        EvaluatedAvailability healthy = evaluator.evaluate(healthyGateway, stadiumId, "EVT-1");
        assertEquals(ProviderConnectionStatus.CONNECTED, healthy.status());
        assertTrue(healthy.bookable());
        assertEquals(1, healthy.validSeats().size());
    }

    private static TicketingProviderGateway stubGateway(
            String code,
            java.util.function.Supplier<ProviderAvailabilityResult> fetcher
    ) {
        return new TicketingProviderGateway() {
            @Override
            public String getProviderCode() {
                return code;
            }

            @Override
            public String getDisplayName() {
                return code;
            }

            @Override
            public String getAdapterType() {
                return "STUB";
            }

            @Override
            public ProviderHealthResult checkHealth() {
                return new ProviderHealthResult(code, ProviderConnectionStatus.CONNECTED, "ok", FIXED_NOW, 1);
            }

            @Override
            public ProviderAvailabilityResult fetchAvailability(UUID stadiumId, String eventId) {
                return fetcher.get();
            }
        };
    }
}
