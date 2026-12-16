package com.stadiumx.ticketing.internal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import com.stadiumx.ticketing.infrastructure.persistence.CustomerTicketRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.api.dto.UserStatus;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class CustomerTicketWalletServiceImplTest {

    private final UUID ownerAId = UUID.fromString("00000000-0000-0000-0000-0000000000a1");
    private final UUID ownerBId = UUID.fromString("00000000-0000-0000-0000-0000000000b2");
    private final UUID nmsStadiumId = UUID.fromString("018f0000-0000-7000-8000-000000000001");

    @Test
    @DisplayName("Enforces owner isolation, dynamic expiration, pagination, and stadium lookup fallback")
    void enforcesOwnershipExpirationPaginationAndStadiumLookup() throws Exception {
        List<CustomerTicketEntity> store = new ArrayList<>();
        UUID validId = UUID.randomUUID();
        UUID expiredId = UUID.randomUUID();
        UUID cancelledId = UUID.randomUUID();
        UUID otherOwnerId = UUID.randomUUID();

        store.add(ticket(validId, ownerAId, "fb-a", "TKT-A-1", nmsStadiumId, null, null, "C-12", "GATE-3", "VALID",
                Instant.now().plus(2, ChronoUnit.DAYS), Instant.now().minus(1, ChronoUnit.HOURS)));
        store.add(ticket(expiredId, ownerAId, "fb-a", "TKT-A-2", null, null, null, null, null, "VALID",
                Instant.now().minus(1, ChronoUnit.HOURS), Instant.now().minus(2, ChronoUnit.HOURS)));
        store.add(ticket(cancelledId, ownerAId, "fb-a", "TKT-A-3", nmsStadiumId, "NMS-AHM", "Narendra Modi Stadium",
                "U-08", "GATE-1", "CANCELLED", Instant.now().plus(5, ChronoUnit.DAYS), Instant.now().minus(3, ChronoUnit.HOURS)));
        store.add(ticket(otherOwnerId, ownerBId, "fb-b", "TKT-B-1", nmsStadiumId, "NMS-AHM", "Narendra Modi Stadium",
                "V-01", "GATE-VIP", "VALID", Instant.now().plus(5, ChronoUnit.DAYS), Instant.now()));

        CustomerTicketWalletServiceImpl service = createService(store);

        // Lists strictly owner A tickets and enriches missing stadiumCode/venueName from StadiumPublicService
        CustomerTicketPageDto page0 = service.getWalletTicketsForUser("fb-a", null, null, 0, 2);
        assertEquals(3, page0.totalItems());
        assertEquals(2, page0.totalPages());
        assertEquals(2, page0.items().size());
        assertEquals("TKT-A-1", page0.items().get(0).ticketCode());
        assertEquals("NMS-AHM", page0.items().get(0).stadiumCode());
        assertEquals("Narendra Modi Stadium", page0.items().get(0).venueName());

        // Dynamic expiration turns expired VALID ticket into EXPIRED status cleanly with null stadium/seat/gate
        CustomerTicketPageDto expiredOnly = service.getWalletTicketsForUser("fb-a", CustomerTicketStatus.EXPIRED, null, 0, 20);
        assertEquals(1, expiredOnly.totalItems());
        CustomerTicketDto expiredDto = expiredOnly.items().get(0);
        assertEquals(expiredId, expiredDto.id());
        assertEquals(CustomerTicketStatus.EXPIRED, expiredDto.status());
        assertNull(expiredDto.stadiumId());
        assertNull(expiredDto.seatLabel());
        assertNull(expiredDto.gateCode());

        // Status filter CANCELLED returns only cancelled pass
        CustomerTicketPageDto cancelledOnly = service.getWalletTicketsForUser("fb-a", CustomerTicketStatus.CANCELLED, null, 0, 20);
        assertEquals(1, cancelledOnly.totalItems());
        assertEquals(cancelledId, cancelledOnly.items().get(0).id());

        // Cross-user ticket lookup throws ResourceNotFoundException
        assertThrows(ResourceNotFoundException.class,
                () -> service.getWalletTicketByIdForUser("fb-a", otherOwnerId));

        // Owner ticket lookup succeeds cleanly
        CustomerTicketDto single = service.getWalletTicketByIdForUser("fb-a", validId);
        assertEquals("TKT-A-1", single.ticketCode());

        // Blank or unknown Firebase UID rejects with UnauthorizedException
        assertThrows(UnauthorizedException.class,
                () -> service.getWalletTicketsForUser(" ", null, null, 0, 20));
        assertThrows(UnauthorizedException.class,
                () -> service.getWalletTicketsForUser("unknown-uid", null, null, 0, 20));
    }

    private CustomerTicketWalletServiceImpl createService(List<CustomerTicketEntity> store) {
        CustomerTicketRepository repo = (CustomerTicketRepository) Proxy.newProxyInstance(
                CustomerTicketRepository.class.getClassLoader(),
                new Class<?>[]{CustomerTicketRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByOwnerUserIdOrderByCreatedAtDesc" -> {
                        UUID ownerId = (UUID) args[0];
                        yield store.stream()
                                .filter(t -> ownerId.equals(t.getOwnerUserId()))
                                .sorted(Comparator.comparing(CustomerTicketEntity::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                                .toList();
                    }
                    case "findByIdAndOwnerUserId" -> {
                        UUID id = (UUID) args[0];
                        UUID ownerId = (UUID) args[1];
                        yield store.stream()
                                .filter(t -> id.equals(t.getId()) && ownerId.equals(t.getOwnerUserId()))
                                .findFirst();
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                }
        );

        UserPublicService userPublicService = (UserPublicService) Proxy.newProxyInstance(
                UserPublicService.class.getClassLoader(),
                new Class<?>[]{UserPublicService.class},
                (proxy, method, args) -> {
                    if ("findByFirebaseUid".equals(method.getName())) {
                        String uid = (String) args[0];
                        if ("fb-a".equals(uid)) {
                            return Optional.of(new UserProfileDto(ownerAId, "fb-a", "a@test.dev", null, "User A",
                                    UserRole.FAN, UserStatus.ACTIVE, Instant.now()));
                        }
                        if ("fb-b".equals(uid)) {
                            return Optional.of(new UserProfileDto(ownerBId, "fb-b", "b@test.dev", null, "User B",
                                    UserRole.FAN, UserStatus.ACTIVE, Instant.now()));
                        }
                        return Optional.empty();
                    }
                    throw new UnsupportedOperationException(method.getName());
                }
        );

        StadiumPublicService stadiumPublicService = (StadiumPublicService) Proxy.newProxyInstance(
                StadiumPublicService.class.getClassLoader(),
                new Class<?>[]{StadiumPublicService.class},
                (proxy, method, args) -> {
                    if ("getStadiumById".equals(method.getName())) {
                        UUID stadiumId = (UUID) args[0];
                        if (nmsStadiumId.equals(stadiumId)) {
                            return new StadiumDto(nmsStadiumId, "NMS-AHM", "nms-ahm", "Narendra Modi Stadium",
                                    null, "Ahmedabad", "Gujarat", "India", null, "Asia/Kolkata", "ACTIVE", 132000,
                                    23.0917, 72.5975, null, null, Instant.now());
                        }
                        throw new ResourceNotFoundException("Stadium", stadiumId);
                    }
                    throw new UnsupportedOperationException(method.getName());
                }
        );

        return new CustomerTicketWalletServiceImpl(repo, userPublicService, stadiumPublicService);
    }

    private CustomerTicketEntity ticket(
            UUID id,
            UUID ownerUserId,
            String ownerUid,
            String code,
            UUID stadiumId,
            String stadiumCode,
            String venueName,
            String seatLabel,
            String gateCode,
            String status,
            Instant expiresAt,
            Instant createdAt
    ) throws Exception {
        CustomerTicketEntity e = new CustomerTicketEntity();
        var idField = com.stadiumx.common.domain.BaseEntity.class.getDeclaredField("id");
        idField.setAccessible(true);
        idField.set(e, id);
        var createdField = com.stadiumx.common.domain.BaseEntity.class.getDeclaredField("createdAt");
        createdField.setAccessible(true);
        createdField.set(e, createdAt);
        var updatedField = com.stadiumx.common.domain.BaseEntity.class.getDeclaredField("updatedAt");
        updatedField.setAccessible(true);
        updatedField.set(e, createdAt);

        e.setOwnerUserId(ownerUserId);
        e.setOwnerFirebaseUid(ownerUid);
        e.setTicketCode(code);
        e.setBookingReference("BK-" + code);
        e.setEventId("evt-1");
        e.setEventTitle("Match " + code);
        e.setStadiumId(stadiumId);
        e.setStadiumCode(stadiumCode);
        e.setVenueName(venueName);
        e.setSeatLabel(seatLabel);
        e.setTierLabel("CAT1");
        e.setGateCode(gateCode);
        e.setTicketStatus(status);
        e.setProvenanceStatus("UNVERIFIED");
        e.setQrTokenHash("secret_hash_should_never_leak");
        e.setExpiresAt(expiresAt);
        return e;
    }
}
