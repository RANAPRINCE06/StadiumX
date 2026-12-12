package com.stadiumx.ticketing.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import com.stadiumx.ticketing.api.dto.OfficialSeatInventoryDto;
import com.stadiumx.ticketing.api.dto.RegisterOfficialSeatCommand;
import com.stadiumx.ticketing.infrastructure.persistence.OfficialSeatInventoryRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OfficialSeatInventoryServiceImpl implements OfficialSeatInventoryService {

    static final int DEFAULT_AVAILABILITY_TTL_SECONDS = 300;
    private static final Set<String> PUBLIC_PROVENANCE = Set.of("VERIFIED", "PUBLISHED");
    private static final Set<String> ALLOWED_TRANSITIONS = Set.of(
            "PENDING_VERIFICATION", "VERIFIED", "PUBLISHED", "REJECTED", "WITHDRAWN"
    );
    private static final Set<String> ALLOWED_SPATIAL_TYPES = Set.of(
            "SEATING_SECTION", "NAVIGATION_NODE", "VENUE_3D_ANCHOR"
    );
    private static final List<String> DISALLOWED_PREVIEW_PREFIXES = List.of(
            "PREVIEW-", "ESTIMATED-", "VISUAL-"
    );

    private final OfficialSeatInventoryRepository seatRepository;
    private final Clock clock;

    @Autowired
    public OfficialSeatInventoryServiceImpl(OfficialSeatInventoryRepository seatRepository) {
        this(seatRepository, Clock.systemUTC());
    }

    public OfficialSeatInventoryServiceImpl(OfficialSeatInventoryRepository seatRepository, Clock clock) {
        this.seatRepository = seatRepository;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Override
    @Transactional(readOnly = true)
    public List<OfficialSeatInventoryDto> getPublishedSeatsForStadium(UUID stadiumId, String eventId) {
        return seatRepository.findPublishedByStadiumId(stadiumId, normalizeOptional(eventId))
                .stream()
                .filter(seat -> isPublicProvenance(seat.getProvenanceStatus()))
                .map(this::toDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<OfficialSeatInventoryDto> getAllSeatsForOperator(UUID stadiumId, String eventId) {
        return seatRepository.findAllByStadiumIdForOperator(stadiumId, normalizeOptional(eventId))
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean existsByStadiumAndSeatCode(UUID stadiumId, String officialSeatCode) {
        if (stadiumId == null || officialSeatCode == null || officialSeatCode.isBlank()) {
            return false;
        }
        return seatRepository.existsByStadiumIdAndOfficialSeatCodeIgnoreCase(stadiumId, officialSeatCode.trim());
    }

    @Override
    @Transactional
    public List<UUID> registerPendingSeatsFromOnboarding(
            UUID stadiumId,
            String submittedBy,
            List<RegisterOfficialSeatCommand> seats
    ) {
        if (stadiumId == null) {
            throw new BusinessValidationException("Stadium ID is required for official seat registration");
        }
        if (seats == null || seats.isEmpty()) {
            return List.of();
        }

        List<OfficialSeatInventoryEntity> toSave = new ArrayList<>(seats.size());
        Set<String> seenCodes = new HashSet<>();

        for (RegisterOfficialSeatCommand cmd : seats) {
            if (cmd == null) {
                throw new BusinessValidationException("Seat command cannot be null");
            }
            if (cmd.seatingSectionId() == null) {
                throw new BusinessValidationException("Every official seat requires a resolved seatingSectionId");
            }
            String sectionCode = requireNonBlank(cmd.sectionCode(), "sectionCode", 32);
            String rowCode = requireNonBlank(cmd.rowCode(), "rowCode", 16);
            String seatNumber = requireNonBlank(cmd.seatNumber(), "seatNumber", 32);
            String officialCode = validateOfficialSeatCode(cmd.officialSeatCode());
            String normalizedKey = officialCode.toUpperCase(Locale.ROOT);

            if (!seenCodes.add(normalizedKey)) {
                throw new BusinessValidationException("Duplicate officialSeatCode in package: " + officialCode);
            }
            if (seatRepository.existsByStadiumIdAndOfficialSeatCodeIgnoreCase(stadiumId, officialCode)) {
                throw new BusinessValidationException(
                        "Official seat code already exists in stadium inventory: " + officialCode);
            }

            String spatialType = normalizeOptional(cmd.spatialObjectType());
            if (spatialType != null) {
                spatialType = spatialType.toUpperCase(Locale.ROOT);
                if (!ALLOWED_SPATIAL_TYPES.contains(spatialType)) {
                    throw new BusinessValidationException("Unsupported spatialObjectType: " + spatialType);
                }
            }

            OfficialSeatInventoryEntity entity = new OfficialSeatInventoryEntity();
            entity.setStadiumId(stadiumId);
            entity.setSeatingSectionId(cmd.seatingSectionId());
            entity.setSectionCode(sectionCode);
            entity.setRowCode(rowCode);
            entity.setSeatNumber(seatNumber);
            entity.setOfficialSeatCode(officialCode);
            entity.setSpatialObjectId(cmd.spatialObjectId());
            entity.setSpatialObjectType(spatialType);
            entity.setProviderCode(normalizeOptional(cmd.providerCode()));
            entity.setExternalSeatRef(normalizeOptional(cmd.externalSeatRef()));
            entity.setSourceAttribution(normalizeOptional(cmd.sourceAttribution()));
            // Security invariant: onboarding imports MUST remain non-public until verified/published
            entity.setProvenanceStatus("PENDING_VERIFICATION");
            entity.setAvailabilityStatus("UNKNOWN");
            entity.setCreatedBy(normalizeOptional(submittedBy));
            toSave.add(entity);
        }

        List<OfficialSeatInventoryEntity> saved = seatRepository.saveAll(toSave);
        return saved.stream().map(OfficialSeatInventoryEntity::getId).toList();
    }

    @Override
    @Transactional
    public void transitionSeatsProvenance(List<UUID> seatIds, String targetProvenance, String actor) {
        if (seatIds == null || seatIds.isEmpty()) {
            return;
        }
        String normalizedTarget = requireNonBlank(targetProvenance, "targetProvenance", 32)
                .toUpperCase(Locale.ROOT);
        if (!ALLOWED_TRANSITIONS.contains(normalizedTarget)) {
            throw new BusinessValidationException("Unsupported seat provenance transition: " + targetProvenance);
        }

        List<OfficialSeatInventoryEntity> seats = seatRepository.findAllById(seatIds);
        if (seats.size() != seatIds.size()) {
            throw new ResourceNotFoundException("OfficialSeatInventory batch", seatIds.toString());
        }

        Instant now = Instant.now(clock);
        String normalizedActor = normalizeOptional(actor);
        for (OfficialSeatInventoryEntity seat : seats) {
            seat.setProvenanceStatus(normalizedTarget);
            if ("VERIFIED".equals(normalizedTarget)) {
                seat.setVerifiedBy(normalizedActor);
                seat.setVerifiedAt(now);
            } else if ("PUBLISHED".equals(normalizedTarget)) {
                if (seat.getVerifiedAt() == null) {
                    seat.setVerifiedBy(normalizedActor);
                    seat.setVerifiedAt(now);
                }
                seat.setPublishedBy(normalizedActor);
                seat.setPublishedAt(now);
            }
        }
        seatRepository.saveAll(seats);
    }

    @Override
    @Transactional(readOnly = true)
    public long countPublishedSeats(UUID stadiumId) {
        return seatRepository.countPublishedByStadiumId(stadiumId);
    }

    @Override
    @Transactional(readOnly = true)
    public long countUnpublishedSeats(UUID stadiumId) {
        return seatRepository.countUnpublishedByStadiumId(stadiumId);
    }

    public static String validateOfficialSeatCode(String officialSeatCode) {
        String code = requireNonBlank(officialSeatCode, "officialSeatCode", 64);
        String upper = code.toUpperCase(Locale.ROOT);
        for (String disallowed : DISALLOWED_PREVIEW_PREFIXES) {
            if (upper.startsWith(disallowed)) {
                throw new BusinessValidationException(
                        "Visual preview identifier '" + code
                                + "' cannot be registered as official bookable seat inventory.");
            }
        }
        return code;
    }

    private OfficialSeatInventoryDto toDto(OfficialSeatInventoryEntity entity) {
        Instant updatedAt = entity.getAvailabilityUpdatedAt();
        boolean fresh = updatedAt != null
                && !updatedAt.plusSeconds(DEFAULT_AVAILABILITY_TTL_SECONDS).isBefore(Instant.now(clock));
        return new OfficialSeatInventoryDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getEventId(),
                entity.getSeatingSectionId(),
                entity.getSectionCode(),
                entity.getRowCode(),
                entity.getSeatNumber(),
                entity.getOfficialSeatCode(),
                entity.getSpatialObjectId(),
                entity.getSpatialObjectType(),
                entity.getProviderCode(),
                entity.getExternalSeatRef(),
                entity.getSourceAttribution(),
                entity.getProvenanceStatus(),
                entity.getAvailabilityStatus(),
                updatedAt,
                fresh,
                entity.getCreatedBy(),
                entity.getVerifiedBy(),
                entity.getPublishedBy(),
                entity.getCreatedAt()
        );
    }

    private static boolean isPublicProvenance(String provenanceStatus) {
        return provenanceStatus != null && PUBLIC_PROVENANCE.contains(provenanceStatus.toUpperCase(Locale.ROOT));
    }

    private static String requireNonBlank(String value, String fieldName, int maxLength) {
        if (value == null || value.isBlank()) {
            throw new BusinessValidationException(fieldName + " is required");
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new BusinessValidationException(fieldName + " exceeds max length " + maxLength);
        }
        return trimmed;
    }

    private static String normalizeOptional(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
