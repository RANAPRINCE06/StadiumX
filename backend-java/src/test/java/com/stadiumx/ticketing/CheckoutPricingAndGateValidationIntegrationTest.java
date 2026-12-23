package com.stadiumx.ticketing;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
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
import com.stadiumx.ticketing.infrastructure.persistence.TicketValidationAuditRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
import com.stadiumx.ticketing.internal.StripePaymentProviderGateway;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "stadiumx.payments.tax-rate-bps=1800",
        "stadiumx.payments.default-currency=USD",
        "stadiumx.payments.qr-signing-secret=test_hmac_signing_secret_phase7_step4"
})
class CheckoutPricingAndGateValidationIntegrationTest {

    static final String TEST_WEBHOOK_SECRET = "whsec_phase7_step4_test_secret";

    @TestConfiguration
    static class StripeTestConfig {
        @Bean
        @Primary
        PaymentProviderGateway stripeStep4Gateway(ObjectMapper objectMapper) {
            StripePaymentProviderGateway verifier = new StripePaymentProviderGateway(
                    objectMapper,
                    "sk_test_phase7_step4_key",
                    TEST_WEBHOOK_SECRET,
                    "pk_test_phase7_step4_pub",
                    Clock.systemUTC()
            );
            AtomicInteger seq = new AtomicInteger(500);
            Map<String, PaymentProviderGateway.ProviderPaymentIntentResult> store = new ConcurrentHashMap<>();

            return new PaymentProviderGateway() {
                @Override
                public boolean isPaymentApiConfigured() {
                    return verifier.isPaymentApiConfigured();
                }

                @Override
                public boolean isWebhookVerificationConfigured() {
                    return verifier.isWebhookVerificationConfigured();
                }

                @Override
                public String getPublishableKey() {
                    return verifier.getPublishableKey();
                }

                @Override
                public ProviderPaymentIntentResult createPaymentIntent(CreateProviderIntentCommand command) {
                    String pi = "pi_step4_" + seq.incrementAndGet();
                    ProviderPaymentIntentResult res = new ProviderPaymentIntentResult(
                            pi,
                            pi + "_secret_client",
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
                    store.put(pi, res);
                    return res;
                }

                @Override
                public ProviderPaymentIntentResult retrievePaymentIntent(String paymentIntentId) {
                    return store.get(paymentIntentId);
                }

                @Override
                public ProviderPaymentIntentResult cancelPaymentIntent(String paymentIntentId) {
                    ProviderPaymentIntentResult existing = store.get(paymentIntentId);
                    ProviderPaymentIntentResult cancelled = new ProviderPaymentIntentResult(
                            paymentIntentId,
                            existing != null ? existing.clientSecret() : null,
                            "canceled",
                            existing != null ? existing.amountCents() : 0L,
                            existing != null ? existing.currency() : "usd",
                            existing != null ? existing.metadata() : Map.of(),
                            null,
                            null
                    );
                    store.put(paymentIntentId, cancelled);
                    return cancelled;
                }

                @Override
                public VerifiedWebhookEvent verifyAndParseWebhook(String rawPayload, String signatureHeader) {
                    return verifier.verifyAndParseWebhook(rawPayload, signatureHeader);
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
    private TicketValidationAuditRepository auditRepository;

    private UserEntity fanUser;
    private UserEntity otherFanUser;
    private UserEntity staffUser;
    private StadiumEntity stadium;
    private StadiumEntity otherStadium;
    private UUID sectionId;

    private final String fanUid = "step4-fan-" + UUID.randomUUID().toString().substring(0, 6);
    private final String otherUid = "step4-other-" + UUID.randomUUID().toString().substring(0, 6);
    private final String staffUid = "step4-staff-" + UUID.randomUUID().toString().substring(0, 6);

    @BeforeEach
    void setUp() {
        fanUser = ensureUser(fanUid, UserRole.FAN);
        otherFanUser = ensureUser(otherUid, UserRole.FAN);
        staffUser = ensureUser(staffUid, UserRole.STAFF);

        stadium = saveStadium("STP4-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase(), "Step4 Main Stadium");
        otherStadium = saveStadium("OTH4-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase(), "Other Stadium");

        var level = levelRepository.save(new com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity(
                stadium.getId(), 1, "Lower Tier", BigDecimal.ZERO
        ));
        SeatingSectionEntity section = sectionRepository.save(new SeatingSectionEntity(
                stadium.getId(), level.getId(), "EAST-1", "East Pavilion", "CAT1", 100, null, null, "ACTIVE", "PUBLISHED"
        ));
        sectionId = section.getId();
    }

    @Test
    @DisplayName("Server-side pricing ignores tampered client prices, calculates tax, issues signed QR, and enforces concurrent gate locks")
    void fullCheckoutPricingQrCredentialAndConcurrentGateValidation() throws Exception {
        OfficialSeatInventoryEntity seat = saveSeat("EAST-1", "R2", "14", "OFF-EAST-R2-14", "PUBLISHED", "AVAILABLE", null);

        // 1. Public payment config exposes publishable key and taxRateBps, NEVER secret/webhook keys
        mockMvc.perform(get("/api/v1/ticketing/payments/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentApiConfigured").value(true))
                .andExpect(jsonPath("$.data.stripePublishableKey").value("pk_test_phase7_step4_pub"))
                .andExpect(jsonPath("$.data.taxRateBps").value(1800))
                .andExpect(content().string(not(containsString("sk_test_"))))
                .andExpect(content().string(not(containsString("whsec_"))));

        // 2. Server quote computes $150.00 subtotal + $27.00 (18% tax) = $177.00 (17700 cents)
        mockMvc.perform(post("/api/v1/ticketing/checkouts/quote")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "stadiumId": "%s",
                                  "eventId": "MATCH-STEP4-01",
                                  "officialSeatIds": ["%s"],
                                  "currency": "USD"
                                }
                                """.formatted(stadium.getId(), seat.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.subtotalCents").value(15000))
                .andExpect(jsonPath("$.data.taxCents").value(2700))
                .andExpect(jsonPath("$.data.totalCents").value(17700));

        // 3. Tampered checkout request with amountCents = 1 is ignored; server charges 17700
        String checkoutRef = "CHK-TAMPER-" + UUID.randomUUID().toString().substring(0, 8);
        MvcResult initRes = mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "checkoutReference": "%s",
                                  "stadiumId": "%s",
                                  "eventId": "MATCH-STEP4-01",
                                  "eventTitle": "India vs Australia Showcase",
                                  "officialSeatIds": ["%s"],
                                  "amountCents": 1,
                                  "currency": "USD"
                                }
                                """.formatted(checkoutRef, stadium.getId(), seat.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.subtotalCents").value(15000))
                .andExpect(jsonPath("$.data.taxCents").value(2700))
                .andExpect(jsonPath("$.data.amountCents").value(17700))
                .andReturn();

        JsonNode initData = objectMapper.readTree(initRes.getResponse().getContentAsString()).path("data");
        String clientSecret = initData.get("clientSecret").asText();
        String piId = clientSecret.substring(0, clientSecret.indexOf("_secret_"));

        // 4. Signed webhook with authoritative 17700 amount settles payment and issues ticket with salt & fingerprint
        String succPayload = signedEventJson("evt_step4_ok_1", "payment_intent.succeeded", piId, "succeeded", 17700, fanUser.getId(), checkoutRef);
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(succPayload))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(succPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.processingOutcome").value("PROCESSED"));

        List<CustomerTicketEntity> tickets = customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(fanUser.getId());
        assertEquals(1, tickets.size());
        CustomerTicketEntity issuedTicket = tickets.get(0);

        // 5. Authenticated owner fetches QR credential; non-owner gets 404
        MvcResult qrRes = mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}/qr-credential", issuedTicket.getId())
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.verificationSource").value("STADIUMX_ISSUED"))
                .andExpect(jsonPath("$.data.ticketCode").value(issuedTicket.getTicketCode()))
                .andReturn();

        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}/qr-credential", issuedTicket.getId())
                        .header("Authorization", "Bearer mock-token:" + otherUid))
                .andExpect(status().isNotFound());

        String qrPayload = objectMapper.readTree(qrRes.getResponse().getContentAsString())
                .path("data").get("qrPayload").asText();

        // 6. RBAC: FAN blocked (403) from gate validator; tampered HMAC signature rejected (INVALID_CREDENTIAL); wrong stadium rejected (WRONG_MATCH)
        mockMvc.perform(post("/api/v1/ticketing/gate/validate")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "qrPayloadOrCredential": %s,
                                  "stadiumId": "%s",
                                  "gateCode": "GATE-EAST-1"
                                }
                                """.formatted(objectMapper.writeValueAsString(qrPayload), stadium.getId())))
                .andExpect(status().isForbidden());

        String forgedQr = qrPayload.replace(issuedTicket.getTicketCode(), issuedTicket.getTicketCode())
                .replaceAll("\"sig\":\"[^\"]+\"", "\"sig\":\"0000forgedhmacsignature\"");
        mockMvc.perform(post("/api/v1/ticketing/gate/validate")
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "qrPayloadOrCredential": %s,
                                  "stadiumId": "%s",
                                  "gateCode": "GATE-EAST-1"
                                }
                                """.formatted(objectMapper.writeValueAsString(forgedQr), stadium.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.outcome").value("INVALID_CREDENTIAL"));

        mockMvc.perform(post("/api/v1/ticketing/gate/validate")
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "qrPayloadOrCredential": %s,
                                  "stadiumId": "%s",
                                  "gateCode": "GATE-OTHER-1"
                                }
                                """.formatted(objectMapper.writeValueAsString(qrPayload), otherStadium.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.outcome").value("WRONG_MATCH"));

        // 7. Concurrent double gate validation: 2 parallel gate requests -> strictly 1 ACCEPTED and 1 ALREADY_USED
        CountDownLatch readyLatch = new CountDownLatch(1);
        String bodyGateA = """
                {"qrPayloadOrCredential": %s, "stadiumId": "%s", "gateCode": "GATE-EAST-1"}
                """.formatted(objectMapper.writeValueAsString(qrPayload), stadium.getId());
        String bodyGateB = """
                {"qrPayloadOrCredential": %s, "stadiumId": "%s", "gateCode": "GATE-NORTH-2"}
                """.formatted(objectMapper.writeValueAsString(qrPayload), stadium.getId());

        CompletableFuture<String> scanA = CompletableFuture.supplyAsync(() -> {
            try {
                readyLatch.await();
                MvcResult res = mockMvc.perform(post("/api/v1/ticketing/gate/validate")
                                .header("Authorization", "Bearer mock-token:" + staffUid)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(bodyGateA))
                        .andReturn();
                return objectMapper.readTree(res.getResponse().getContentAsString()).path("data").get("outcome").asText();
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        });

        CompletableFuture<String> scanB = CompletableFuture.supplyAsync(() -> {
            try {
                readyLatch.await();
                MvcResult res = mockMvc.perform(post("/api/v1/ticketing/gate/validate")
                                .header("Authorization", "Bearer mock-token:" + staffUid)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(bodyGateB))
                        .andReturn();
                return objectMapper.readTree(res.getResponse().getContentAsString()).path("data").get("outcome").asText();
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        });

        readyLatch.countDown();
        List<String> outcomes = List.of(scanA.get(), scanB.get());
        assertTrue(outcomes.contains("ACCEPTED"), "Expected one ACCEPTED outcome, got " + outcomes);
        assertTrue(outcomes.contains("ALREADY_USED"), "Expected one ALREADY_USED outcome, got " + outcomes);

        // Staff validation history API exposes recorded turnstile scans
        mockMvc.perform(get("/api/v1/ticketing/gate/validation-history")
                        .header("Authorization", "Bearer mock-token:" + staffUid))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString(issuedTicket.getTicketCode())));
    }

    @Test
    @DisplayName("Refund webhook revokes unused tickets and releases seat; expired ticket rejected at gate")
    void refundWebhookRevokesTicketAndCancelledCheckoutTransitionsCleanly() throws Exception {
        OfficialSeatInventoryEntity seat1 = saveSeat("EAST-1", "R3", "1", "OFF-EAST-R3-1", "PUBLISHED", "AVAILABLE", 20000L);
        OfficialSeatInventoryEntity seat2 = saveSeat("EAST-1", "R3", "2", "OFF-EAST-R3-2", "PUBLISHED", "AVAILABLE", 20000L);

        // Checkout 1 -> cancel before payment
        String cancelRef = "CHK-CAN-" + UUID.randomUUID().toString().substring(0, 6);
        MvcResult canRes = mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "checkoutReference": "%s",
                                  "stadiumId": "%s",
                                  "eventId": "MATCH-REFUND-01",
                                  "eventTitle": "Cancel & Refund Match",
                                  "officialSeatIds": ["%s"]
                                }
                                """.formatted(cancelRef, stadium.getId(), seat1.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amountCents").value(23600))
                .andReturn();
        String cancelCheckoutId = objectMapper.readTree(canRes.getResponse().getContentAsString())
                .path("data").get("checkoutId").asText();

        mockMvc.perform(post("/api/v1/ticketing/checkouts/{id}/cancel", cancelCheckoutId)
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("CANCELLED"));

        // Checkout 2 -> paid + issued -> refunded via charge.refunded webhook
        String refundRef = "CHK-REF-" + UUID.randomUUID().toString().substring(0, 6);
        MvcResult refInit = mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "checkoutReference": "%s",
                                  "stadiumId": "%s",
                                  "eventId": "MATCH-REFUND-01",
                                  "eventTitle": "Cancel & Refund Match",
                                  "officialSeatIds": ["%s"]
                                }
                                """.formatted(refundRef, stadium.getId(), seat2.getId())))
                .andExpect(status().isOk())
                .andReturn();

        String refSecret = objectMapper.readTree(refInit.getResponse().getContentAsString())
                .path("data").get("clientSecret").asText();
        String refPi = refSecret.substring(0, refSecret.indexOf("_secret_"));
        String refCheckoutId = objectMapper.readTree(refInit.getResponse().getContentAsString())
                .path("data").get("checkoutId").asText();

        String succPayload = signedEventJson("evt_ref_succ_1", "payment_intent.succeeded", refPi, "succeeded", 23600, fanUser.getId(), refundRef);
        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(succPayload))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(succPayload))
                .andExpect(status().isOk());

        CustomerTicketEntity ticket = customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(fanUser.getId()).get(0);
        String qrPayload = objectMapper.readTree(mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}/qr-credential", ticket.getId())
                                .header("Authorization", "Bearer mock-token:" + fanUid))
                        .andReturn().getResponse().getContentAsString())
                .path("data").get("qrPayload").asText();

        String chargeRefundPayload = """
                {
                  "id": "evt_charge_refunded_1",
                  "type": "charge.refunded",
                  "data": {
                    "object": {
                      "id": "ch_test_1",
                      "payment_intent": "%s",
                      "refunded": true,
                      "amount": 23600,
                      "currency": "usd",
                      "metadata": {
                        "ownerUserId": "%s",
                        "checkoutReference": "%s"
                      }
                    }
                  }
                }
                """.formatted(refPi, fanUser.getId(), refundRef);

        mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                        .header("Stripe-Signature", signStripePayload(chargeRefundPayload))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(chargeRefundPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.processingOutcome").value("PROCESSED"));

        mockMvc.perform(get("/api/v1/ticketing/checkouts/{id}", refCheckoutId)
                        .header("Authorization", "Bearer mock-token:" + fanUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("REFUNDED"));

        assertEquals("REVOKED", customerTicketRepository.findById(ticket.getId()).orElseThrow().getTicketStatus());
        assertEquals("AVAILABLE", officialSeatRepository.findById(seat2.getId()).orElseThrow().getAvailabilityStatus());

        // Attempting gate entry with refunded ticket returns REVOKED
        mockMvc.perform(post("/api/v1/ticketing/gate/validate")
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "qrPayloadOrCredential": %s,
                                  "stadiumId": "%s",
                                  "gateCode": "GATE-EAST-1"
                                }
                                """.formatted(objectMapper.writeValueAsString(qrPayload), stadium.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.outcome").value("REVOKED"));
    }

    @Test
    @DisplayName("Concurrent seat issuance race awards ticket to strictly one buyer and blocks tampered idempotency & expired passes")
    void concurrentSeatIssuanceRaceExpiredTicketAndIdempotencySeatTamperHardening() throws Exception {
        OfficialSeatInventoryEntity contestedSeat = saveSeat("EAST-1", "R4", "9", "OFF-EAST-R4-9", "PUBLISHED", "AVAILABLE", 18000L);
        OfficialSeatInventoryEntity altSeat = saveSeat("EAST-1", "R4", "10", "OFF-EAST-R4-10", "PUBLISHED", "AVAILABLE", 18000L);

        // 1. Initiate checkout for fanUser, then verify replay with same seats returns existing clientSecret & different seats fails 422
        String fanRef = "CHK-RACE-A-" + UUID.randomUUID().toString().substring(0, 6);
        String bodyA = """
                {
                  "checkoutReference": "%s",
                  "stadiumId": "%s",
                  "eventId": "MATCH-RACE-01",
                  "eventTitle": "Race Protection Cup",
                  "officialSeatIds": ["%s"]
                }
                """.formatted(fanRef, stadium.getId(), contestedSeat.getId());

        MvcResult initA = mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyA))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode dataA = objectMapper.readTree(initA.getResponse().getContentAsString()).path("data");
        String secretA = dataA.get("clientSecret").asText();
        String piA = secretA.substring(0, secretA.indexOf("_secret_"));

        mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.checkoutId").value(dataA.get("checkoutId").asText()))
                .andExpect(jsonPath("$.data.clientSecret").value(secretA));

        mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + fanUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "checkoutReference": "%s",
                                  "stadiumId": "%s",
                                  "eventId": "MATCH-RACE-01",
                                  "eventTitle": "Race Protection Cup",
                                  "officialSeatIds": ["%s"]
                                }
                                """.formatted(fanRef, stadium.getId(), altSeat.getId())))
                .andExpect(status().isUnprocessableEntity());

        // 2. Second user also initiates checkout for the same contestedSeat before either settles
        String otherRef = "CHK-RACE-B-" + UUID.randomUUID().toString().substring(0, 6);
        MvcResult initB = mockMvc.perform(post("/api/v1/ticketing/checkouts")
                        .header("Authorization", "Bearer mock-token:" + otherUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "checkoutReference": "%s",
                                  "stadiumId": "%s",
                                  "eventId": "MATCH-RACE-01",
                                  "eventTitle": "Race Protection Cup",
                                  "officialSeatIds": ["%s"]
                                }
                                """.formatted(otherRef, stadium.getId(), contestedSeat.getId())))
                .andExpect(status().isOk())
                .andReturn();
        String secretB = objectMapper.readTree(initB.getResponse().getContentAsString())
                .path("data").get("clientSecret").asText();
        String piB = secretB.substring(0, secretB.indexOf("_secret_"));

        // 3. Fire both payment_intent.succeeded webhooks concurrently -> strictly 1 PROCESSED and 1 RECONCILIATION_REQUIRED
        String payloadA = signedEventJson("evt_race_a_1", "payment_intent.succeeded", piA, "succeeded", 21240, fanUser.getId(), fanRef);
        String payloadB = signedEventJson("evt_race_b_1", "payment_intent.succeeded", piB, "succeeded", 21240, otherFanUser.getId(), otherRef);
        CountDownLatch latch = new CountDownLatch(1);

        CompletableFuture<String> settleA = CompletableFuture.supplyAsync(() -> {
            try {
                latch.await();
                MvcResult res = mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                                .header("Stripe-Signature", signStripePayload(payloadA))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payloadA))
                        .andReturn();
                return objectMapper.readTree(res.getResponse().getContentAsString()).path("data").get("processingOutcome").asText();
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        });
        CompletableFuture<String> settleB = CompletableFuture.supplyAsync(() -> {
            try {
                latch.await();
                MvcResult res = mockMvc.perform(post("/api/v1/ticketing/payments/webhook")
                                .header("Stripe-Signature", signStripePayload(payloadB))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payloadB))
                        .andReturn();
                return objectMapper.readTree(res.getResponse().getContentAsString()).path("data").get("processingOutcome").asText();
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        });

        latch.countDown();
        List<String> settleOutcomes = List.of(settleA.get(), settleB.get());
        assertTrue(settleOutcomes.contains("PROCESSED"), "Expected one PROCESSED, got " + settleOutcomes);
        assertTrue(settleOutcomes.contains("RECONCILIATION_REQUIRED"), "Expected one RECONCILIATION_REQUIRED, got " + settleOutcomes);

        int totalIssuedForSeat = customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(fanUser.getId()).size()
                + customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(otherFanUser.getId()).size();
        assertEquals(1, totalIssuedForSeat);

        // 4. Verify expired ticket rejection at both /qr-credential (422) and /gate/validate (EXPIRED)
        CustomerTicketEntity winnerTicket = customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(fanUser.getId()).isEmpty()
                ? customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(otherFanUser.getId()).get(0)
                : customerTicketRepository.findByOwnerUserIdOrderByCreatedAtDesc(fanUser.getId()).get(0);
        String winnerUid = winnerTicket.getOwnerFirebaseUid();

        String qrPayload = objectMapper.readTree(mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}/qr-credential", winnerTicket.getId())
                                .header("Authorization", "Bearer mock-token:" + winnerUid))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString())
                .path("data").get("qrPayload").asText();

        winnerTicket.setExpiresAt(Instant.now().minusSeconds(60));
        customerTicketRepository.saveAndFlush(winnerTicket);

        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}/qr-credential", winnerTicket.getId())
                        .header("Authorization", "Bearer mock-token:" + winnerUid))
                .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(post("/api/v1/ticketing/gate/validate")
                        .header("Authorization", "Bearer mock-token:" + staffUid)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "qrPayloadOrCredential": %s,
                                  "stadiumId": "%s",
                                  "gateCode": "GATE-EAST-1"
                                }
                                """.formatted(objectMapper.writeValueAsString(qrPayload), stadium.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.outcome").value("EXPIRED"));
    }

    private StadiumEntity saveStadium(String code, String name) {
        StadiumEntity entity = new StadiumEntity(code, name, "Ahmedabad", "India", 50000, null, null, null, "1.5.6");
        entity.setSlug(code.toLowerCase() + "-" + UUID.randomUUID().toString().substring(0, 6));
        return stadiumRepository.save(entity);
    }

    private OfficialSeatInventoryEntity saveSeat(
            String sectionCode, String rowCode, String seatNumber, String officialCode,
            String provenance, String availability, Long priceCents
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
        seat.setPriceCents(priceCents);
        seat.setAvailabilityUpdatedAt(Instant.now());
        return officialSeatRepository.save(seat);
    }

    private UserEntity ensureUser(String uid, UserRole role) {
        return userRepository.findByFirebaseUid(uid)
                .orElseGet(() -> userRepository.save(
                        new UserEntity(uid, uid + "@stadiumx.test", null, "Step4 " + role.name(), role)
                ));
    }

    private static String signedEventJson(
            String eventId, String eventType, String paymentIntentId, String status,
            long amountCents, UUID ownerUserId, String checkoutRef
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
