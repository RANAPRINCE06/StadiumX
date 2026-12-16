package com.stadiumx.ticketing.internal;

import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.ticketing.api.CustomerTicketWalletService;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import com.stadiumx.ticketing.infrastructure.persistence.CustomerTicketRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomerTicketWalletServiceImpl implements CustomerTicketWalletService {

    private static final int MAX_PAGE_SIZE = 100;

    private final CustomerTicketRepository ticketRepository;
    private final UserPublicService userPublicService;
    private final StadiumPublicService stadiumPublicService;

    public CustomerTicketWalletServiceImpl(
            CustomerTicketRepository ticketRepository,
            UserPublicService userPublicService,
            StadiumPublicService stadiumPublicService
    ) {
        this.ticketRepository = ticketRepository;
        this.userPublicService = userPublicService;
        this.stadiumPublicService = stadiumPublicService;
    }

    @Override
    @Transactional(readOnly = true)
    public CustomerTicketPageDto getWalletTicketsForUser(
            String firebaseUid,
            CustomerTicketStatus statusFilter,
            UUID stadiumId,
            int page,
            int size
    ) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        Instant now = Instant.now();

        Map<UUID, StadiumDto> stadiumCache = new HashMap<>();
        List<CustomerTicketDto> filtered = ticketRepository
                .findByOwnerUserIdOrderByCreatedAtDesc(owner.id())
                .stream()
                .filter(entity -> stadiumId == null || stadiumId.equals(entity.getStadiumId()))
                .map(entity -> toSafeDto(entity, now, stadiumCache))
                .filter(dto -> statusFilter == null || dto.status() == statusFilter)
                .toList();

        long totalItems = filtered.size();
        int totalPages = totalItems == 0 ? 0 : (int) Math.ceil((double) totalItems / safeSize);
        int fromIndex = Math.min(safePage * safeSize, filtered.size());
        int toIndex = Math.min(fromIndex + safeSize, filtered.size());

        return new CustomerTicketPageDto(
                filtered.subList(fromIndex, toIndex),
                safePage,
                safeSize,
                totalItems,
                totalPages
        );
    }

    @Override
    @Transactional(readOnly = true)
    public CustomerTicketDto getWalletTicketByIdForUser(String firebaseUid, UUID ticketId) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        CustomerTicketEntity entity = ticketRepository
                .findByIdAndOwnerUserId(ticketId, owner.id())
                .orElseThrow(() -> new ResourceNotFoundException("CustomerTicket", ticketId));
        return toSafeDto(entity, Instant.now(), new HashMap<>());
    }

    private UserProfileDto resolveAuthenticatedUser(String firebaseUid) {
        if (firebaseUid == null || firebaseUid.isBlank()) {
            throw new UnauthorizedException("Authentication required to access ticket wallet");
        }
        return userPublicService.findByFirebaseUid(firebaseUid.trim())
                .orElseThrow(() -> new UnauthorizedException("Authenticated user record not found"));
    }

    private CustomerTicketDto toSafeDto(
            CustomerTicketEntity entity,
            Instant now,
            Map<UUID, StadiumDto> stadiumCache
    ) {
        CustomerTicketStatus effectiveStatus = resolveEffectiveStatus(entity, now);
        String provenance = normalizeProvenance(entity.getProvenanceStatus());

        String stadiumCode = entity.getStadiumCode();
        String venueName = entity.getVenueName();
        if (entity.getStadiumId() != null && (stadiumCode == null || venueName == null)) {
            StadiumDto resolvedStadium = stadiumCache.computeIfAbsent(entity.getStadiumId(), id -> {
                try {
                    return stadiumPublicService.getStadiumById(id);
                } catch (ResourceNotFoundException ex) {
                    return null;
                }
            });
            if (resolvedStadium != null) {
                if (stadiumCode == null) stadiumCode = resolvedStadium.code();
                if (venueName == null) venueName = resolvedStadium.name();
            }
        }

        return new CustomerTicketDto(
                entity.getId(),
                entity.getTicketCode(),
                entity.getBookingReference(),
                entity.getEventId(),
                entity.getEventTitle(),
                entity.getEventStartsAt(),
                entity.getStadiumId(),
                stadiumCode,
                venueName,
                entity.getSeatingSectionId(),
                entity.getOfficialSeatId(),
                entity.getSectionLabel(),
                entity.getSeatLabel(),
                entity.getTierLabel(),
                entity.getGateCode(),
                effectiveStatus,
                provenance,
                entity.getExpiresAt(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }

    static CustomerTicketStatus resolveEffectiveStatus(CustomerTicketEntity entity, Instant now) {
        CustomerTicketStatus stored;
        try {
            stored = CustomerTicketStatus.valueOf(
                    entity.getTicketStatus() != null ? entity.getTicketStatus().trim().toUpperCase() : "VALID"
            );
        } catch (IllegalArgumentException ex) {
            stored = CustomerTicketStatus.VALID;
        }
        if (stored == CustomerTicketStatus.VALID
                && entity.getExpiresAt() != null
                && entity.getExpiresAt().isBefore(now)) {
            return CustomerTicketStatus.EXPIRED;
        }
        return stored;
    }

    private static String normalizeProvenance(String raw) {
        if (raw == null || raw.isBlank()) {
            return "UNVERIFIED";
        }
        return raw.trim().toUpperCase();
    }
}
