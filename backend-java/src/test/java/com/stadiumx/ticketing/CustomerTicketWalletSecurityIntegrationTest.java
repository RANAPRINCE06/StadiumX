package com.stadiumx.ticketing;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.ticketing.infrastructure.persistence.CustomerTicketRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CustomerTicketWalletSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StadiumRepository stadiumRepository;

    @Autowired
    private CustomerTicketRepository ticketRepository;

    private UserEntity userA;
    private UserEntity userB;
    private StadiumEntity stadium;

    private final String uidA = "wallet-user-a-" + UUID.randomUUID().toString().substring(0, 6);
    private final String uidB = "wallet-user-b-" + UUID.randomUUID().toString().substring(0, 6);
    private final String emptyUid = "wallet-user-empty-" + UUID.randomUUID().toString().substring(0, 6);

    @BeforeEach
    void setUp() {
        userA = ensureUser(uidA, UserRole.FAN);
        userB = ensureUser(uidB, UserRole.FAN);
        ensureUser(emptyUid, UserRole.FAN);

        String code = "WL-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        StadiumEntity entity = new StadiumEntity(
                code,
                "Wallet Security Test Stadium",
                "Ahmedabad",
                "India",
                55000,
                null,
                null,
                null,
                "1.5.6"
        );
        entity.setSlug("wallet-test-" + UUID.randomUUID().toString().substring(0, 8));
        stadium = stadiumRepository.save(entity);
    }

    @Test
    @DisplayName("Wallet endpoints reject unauthenticated requests with 401")
    void walletEndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}", UUID.randomUUID()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Authenticated empty wallet returns empty page")
    void authenticatedEmptyWalletReturnsEmptyPage() throws Exception {
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets")
                        .header("Authorization", "Bearer mock-token:" + emptyUid))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items", hasSize(0)))
                .andExpect(jsonPath("$.data.totalItems").value(0))
                .andExpect(jsonPath("$.data.totalPages").value(0));
    }

    @Test
    @DisplayName("Wallet isolates tickets strictly per authenticated owner and hides secret hashes")
    void walletIsolatesOwnerTicketsAndProtectsSecretHashes() throws Exception {
        String secretHashA = "sha256_secret_qr_signature_do_not_expose_A";
        String secretHashB = "sha256_secret_qr_signature_do_not_expose_B";

        CustomerTicketEntity ticketAValid = createTicket(
                userA,
                stadium,
                "TKT-A-VALID-" + UUID.randomUUID().toString().substring(0, 6),
                "India vs Australia Test",
                "SEC-SOUTH",
                "C-12",
                "GATE-3",
                "VALID",
                Instant.now().plus(2, ChronoUnit.DAYS),
                secretHashA
        );

        CustomerTicketEntity ticketAExpiredTime = createTicket(
                userA,
                null,
                "TKT-A-EXPIRED-" + UUID.randomUUID().toString().substring(0, 6),
                "Historic Unlinked Fixture",
                null,
                null,
                null,
                "VALID",
                Instant.now().minus(3, ChronoUnit.HOURS),
                secretHashA
        );

        CustomerTicketEntity ticketACancelled = createTicket(
                userA,
                stadium,
                "TKT-A-CANCELLED-" + UUID.randomUUID().toString().substring(0, 6),
                "Rain-Affected Match",
                "Upper Bowl",
                "U-45",
                "GATE-NORTH-1",
                "CANCELLED",
                Instant.now().plus(1, ChronoUnit.DAYS),
                secretHashA
        );

        CustomerTicketEntity ticketBOther = createTicket(
                userB,
                stadium,
                "TKT-B-OTHER-" + UUID.randomUUID().toString().substring(0, 6),
                "Private VIP Match User B",
                "VIP-BOX",
                "V-01",
                "GATE-VIP",
                "VALID",
                Instant.now().plus(5, ChronoUnit.DAYS),
                secretHashB
        );

        // User A lists all own tickets even if spoofing userId param
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets")
                        .param("userId", userB.getId().toString())
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items", hasSize(3)))
                .andExpect(jsonPath("$.data.totalItems").value(3))
                .andExpect(content().string(not(containsString(ticketBOther.getTicketCode()))))
                .andExpect(content().string(not(containsString(secretHashA))))
                .andExpect(content().string(not(containsString("qrTokenHash"))))
                .andExpect(content().string(not(containsString("qrCodeSignature"))))
                .andExpect(content().string(not(containsString("ownerFirebaseUid"))));

        // Pagination check (page=0, size=2 -> 2 items, totalItems=3, totalPages=2)
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets")
                        .param("page", "0")
                        .param("size", "2")
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items", hasSize(2)))
                .andExpect(jsonPath("$.data.totalItems").value(3))
                .andExpect(jsonPath("$.data.totalPages").value(2));

        // Status filter: EXPIRED catches VALID ticket whose expiresAt is in the past + missing stadium/seat/gate
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets")
                        .param("status", "EXPIRED")
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items", hasSize(1)))
                .andExpect(jsonPath("$.data.items[0].id").value(ticketAExpiredTime.getId().toString()))
                .andExpect(jsonPath("$.data.items[0].status").value("EXPIRED"))
                .andExpect(jsonPath("$.data.items[0].stadiumId").doesNotExist());

        // Status filter: CANCELLED
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets")
                        .param("status", "CANCELLED")
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items", hasSize(1)))
                .andExpect(jsonPath("$.data.items[0].id").value(ticketACancelled.getId().toString()));

        // Owner single-ticket fetch works for User A
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}", ticketAValid.getId())
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticketCode").value(ticketAValid.getTicketCode()))
                .andExpect(jsonPath("$.data.stadiumCode").value(stadium.getCode()))
                .andExpect(content().string(not(containsString(secretHashA))));

        // Cross-user isolation: User A CANNOT fetch User B's ticket by UUID (returns 404)
        mockMvc.perform(get("/api/v1/ticketing/wallet/tickets/{id}", ticketBOther.getId())
                        .header("Authorization", "Bearer mock-token:" + uidA))
                .andExpect(status().isNotFound());
    }

    private CustomerTicketEntity createTicket(
            UserEntity owner,
            StadiumEntity targetStadium,
            String ticketCode,
            String eventTitle,
            String sectionLabel,
            String seatLabel,
            String gateCode,
            String ticketStatus,
            Instant expiresAt,
            String qrTokenHash
    ) {
        CustomerTicketEntity ticket = new CustomerTicketEntity();
        ticket.setOwnerUserId(owner.getId());
        ticket.setOwnerFirebaseUid(owner.getFirebaseUid());
        ticket.setTicketCode(ticketCode);
        ticket.setBookingReference("BK-" + ticketCode);
        ticket.setEventId("evt-" + ticketCode.toLowerCase());
        ticket.setEventTitle(eventTitle);
        ticket.setEventStartsAt(Instant.now().plus(1, ChronoUnit.DAYS));
        if (targetStadium != null) {
            ticket.setStadiumId(targetStadium.getId());
            ticket.setStadiumCode(targetStadium.getCode());
            ticket.setVenueName(targetStadium.getName());
        }
        ticket.setSectionLabel(sectionLabel);
        ticket.setSeatLabel(seatLabel);
        ticket.setTierLabel("CAT1");
        ticket.setGateCode(gateCode);
        ticket.setTicketStatus(ticketStatus);
        ticket.setProvenanceStatus("UNVERIFIED");
        ticket.setQrTokenHash(qrTokenHash);
        ticket.setExpiresAt(expiresAt);
        return ticketRepository.save(ticket);
    }

    private UserEntity ensureUser(String uid, UserRole role) {
        return userRepository.findByFirebaseUid(uid)
                .orElseGet(() -> userRepository.save(
                        new UserEntity(uid, uid + "@stadiumx.test", null, "Wallet Test " + role.name(), role)
                ));
    }
}
