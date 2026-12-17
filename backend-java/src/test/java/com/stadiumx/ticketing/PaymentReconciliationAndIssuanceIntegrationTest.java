package com.stadiumx.ticketing;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.ticketing.api.PaymentProviderGateway;
import com.stadiumx.ticketing.infrastructure.persistence.CustomerTicketRepository;
import com.stadiumx.ticketing.infrastructure.persistence.OfficialSeatInventoryRepository;
import com.stadiumx.ticketing.infrastructure.persistence.PaymentReconciliationRepository;
import com.stadiumx.ticketing.infrastructure.persistence.TicketIssuanceRecordRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
import com.stadiumx.ticketing.internal.StripePaymentProviderGateway;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PaymentReconciliationAndIssuanceIntegrationTest {

    static final String TEST_WEBHOOK_SECRET = "whsec_stadiumx_test_integration_999";

    @TestConfiguration
    static class TestPaymentGatewayConfig {
        @Bean
        @Primary
        PaymentProviderGateway testPaymentProviderGateway(ObjectMapper objectMapper) {
            StripePaymentProviderGateway realVerifier = new StripePaymentProviderGateway(
                    objectMapper,
                    "sk_test_real_integration_999",
                    TEST_WEBHOOK_SECRET,
                    Clock.systemUTC()
            );
            AtomicInteger intentSeq = new AtomicInteger(100);
            Map<String, PaymentProviderGateway.ProviderPaymentIntentResult> store = new ConcurrentHashMap<>();

            return new PaymentProviderGateway() {
                @Override
                public boolean isPaymentApiConfigured() {
                    return true;
                }

                @Override
                public boolean isWebhookVerificationConfigured() {
                    return true;
                }

                @Override
                public ProviderPaymentIntentResult createPaymentIntent(CreateProviderIntentCommand command) {
                    String pi = "pi_test_" + intentSeq.incrementAndGet() + "_" + command.checkoutReference();
                    ProviderPaymentIntentResult result = new ProviderPaymentIntentResult(
                            pi,
                            pi + "_secret_public",
                            "requires_payment_method",
                            command.amountCents(),
                            command.currency().toLowerCase(),
                            Map.of(
                                    "checkoutId", command.checkoutId().toString(),
                                    "checkoutReference", command.checkoutReference(),
                                    "ownerUserId", command.ownerUserId().toString(),
                                    "ownerFirebaseUid", command.ownerFirebaseUid()
                            ),
                            null,
                            null
                    );
                    store.put(pi, result);
                    return result;
                }

                @Override
                public ProviderPaymentIntentResult retrievePaymentIntent(String paymentIntentId) {
                    return store.getOrDefault(
                            paymentIntentId,
                            new ProviderPaymentIntentResult(
                                    paymentIntentId,
                                    null,
                                    "requires_payment_method",
                                    0L,
                                    "usd",
                                    Map.of(),
                                    null,
                                    null
                            )
                    );
                }

                @Override
                public VerifiedWebhookEvent verifyAndParseWebhook(String rawPayload, String signatureHeader) {
                    return realVerifier.verifyAndParseWebhook(rawPayload, signatureHeader);
                }
            };
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StadiumRepository stadiumRepository;

    @Autowired
    private StadiumLevelRepository levelRepository;

    @Autowired
    private SeatingSectionRepository sectionRepository;

    @Autowired
    private OfficialSeatInventoryRepository officialSeatRepository;

    @Autowired
    private CustomerTicketRepository customerTicketRepository;

    @Autowired
    private PaymentReconciliationRepository reconciliationRepository;

    @Autowired
    private TicketIssuanceRecordRepository issuanceRecordRepository;

    private UserEntity userA;
    private UserEntity userB;
    private StadiumEntity stadium;
    private UUID sectionId;

    private final String uidA = "pay-user-a-" + UUID.randomUUID().toString().substring(0, 6);
    private final String uidB = "pay-user-b-" + UUID.randomUUID().toString().substring(0, 6);

    @BeforeEach
    void setUp() {
        userA = ensureUser(uidA, UserRole.FAN);
        userB = ensureUser(uidB, UserRole.FAN);

        String code = "PAY-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        StadiumEntity entity = new StadiumEntity(
                code,
                "Payment Issuance Test Stadium",
                "Ahmedabad",
                "India",
                55000,
                null,
                null,
                null,
                "1.5.6"
        );
        entity.setSlug("pay-test-" + UUID.randomUUID().toString().substring(0, 8));
        stadium = stadiumRepository.save(entity);

        var level = levelRepository.save(new com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity(
                stadium.getId(), 1, "Lower Bowl", BigDecimal.ZERO
        ));
        SeatingSectionEntity section = sectionRepository.save(new SeatingSectionEntity(
                stadium.getId(), level.getId(), "SEC-A", "Section A", "CAT1", 200, null, null, "ACTIVE", "PUBLISHED"
        ));
        sectionId = section.getId();
    }

    @Test
    @DisplayName("Rejects missing/unverified inventory and invalid webhook signatures without issuing tickets")
    void rejectsUnverifiedInventoryAndInvalidWebhookSignatures() throws Exception {
        OfficialSeatInventoryEntity unverifiedSeat = saveSeat("SEC-A", "R1", "1", "OFF-UNVER-1", "PENDING_VERIFICATION", "AVAILABLE");
        OfficialSeatInventoryEntity bookedSeat = saveSeat("SEC-A", "R1", "2", "OFF-BOOKED-2", "PUBLISHED", "BOOKED");

        // Unauthenticated checkout rejected
        mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        // Pending verification seat rejected cleanly (422)
        mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + uidA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(checkoutBody("CHK-UNVER", stadium.getId(), "evt-1", unverifiedSeat.getId(), 15000)))
                .andExpect(status().isUnprocessableEntity());

        // Already BOOKED seat rejected cleanly (422)
        mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + uidA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(checkoutBody("CHK-BOOKED", stadium.getId(), "evt-1", bookedSeat.getId(), 15000)))
                .andExpect(status().isUnprocessableEntity());

        // Nonexistent seat UUID rejected cleanly (422)
        mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + uidA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(checkoutBody("CHK-MISSING", stadium.getId(), "evt-1", UUID.randomUUID(), 15000)))
                .andExpect(status().isUnprocessableEntity());

        // Invalid Stripe-Signature webhook rejected (400)
        String rawPayload = signedEventJson("evt_bad_sig", "payment_intent.succeeded", "pi_missing", "succeeded", 15000, userA.getId(), "CHK-1");
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", "t=" + Instant.now().getEpochSecond() + ",v1=invalid_hmac")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(rawPayload))
                .andExpect(status().isBadRequest());

        assertEquals(0, customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(userA.getId()).size());
    }

    @Test
    @DisplayName("Full lifecycle: checkout idempotency, pending state, signed confirmation, duplicate webhook immunity, wallet DTO secret protection, and cross-user isolation")
    void fullPaymentConfirmationAndIdempotentTicketIssuanceLifecycle() throws Exception {
        OfficialSeatInventoryEntity seat = saveSeat("SEC-A", "B", "10", "OFF-SEC-A-B10", "PUBLISHED", "AVAILABLE");
        String checkoutRef = "CHK-IDEM-" + UUID.randomUUID().toString().substring(0, 8);
        String body = checkoutBody(checkoutRef, stadium.getId(), "evt_test_match", seat.getId(), 15000);

        // 1. Initiate checkout -> PENDING, zero tickets issued
        MvcResult firstRes = mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + uidA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.issuanceStatus").value("NOT_STARTED"))
                .andExpect(jsonPath("$.data.issuedTickets", hasSize(0)))
                .andReturn();

        JsonNode checkoutJson = objectMapper.readTree(firstRes.getResponse().getContentAsString()).path("data");
        String checkoutId = checkoutJson.get("checkoutId").asText();
        String clientSecret = checkoutJson.get("clientSecret").asText();
        String paymentIntentId = clientSecret.substring(0, clientSecret.indexOf("_secret_"));

        assertEquals(0, customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(userA.getId()).size());

        // 2. Duplicate submit with same checkoutReference returns exact same checkoutId without creating duplicate rows
        mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + uidA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.checkoutId").value(checkoutId));

        // 3. Pending webhook keeps ticket unissued
        String processingPayload = signedEventJson("evt_proc_1", "payment_intent.processing", paymentIntentId, "processing", 15000, userA.getId(), checkoutRef);
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(processingPayload))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(processingPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.processingOutcome").value("PROCESSED"));
        assertEquals(0, customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(userA.getId()).size());

        // 4. Signed payment_intent.succeeded with WRONG customer metadata blocks issuance as REJECTED_OWNERSHIP
        String spoofOwnerPayload = signedEventJson("evt_spoof_1", "payment_intent.succeeded", paymentIntentId, "succeeded", 15000, userB.getId(), checkoutRef);
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(spoofOwnerPayload))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(spoofOwnerPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.processingOutcome").value("REJECTED_OWNERSHIP"));
        assertEquals(0, customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(userA.getId()).size());

        // 5. Authentic signed payment_intent.succeeded issues authoritative ticket & locks seat BOOKED
        String succeededPayload = signedEventJson("evt_succ_1", "payment_intent.succeeded", paymentIntentId, "succeeded", 15000, userA.getId(), checkoutRef);
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(succeededPayload))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(succeededPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.duplicate").value(false))
                .andExpect(jsonPath("$.data.processingOutcome").value("PROCESSED"));

        // 6. Duplicate webhook delivery (same evt_succ_1) AND second succeeded event (evt_succ_2) never duplicate tickets
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(succeededPayload))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(succeededPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.duplicate").value(true))
                .andExpect(jsonPath("$.data.processingOutcome").value("DUPLICATE_IGNORED"));

        String secondSuccPayload = signedEventJson("evt_succ_2", "payment_intent.succeeded", paymentIntentId, "succeeded", 15000, userA.getId(), checkoutRef);
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(secondSuccPayload))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(secondSuccPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.processingOutcome").value("ALREADY_ISSUED"));

        assertEquals(1, customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(userA.getId()).size());
        assertEquals("BOOKED", officialSeatRepository.findById(seat.getId()).orElseThrow().getAvailabilityStatus());

        // 7. Authenticated checkout poll + wallet endpoint show issued ticket WITHOUT secret hashes
        mockMvc.perform(get("/api/v1/ticketing/checkouts/{id}", checkoutId)
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("SUCCEEDED"))
                .andExpect(jsonPath("$.data.issuanceStatus").value("ISSUED"))
                .andExpect(jsonPath("$.data.issuedTickets", hasSize(1)))
                .andExpect(jsonPath("$.data.issuedTickets[0].seatLabel").value("B-10"))
                .andExpect(jsonPath("$.data.issuedTickets[0].provenanceStatus").value("PUBLISHED"))
                .andExpect(content().string(not(containsString("qrTokenHash"))))
                .andExpect(content().string(not(containsString("whsec_"))))
                .andExpect(content().string(not(containsString("sk_test_"))));

        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets")
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items", hasSize(1)))
                .andExpect(content().string(not(containsString("qrTokenHash"))))
                .andExpect(content().string(not(containsString("ownerFirebaseUid"))));

        // 8. Cross-user isolation: User B cannot read User A checkout or wallet ticket
        mockMvc.perform(get("/api/v1/ticketing/checkouts/{id}", checkoutId)
                        .header("Authorization", "Bearer mock-token:" + uidB))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets")
                        .header("Authorization", "Bearer mock-token:" + uidB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items", hasSize(0)));
    }

    @Test
    @DisplayName("Failed payment keeps seat available; mid-issuance failure rolls back partial tickets atomically")
    void failedPaymentAndAtomicRollbackOnMidIssuanceConflict() throws Exception {
        OfficialSeatInventoryEntity seat1 = saveSeat("SEC-A", "C", "1", "OFF-SEC-A-C1", "VERIFIED", "AVAILABLE");
        OfficialSeatInventoryEntity seat2 = saveSeat("SEC-A", "C", "2", "OFF-SEC-A-C2", "VERIFIED", "AVAILABLE");
        OfficialSeatInventoryEntity failSeat = saveSeat("SEC-A", "C", "3", "OFF-SEC-A-C3", "VERIFIED", "AVAILABLE");

        // Part A: Payment failure keeps seat AVAILABLE and issues 0 tickets
        String failRef = "CHK-FAIL-" + UUID.randomUUID().toString().substring(0, 6);
        MvcResult failInit = mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + uidA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(checkoutBody(failRef, stadium.getId(), "evt-fail", failSeat.getId(), 9000)))
                .andExpect(status().isOk())
                .andReturn();
        String failSecret = objectMapper.readTree(failInit.getResponse().getContentAsString()).path("data").get("clientSecret").asText();
        String failPi = failSecret.substring(0, failSecret.indexOf("_secret_"));

        String failedWebhook = signedEventJson("evt_fail_1", "payment_intent.payment_failed", failPi, "requires_payment_method", 9000, userA.getId(), failRef);
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(failedWebhook))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(failedWebhook))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.processingOutcome").value("PROCESSED"));

        assertEquals("AVAILABLE", officialSeatRepository.findById(failSeat.getId()).orElseThrow().getAvailabilityStatus());
        assertEquals(0, customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(userA.getId()).size());

        // Part B: 2-seat checkout succeeds at payment, but seat2 becomes BOOKED concurrently -> atomic rollback of seat1!
        String rollbackRef = "CHK-RB-" + UUID.randomUUID().toString().substring(0, 6);
        String twoSeatBody = """
                {
                  "checkoutReference": "%s",
                  "stadiumId": "%s",
                  "eventId": "evt-rb",
                  "eventTitle": "Rollback Verification Match",
                  "officialSeatIds": ["%s", "%s"],
                  "amountCents": 30000,
                  "currency": "USD"
                }
                """.formatted(rollbackRef, stadium.getId(), seat1.getId(), seat2.getId());

        MvcResult rbInit = mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + uidA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(twoSeatBody))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode rbData = objectMapper.readTree(rbInit.getResponse().getContentAsString()).path("data");
        String rbCheckoutId = rbData.get("checkoutId").asText();
        String rbSecret = rbData.get("clientSecret").asText();
        String rbPi = rbSecret.substring(0, rbSecret.indexOf("_secret_"));

        // Concurrently mark seat2 BOOKED before webhook settlement arrives
        OfficialSeatInventoryEntity reloadedSeat2 = officialSeatRepository.findById(seat2.getId()).orElseThrow();
        reloadedSeat2.setAvailabilityStatus("BOOKED");
        officialSeatRepository.save(reloadedSeat2);

        String succRbWebhook = signedEventJson("evt_rb_1", "payment_intent.succeeded", rbPi, "succeeded", 30000, userA.getId(), rollbackRef);
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(succRbWebhook))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(succRbWebhook))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.processingOutcome").value("RECONCILIATION_REQUIRED"));

        // Verify seat1 update & ticket rows were completely rolled back!
        assertEquals("AVAILABLE", officialSeatRepository.findById(seat1.getId()).orElseThrow().getAvailabilityStatus());
        assertEquals(0, customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(userA.getId()).size());
        assertEquals(0, issuanceRecordRepository.findByPaymentReconciliationIdOrderByIssuedAtAsc(UUID.fromString(rbCheckoutId)).size());

        mockMvc.perform(get("/api/v1/ticketing/checkouts/{id}", rbCheckoutId)
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("RECONCILIATION_REQUIRED"))
                .andExpect(jsonPath("$.data.issuanceStatus").value("RECONCILIATION_REQUIRED"));
    }

    private OfficialSeatInventoryEntity saveSeat(
            String sectionCode,
            String rowCode,
            String seatNumber,
            String officialCode,
            String provenance,
            String availability
    ) {
        OfficialSeatInventoryEntity seat = new OfficialSeatInventoryEntity();
        seat.setStadiumId(stadium.getId());
        seat.setSeatingSectionId(sectionId);
        seat.setSectionCode(sectionCode);
        seat.setRowCode(rowCode);
        seat.setSeatNumber(seatNumber);
        seat.setOfficialSeatCode(officialCode);
        seat.setProvenanceStatus(provenance);
        seat.setAvailabilityStatus(availability);
        seat.setAvailabilityUpdatedAt(Instant.now());
        return officialSeatRepository.save(seat);
    }

    private UserEntity ensureUser(String uid, UserRole role) {
        return userRepository.findByFirebaseUid(uid)
                .orElseGet(() -> userRepository.save(
                        new UserEntity(uid, uid + "@stadiumx.test", null, "Pay Test " + role.name(), role)
                ));
    }

    private static String checkoutBody(String ref, UUID stadiumId, String eventId, UUID seatId, long amountCents) {
        return """
                {
                  "checkoutReference": "%s",
                  "stadiumId": "%s",
                  "eventId": "%s",
                  "eventTitle": "India vs Australia",
                  "officialSeatIds": ["%s"],
                  "amountCents": %d,
                  "currency": "USD"
                }
                """.formatted(ref, stadiumId, eventId, seatId, amountCents);
    }

    private static String signedEventJson(
            String eventId,
            String eventType,
            String paymentIntentId,
            String status,
            long amountCents,
            UUID ownerUserId,
            String checkoutRef
    ) {
        return """
                {
                  "id": "%s",
                  "type": "%s",
                  "data": {
                    "object": {
                      "id": "%s",
                      "status": "%s",
                      "amount": %d,
                      "amount_received": %d,
                      "currency": "usd",
                      "metadata": {
                        "ownerUserId": "%s",
                        "checkoutReference": "%s"
                      },
                      "last_payment_error": {
                        "code": "card_declined",
                        "message": "Card was declined by issuer."
                      }
                    }
                  }
                }
                """.formatted(eventId, eventType, paymentIntentId, status, amountCents, amountCents, ownerUserId, checkoutRef);
    }

    private static String signStripePayload(String payload) {
        long ts = Instant.now().getEpochSecond();
        String sig = StripePaymentProviderGateway.hmacSha256Hex(TEST_WEBHOOK_SECRET, ts + "." + payload);
        return "t=" + ts + ",v1=" + sig;
    }
}
