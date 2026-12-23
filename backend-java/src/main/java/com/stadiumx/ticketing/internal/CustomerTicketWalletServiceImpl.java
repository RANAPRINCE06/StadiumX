package com.stadiumx.ticketing.internal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.matches.api.MatchPublicService;
import com.stadiumx.matches.api.dto.MatchAnnouncementDto;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.stadiums.api.SpatialMappingService;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SpatialGateMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialSeatMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialSectionMappingDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.StadiumSpatialMappingBundleDto;
import com.stadiumx.ticketing.api.CustomerTicketWalletService;
import com.stadiumx.ticketing.api.TicketCredentialValidationProvider;
import com.stadiumx.ticketing.api.TicketCredentialValidationProvider.GateCredentialCheckResult;
import com.stadiumx.ticketing.api.TicketCredentialValidationProvider.PresentedCredentialSnapshot;
import com.stadiumx.ticketing.api.TicketCredentialValidationProvider.ValidationOutcome;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketQrCredentialDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import com.stadiumx.ticketing.api.dto.GateValidationOutcome;
import com.stadiumx.ticketing.api.dto.GateValidationRequest;
import com.stadiumx.ticketing.api.dto.GateValidationResultDto;
import com.stadiumx.ticketing.api.dto.LinkTicketCommand;
import com.stadiumx.ticketing.api.dto.TicketMatchdayResolutionDto;
import com.stadiumx.ticketing.api.dto.TicketValidationAuditDto;
import com.stadiumx.ticketing.infrastructure.persistence.CustomerTicketRepository;
import com.stadiumx.ticketing.infrastructure.persistence.PaymentReconciliationRepository;
import com.stadiumx.ticketing.infrastructure.persistence.TicketValidationAuditRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.PaymentReconciliationEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketValidationAuditEntity;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import com.stadiumx.users.api.dto.UserRole;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomerTicketWalletServiceImpl implements CustomerTicketWalletService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> VERIFIED_PROVENANCE = Set.of("VERIFIED", "PUBLISHED");

    private final CustomerTicketRepository ticketRepository;
    private final UserPublicService userPublicService;
    private final StadiumPublicService stadiumPublicService;
    private final MatchPublicService matchPublicService;
    private final SpatialMappingService spatialMappingService;
    private final TicketCredentialValidationProvider credentialValidator;
    private final TicketCredentialService ticketCredentialService;
    private final TicketValidationAuditRepository auditRepository;
    private final PaymentReconciliationRepository paymentReconciliationRepository;
    private final ObjectMapper objectMapper;

    public CustomerTicketWalletServiceImpl(
            CustomerTicketRepository ticketRepository,
            UserPublicService userPublicService,
            StadiumPublicService stadiumPublicService
    ) {
        this(ticketRepository, userPublicService, stadiumPublicService, null, null, null, null, null, null, null);
    }

    public CustomerTicketWalletServiceImpl(
            CustomerTicketRepository ticketRepository,
            UserPublicService userPublicService,
            StadiumPublicService stadiumPublicService,
            MatchPublicService matchPublicService,
            SpatialMappingService spatialMappingService,
            TicketCredentialValidationProvider credentialValidator,
            TicketCredentialService ticketCredentialService,
            TicketValidationAuditRepository auditRepository
    ) {
        this(
                ticketRepository,
                userPublicService,
                stadiumPublicService,
                matchPublicService,
                spatialMappingService,
                credentialValidator,
                ticketCredentialService,
                auditRepository,
                null,
                new ObjectMapper()
        );
    }

    @Autowired
    public CustomerTicketWalletServiceImpl(
            CustomerTicketRepository ticketRepository,
            UserPublicService userPublicService,
            StadiumPublicService stadiumPublicService,
            MatchPublicService matchPublicService,
            SpatialMappingService spatialMappingService,
            TicketCredentialValidationProvider credentialValidator,
            TicketCredentialService ticketCredentialService,
            TicketValidationAuditRepository auditRepository,
            PaymentReconciliationRepository paymentReconciliationRepository,
            ObjectMapper objectMapper
    ) {
        this.ticketRepository = ticketRepository;
        this.userPublicService = userPublicService;
        this.stadiumPublicService = stadiumPublicService;
        this.matchPublicService = matchPublicService;
        this.spatialMappingService = spatialMappingService;
        this.credentialValidator = credentialValidator;
        this.ticketCredentialService = ticketCredentialService;
        this.auditRepository = auditRepository;
        this.paymentReconciliationRepository = paymentReconciliationRepository;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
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

    @Override
    @Transactional(noRollbackFor = BusinessValidationException.class)
    public CustomerTicketDto linkMatchTicket(String firebaseUid, LinkTicketCommand command) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        if (matchPublicService == null || credentialValidator == null || ticketCredentialService == null) {
            throw new IllegalStateException("Ticket linking dependencies are not initialized");
        }
        if (command == null || command.matchId() == null || command.ticketCredential() == null) {
            throw new BusinessValidationException("matchId and ticketCredential are required");
        }

        MatchSummaryDto match = matchPublicService.findPublicMatchSummary(command.matchId())
                .orElseThrow(() -> new ResourceNotFoundException("Match", command.matchId()));
        if ("CANCELLED".equalsIgnoreCase(match.matchStatus())) {
            throw new BusinessValidationException("Tickets cannot be linked to a cancelled match.");
        }

        String rawCredential = command.ticketCredential().trim();
        String fingerprint = TicketCredentialService.sha256Hex(
                "LINK|" + rawCredential.toUpperCase(Locale.ROOT)
        );
        if (ticketRepository.existsByCredentialFingerprint(fingerprint)) {
            recordAudit(
                    null,
                    owner,
                    "DUPLICATE_BLOCKED",
                    "REJECTED",
                    normalizeOptional(command.providerCode()),
                    "Duplicate ticket credential registration blocked for match " + match.matchCode()
            );
            throw new BusinessValidationException("This ticket credential has already been linked to an account.");
        }

        ValidationOutcome outcome = credentialValidator.validateTicketCredential(
                command,
                match.stadiumId(),
                match.matchCode()
        );
        if (!outcome.accepted()) {
            recordAudit(
                    null,
                    owner,
                    "CREDENTIAL_REJECTED",
                    "REJECTED",
                    outcome.providerCode(),
                    outcome.message()
            );
            throw new BusinessValidationException(outcome.message());
        }

        String generatedTicketCode = ticketCredentialService.generateUniqueTicketCode();
        while (ticketRepository.existsByTicketCodeIgnoreCase(generatedTicketCode)) {
            generatedTicketCode = ticketCredentialService.generateUniqueTicketCode();
        }

        CustomerTicketEntity entity = new CustomerTicketEntity();
        entity.setOwnerUserId(owner.id());
        entity.setOwnerFirebaseUid(owner.firebaseUid());
        entity.setTicketCode(generatedTicketCode);
        entity.setBookingReference(
                normalizeOptional(command.bookingReference()) != null
                        ? command.bookingReference().trim()
                        : "LINK-" + match.matchCode()
        );
        entity.setMatchId(match.id());
        entity.setEventId(match.matchCode());
        entity.setEventTitle(match.title());
        entity.setEventStartsAt(match.scheduledStartAt());
        entity.setStadiumId(match.stadiumId());
        entity.setStadiumCode(match.stadiumCode());
        entity.setVenueName(match.venueName());
        entity.setSeatingSectionId(outcome.matchedSectionId());
        entity.setOfficialSeatId(outcome.matchedOfficialSeatId());
        entity.setSectionLabel(outcome.standName() != null ? outcome.standName() : outcome.sectionCode());
        entity.setSeatLabel(formatSeatLabel(outcome.rowCode(), outcome.seatNumber(), command.officialSeatCode()));
        entity.setTierLabel(outcome.tierLabel());
        entity.setGateCode(outcome.recommendedGateCode());
        entity.setTicketStatus("VALID");
        entity.setProvenanceStatus(
                "VERIFIED".equalsIgnoreCase(outcome.validationStatus()) ? "VERIFIED" : "UNVERIFIED"
        );
        entity.setCredentialFingerprint(fingerprint);
        entity.setMaskedCredential(maskCredential(rawCredential));
        entity.setValidationStatus(outcome.validationStatus());
        entity.setStandName(outcome.standName());
        entity.setSectionCode(outcome.sectionCode());
        entity.setBlockCode(outcome.blockCode());
        entity.setRowCode(outcome.rowCode());
        entity.setSeatNumber(outcome.seatNumber());
        entity.setRecommendedGateCode(outcome.recommendedGateCode());
        entity.setRecommendedGateId(outcome.recommendedGateId());
        entity.setSpatialProvenanceStatus(outcome.spatialProvenanceStatus());
        entity.setQrTokenHash(ticketCredentialService.generateProtectedQrTokenHash(
                generatedTicketCode,
                owner.id(),
                match.matchCode(),
                outcome.matchedOfficialSeatId() != null ? outcome.matchedOfficialSeatId() : match.stadiumId()
        ));

        CustomerTicketEntity saved = ticketRepository.save(entity);
        recordAudit(
                saved.getId(),
                owner,
                "VERIFIED".equalsIgnoreCase(outcome.validationStatus()) ? "LINK_VERIFIED" : "SEAT_RESOLVED",
                outcome.validationStatus(),
                outcome.providerCode(),
                outcome.message()
        );

        return toSafeDto(saved, Instant.now(), new HashMap<>());
    }

    @Override
    @Transactional(readOnly = true)
    public TicketMatchdayResolutionDto getTicketMatchdayResolution(
            String firebaseUid,
            UUID ticketId,
            boolean isPrivilegedStaff
    ) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        CustomerTicketEntity entity = ticketRepository
                .findByIdAndOwnerUserId(ticketId, owner.id())
                .orElseThrow(() -> new ResourceNotFoundException("CustomerTicket", ticketId));

        CustomerTicketDto ticketDto = toSafeDto(entity, Instant.now(), new HashMap<>());

        MatchSummaryDto match = (entity.getMatchId() != null && matchPublicService != null)
                ? matchPublicService.findPublicMatchSummary(entity.getMatchId()).orElse(null)
                : null;
        List<MatchAnnouncementDto> announcements = (match != null && matchPublicService != null)
                ? matchPublicService.getActiveAnnouncementsForMatch(match.id())
                : List.of();

        UUID stadiumId = entity.getStadiumId() != null
                ? entity.getStadiumId()
                : (match != null ? match.stadiumId() : null);

        StadiumDto stadium = null;
        StadiumSpatialMappingBundleDto spatial = null;
        List<StadiumFacilityDto> facilities = List.of();
        List<NavigationNodeDto> verifiedNodes = List.of();

        if (stadiumId != null) {
            try {
                stadium = stadiumPublicService.getStadiumById(stadiumId);
            } catch (ResourceNotFoundException ignored) {
                stadium = null;
            }
            if (spatialMappingService != null) {
                spatial = spatialMappingService.getPublicSpatialMappings(stadiumId, null);
            }
            facilities = stadiumPublicService.getFacilitiesByStadiumId(stadiumId, null)
                    .stream()
                    .filter(f -> isVerifiedProvenance(f.provenanceStatus()))
                    .toList();
            verifiedNodes = stadiumPublicService.getNavigationNodesByStadiumId(stadiumId, null, false);
        }

        SpatialSectionMappingDto matchedSection = resolveVerifiedSection(entity, spatial);
        SpatialSeatMappingDto matchedSeat = resolveVerifiedSeat(entity, spatial);
        SpatialGateMappingDto recommendedGate = resolveVerifiedGate(entity, matchedSection, spatial);

        boolean hasVerifiedGate = recommendedGate != null && isVerifiedProvenance(recommendedGate.provenanceStatus());
        boolean authoritativeNav = hasVerifiedGate && !verifiedNodes.isEmpty();

        String spatialProvenance = matchedSeat != null
                ? matchedSeat.provenanceStatus()
                : matchedSection != null
                        ? matchedSection.provenanceStatus()
                        : hasVerifiedGate
                                ? recommendedGate.provenanceStatus()
                                : (stadium != null && "NMS-AHM".equalsIgnoreCase(stadium.code()) ? "ESTIMATED" : "UNVERIFIED");

        String disclosure = buildDisclosureMessage(ticketDto, matchedSection, recommendedGate, matchedSeat, authoritativeNav);

        List<String> travelModes = new ArrayList<>();
        travelModes.add("WALK");
        travelModes.add("WHEELCHAIR");
        if (isPrivilegedStaff) {
            travelModes.add("STAFF_ONLY");
            travelModes.add("EMERGENCY");
        }

        return new TicketMatchdayResolutionDto(
                ticketDto,
                match,
                stadium,
                announcements,
                matchedSection,
                recommendedGate,
                matchedSeat,
                facilities,
                authoritativeNav,
                spatialProvenance,
                disclosure,
                travelModes
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<TicketValidationAuditDto> getTicketValidationHistory(String firebaseUid, UUID ticketId) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        ticketRepository.findByIdAndOwnerUserId(ticketId, owner.id())
                .orElseThrow(() -> new ResourceNotFoundException("CustomerTicket", ticketId));
        if (auditRepository == null) {
            return List.of();
        }
        return auditRepository
                .findByCustomerTicketIdOrderByCreatedAtDesc(ticketId)
                .stream()
                .map(CustomerTicketWalletServiceImpl::toAuditDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public CustomerTicketQrCredentialDto getTicketQrCredential(String firebaseUid, UUID ticketId) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        CustomerTicketEntity entity = ticketRepository
                .findByIdAndOwnerUserId(ticketId, owner.id())
                .orElseThrow(() -> new ResourceNotFoundException("CustomerTicket", ticketId));

        CustomerTicketStatus effectiveStatus = resolveEffectiveStatus(entity, Instant.now());
        if (effectiveStatus != CustomerTicketStatus.VALID) {
            throw new BusinessValidationException(
                    "Entry QR credential is unavailable because ticket status is " + effectiveStatus.name() + "."
            );
        }

        if (entity.getPaymentReconciliationId() != null && paymentReconciliationRepository != null) {
            PaymentReconciliationEntity rec = paymentReconciliationRepository
                    .findById(entity.getPaymentReconciliationId())
                    .orElse(null);
            if (rec == null || !"SUCCEEDED".equalsIgnoreCase(rec.getPaymentStatus())
                    || !"ISSUED".equalsIgnoreCase(rec.getIssuanceStatus())) {
                throw new BusinessValidationException(
                        "Entry QR credential cannot be unlocked until payment reconciliation is SUCCEEDED and ISSUED."
                );
            }
        }

        if (entity.getCredentialSalt() == null || ticketCredentialService == null) {
            throw new BusinessValidationException(
                    "This ticket was linked externally and does not carry a StadiumX-minted cryptographic QR credential."
            );
        }

        UUID anchorId = entity.getOfficialSeatId() != null ? entity.getOfficialSeatId() : entity.getStadiumId();
        String derivedSignature = ticketCredentialService.deriveSignedQrSignature(
                entity.getTicketCode(),
                entity.getCredentialSalt(),
                entity.getOwnerUserId(),
                entity.getEventId(),
                anchorId
        );
        String qrPayload = TicketCredentialService.buildCompactSignedQrPayloadJson(
                entity.getTicketCode(),
                entity.getEventId(),
                derivedSignature
        );
        String masked = entity.getMaskedCredential() != null
                ? entity.getMaskedCredential()
                : TicketCredentialService.maskTicketCredential(entity.getTicketCode());

        return new CustomerTicketQrCredentialDto(
                entity.getId(),
                entity.getTicketCode(),
                masked,
                qrPayload,
                "STADIUMX_ISSUED",
                entity.getEventTitle(),
                entity.getStadiumCode(),
                entity.getVenueName(),
                entity.getSectionCode() != null ? entity.getSectionCode() : entity.getSectionLabel(),
                entity.getSeatLabel(),
                entity.getRecommendedGateCode() != null ? entity.getRecommendedGateCode() : entity.getGateCode(),
                effectiveStatus,
                entity.getExpiresAt()
        );
    }

    @Override
    @Transactional(noRollbackFor = {UnauthorizedException.class, BusinessValidationException.class})
    public GateValidationResultDto validateTicketForGateEntry(
            String staffFirebaseUid,
            GateValidationRequest request
    ) {
        UserProfileDto staff = resolveAuthenticatedUser(staffFirebaseUid);
        if (staff.role() != UserRole.STAFF && staff.role() != UserRole.COMMAND_ADMIN) {
            recordGateAudit(null, null, staff, request != null ? normalizeOptional(request.gateCode()) : null,
                    request != null ? request.matchId() : null, "GATE_UNAUTHORIZED", "REJECTED",
                    "UNAUTHORIZED", "STADIUMX_GATE", "Non-staff role attempted turnstile ticket validation.");
            throw new UnauthorizedException("STAFF or COMMAND_ADMIN role is required for gate ticket validation.");
        }
        if (request == null || request.qrPayloadOrCredential() == null || request.qrPayloadOrCredential().isBlank()) {
            throw new BusinessValidationException("QR payload or ticket credential is required for gate validation.");
        }
        if (credentialValidator == null) {
            throw new IllegalStateException("Credential validator is unavailable.");
        }

        ParsedGateScanInput parsed = parseGateScanInput(request.qrPayloadOrCredential());
        String gateCode = normalizeOptional(request.gateCode());
        if (gateCode == null) {
            gateCode = "UNASSIGNED-GATE";
        }

        String scannerMatchCode = null;
        if (request.matchId() != null && matchPublicService != null) {
            scannerMatchCode = matchPublicService.findPublicMatchSummary(request.matchId())
                    .map(MatchSummaryDto::matchCode)
                    .orElse(null);
        }

        CustomerTicketEntity ticket = null;
        if (parsed.ticketCode() != null) {
            ticket = ticketRepository.findByTicketCodeIgnoreCase(parsed.ticketCode()).orElse(null);
        }
        if (ticket == null && parsed.rawCredential() != null) {
            String linkFp = TicketCredentialService.sha256Hex(
                    "LINK|" + parsed.rawCredential().trim().toUpperCase(Locale.ROOT)
            );
            ticket = ticketRepository.findByCredentialFingerprint(linkFp).orElse(null);
        }

        PaymentReconciliationEntity rec = (ticket != null
                && ticket.getPaymentReconciliationId() != null
                && paymentReconciliationRepository != null)
                ? paymentReconciliationRepository.findById(ticket.getPaymentReconciliationId()).orElse(null)
                : null;

        PresentedCredentialSnapshot snapshot = ticket == null ? null : new PresentedCredentialSnapshot(
                ticket.getId(),
                ticket.getTicketCode(),
                ticket.getOwnerUserId(),
                ticket.getPaymentReconciliationId(),
                rec != null ? rec.getPaymentStatus() : null,
                rec != null ? rec.getIssuanceStatus() : null,
                ticket.getMatchId(),
                ticket.getEventId(),
                ticket.getStadiumId(),
                ticket.getOfficialSeatId(),
                ticket.getCredentialSalt(),
                ticket.getCredentialFingerprint(),
                resolveEffectiveStatus(ticket, Instant.now()).name(),
                ticket.getValidationStatus(),
                ticket.getExpiresAt()
        );

        Instant now = Instant.now();
        GateCredentialCheckResult check = credentialValidator.verifyPresentedCredential(
                snapshot,
                parsed.signature(),
                parsed.rawCredential(),
                request.stadiumId(),
                request.matchId(),
                scannerMatchCode,
                now
        );

        if (check.accepted() && ticket != null) {
            int claimed = ticketRepository.claimTicketForGateEntry(
                    ticket.getId(),
                    now,
                    gateCode,
                    staff.firebaseUid()
            );
            if (claimed == 0) {
                CustomerTicketEntity winningState = ticketRepository.findById(ticket.getId()).orElse(ticket);
                recordGateAudit(
                        ticket.getId(),
                        ticket.getTicketCode(),
                        staff,
                        gateCode,
                        ticket.getMatchId() != null ? ticket.getMatchId() : request.matchId(),
                        "GATE_ALREADY_USED",
                        "REJECTED",
                        GateValidationOutcome.ALREADY_USED.name(),
                        check.verificationSource(),
                        "Concurrent duplicate entry blocked: ticket already claimed at a turnstile."
                );
                return new GateValidationResultDto(
                        GateValidationOutcome.ALREADY_USED,
                        "USED",
                        check.verificationSource(),
                        "Concurrent duplicate entry blocked: this ticket pass has already been used.",
                        ticket.getId(),
                        ticket.getTicketCode(),
                        ticket.getMaskedCredential(),
                        ticket.getEventTitle(),
                        ticket.getMatchId(),
                        ticket.getStadiumId(),
                        ticket.getStadiumCode(),
                        ticket.getSectionCode() != null ? ticket.getSectionCode() : ticket.getSectionLabel(),
                        ticket.getSeatLabel(),
                        ticket.getRecommendedGateCode() != null ? ticket.getRecommendedGateCode() : ticket.getGateCode(),
                        winningState.getValidatedGateCode(),
                        winningState.getValidatedAt(),
                        rec != null ? rec.getPaymentStatus() : null,
                        rec != null ? rec.getIssuanceStatus() : null
                );
            }

            recordGateAudit(
                    ticket.getId(),
                    ticket.getTicketCode(),
                    staff,
                    gateCode,
                    ticket.getMatchId() != null ? ticket.getMatchId() : request.matchId(),
                    "GATE_ACCEPTED",
                    "VERIFIED",
                    GateValidationOutcome.ACCEPTED.name(),
                    check.verificationSource(),
                    check.message()
            );

            return new GateValidationResultDto(
                    GateValidationOutcome.ACCEPTED,
                    "USED",
                    check.verificationSource(),
                    check.message(),
                    ticket.getId(),
                    ticket.getTicketCode(),
                    ticket.getMaskedCredential(),
                    ticket.getEventTitle(),
                    ticket.getMatchId(),
                    ticket.getStadiumId(),
                    ticket.getStadiumCode(),
                    ticket.getSectionCode() != null ? ticket.getSectionCode() : ticket.getSectionLabel(),
                    ticket.getSeatLabel(),
                    ticket.getRecommendedGateCode() != null ? ticket.getRecommendedGateCode() : ticket.getGateCode(),
                    gateCode,
                    now,
                    rec != null ? rec.getPaymentStatus() : null,
                    rec != null ? rec.getIssuanceStatus() : null
            );
        }

        String auditAction = switch (check.outcome()) {
            case ALREADY_USED -> "GATE_ALREADY_USED";
            case WRONG_MATCH -> "GATE_WRONG_MATCH";
            case PAYMENT_NOT_CONFIRMED -> "GATE_PAYMENT_UNCONFIRMED";
            case EXPIRED -> "GATE_EXPIRED";
            case REVOKED -> "GATE_REVOKED";
            case UNAUTHORIZED -> "GATE_UNAUTHORIZED";
            default -> "GATE_REJECTED";
        };
        recordGateAudit(
                ticket != null ? ticket.getId() : null,
                ticket != null ? ticket.getTicketCode() : parsed.ticketCode(),
                staff,
                gateCode,
                request.matchId() != null ? request.matchId() : (ticket != null ? ticket.getMatchId() : null),
                auditAction,
                "REJECTED",
                check.outcome().name(),
                check.verificationSource(),
                check.message()
        );

        return new GateValidationResultDto(
                check.outcome(),
                ticket != null ? resolveEffectiveStatus(ticket, now).name() : "INVALID",
                check.verificationSource(),
                check.message(),
                ticket != null ? ticket.getId() : null,
                ticket != null ? ticket.getTicketCode() : parsed.ticketCode(),
                ticket != null ? ticket.getMaskedCredential() : null,
                ticket != null ? ticket.getEventTitle() : null,
                ticket != null ? ticket.getMatchId() : request.matchId(),
                ticket != null ? ticket.getStadiumId() : request.stadiumId(),
                ticket != null ? ticket.getStadiumCode() : null,
                ticket != null ? (ticket.getSectionCode() != null ? ticket.getSectionCode() : ticket.getSectionLabel()) : null,
                ticket != null ? ticket.getSeatLabel() : null,
                ticket != null ? (ticket.getRecommendedGateCode() != null ? ticket.getRecommendedGateCode() : ticket.getGateCode()) : null,
                ticket != null ? ticket.getValidatedGateCode() : null,
                ticket != null ? ticket.getValidatedAt() : null,
                rec != null ? rec.getPaymentStatus() : null,
                rec != null ? rec.getIssuanceStatus() : null
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<TicketValidationAuditDto> getRecentGateValidationHistory(String staffFirebaseUid) {
        UserProfileDto staff = resolveAuthenticatedUser(staffFirebaseUid);
        if (staff.role() != UserRole.STAFF && staff.role() != UserRole.COMMAND_ADMIN) {
            throw new UnauthorizedException("STAFF or COMMAND_ADMIN role is required to view gate validation logs.");
        }
        if (auditRepository == null) {
            return List.of();
        }
        return auditRepository.findTop50ByGateCodeIsNotNullOrderByCreatedAtDesc()
                .stream()
                .map(CustomerTicketWalletServiceImpl::toAuditDto)
                .toList();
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

        PaymentReconciliationEntity rec = (entity.getPaymentReconciliationId() != null
                && paymentReconciliationRepository != null)
                ? paymentReconciliationRepository.findById(entity.getPaymentReconciliationId()).orElse(null)
                : null;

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
                entity.getUpdatedAt(),
                entity.getMatchId(),
                entity.getMaskedCredential(),
                normalizeValidationStatus(entity.getValidationStatus()),
                entity.getStandName(),
                entity.getSectionCode(),
                entity.getBlockCode(),
                entity.getRowCode(),
                entity.getSeatNumber(),
                entity.getRecommendedGateCode(),
                entity.getRecommendedGateId(),
                entity.getSpatialProvenanceStatus(),
                entity.getPaymentReconciliationId(),
                rec != null ? rec.getPaymentStatus() : null,
                rec != null ? rec.getIssuanceStatus() : null,
                entity.getValidatedAt(),
                entity.getValidatedGateCode()
        );
    }

    private ParsedGateScanInput parseGateScanInput(String rawInput) {
        String trimmed = rawInput.trim();
        if (trimmed.startsWith("{")) {
            try {
                JsonNode root = objectMapper.readTree(trimmed);
                String tId = firstNonBlank(textOrNull(root, "tId"), textOrNull(root, "ticketId"), textOrNull(root, "ticketCode"));
                String sig = firstNonBlank(textOrNull(root, "sig"), textOrNull(root, "signature"), null);
                return new ParsedGateScanInput(tId, sig, sig);
            } catch (Exception ignored) {
                return new ParsedGateScanInput(null, null, trimmed);
            }
        }
        int colonIdx = trimmed.indexOf(':');
        if (colonIdx > 0) {
            String left = trimmed.substring(0, colonIdx).trim();
            String right = trimmed.substring(colonIdx + 1).trim();
            return new ParsedGateScanInput(left, right, trimmed);
        }
        if (trimmed.toUpperCase(Locale.ROOT).startsWith("STX-")) {
            return new ParsedGateScanInput(trimmed, null, trimmed);
        }
        return new ParsedGateScanInput(null, null, trimmed);
    }

    private static String textOrNull(JsonNode node, String key) {
        if (node == null || node.isMissingNode()) return null;
        JsonNode child = node.get(key);
        return (child != null && !child.isNull() && child.isValueNode() && !child.asText().isBlank())
                ? child.asText().trim()
                : null;
    }

    private static String firstNonBlank(String a, String b, String c) {
        if (a != null && !a.isBlank()) return a;
        if (b != null && !b.isBlank()) return b;
        if (c != null && !c.isBlank()) return c;
        return null;
    }

    private record ParsedGateScanInput(String ticketCode, String signature, String rawCredential) {
    }

    private static TicketValidationAuditDto toAuditDto(TicketValidationAuditEntity a) {
        return new TicketValidationAuditDto(
                a.getId(),
                a.getCustomerTicketId(),
                a.getActionType(),
                a.getValidationStatus(),
                a.getProviderCode(),
                a.getDetailMessage(),
                a.getCreatedAt(),
                a.getGateCode(),
                a.getMatchId(),
                a.getValidationOutcome(),
                a.getTicketCode()
        );
    }

    private void recordAudit(
            UUID ticketId,
            UserProfileDto owner,
            String actionType,
            String validationStatus,
            String providerCode,
            String detailMessage
    ) {
        recordGateAudit(ticketId, null, owner, null, null, actionType, validationStatus, null, providerCode, detailMessage);
    }

    private void recordGateAudit(
            UUID ticketId,
            String ticketCode,
            UserProfileDto actor,
            String gateCode,
            UUID matchId,
            String actionType,
            String validationStatus,
            String validationOutcome,
            String providerCode,
            String detailMessage
    ) {
        if (auditRepository == null) {
            return;
        }
        TicketValidationAuditEntity audit = new TicketValidationAuditEntity();
        audit.setCustomerTicketId(ticketId);
        audit.setTicketCode(ticketCode);
        audit.setActorUserId(actor.id());
        audit.setActorFirebaseUid(actor.firebaseUid());
        audit.setGateCode(gateCode);
        audit.setMatchId(matchId);
        audit.setActionType(actionType);
        audit.setValidationStatus(validationStatus);
        audit.setValidationOutcome(validationOutcome);
        audit.setProviderCode(providerCode);
        audit.setDetailMessage(detailMessage != null && detailMessage.length() > 500
                ? detailMessage.substring(0, 500)
                : detailMessage);
        auditRepository.save(audit);
    }

    private static SpatialSectionMappingDto resolveVerifiedSection(
            CustomerTicketEntity entity,
            StadiumSpatialMappingBundleDto spatial
    ) {
        if (spatial == null || spatial.sections() == null) {
            return null;
        }
        if (entity.getSeatingSectionId() != null) {
            Optional<SpatialSectionMappingDto> byId = spatial.sections().stream()
                    .filter(s -> isVerifiedProvenance(s.provenanceStatus()))
                    .filter(s -> entity.getSeatingSectionId().equals(s.id()))
                    .findFirst();
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        if (entity.getSectionCode() != null) {
            return spatial.sections().stream()
                    .filter(s -> isVerifiedProvenance(s.provenanceStatus()))
                    .filter(s -> entity.getSectionCode().equalsIgnoreCase(s.sectionCode()))
                    .findFirst()
                    .orElse(null);
        }
        return null;
    }

    private static SpatialSeatMappingDto resolveVerifiedSeat(
            CustomerTicketEntity entity,
            StadiumSpatialMappingBundleDto spatial
    ) {
        if (spatial == null || spatial.seats() == null) {
            return null;
        }
        if (entity.getOfficialSeatId() != null) {
            Optional<SpatialSeatMappingDto> byId = spatial.seats().stream()
                    .filter(s -> isVerifiedProvenance(s.provenanceStatus()))
                    .filter(s -> entity.getOfficialSeatId().equals(s.id()))
                    .findFirst();
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        if (entity.getSectionCode() != null && entity.getRowCode() != null && entity.getSeatNumber() != null) {
            return spatial.seats().stream()
                    .filter(s -> isVerifiedProvenance(s.provenanceStatus()))
                    .filter(s -> entity.getSectionCode().equalsIgnoreCase(s.sectionCode())
                            && entity.getRowCode().equalsIgnoreCase(s.rowCode())
                            && entity.getSeatNumber().equalsIgnoreCase(s.seatNumber()))
                    .findFirst()
                    .orElse(null);
        }
        return null;
    }

    private static SpatialGateMappingDto resolveVerifiedGate(
            CustomerTicketEntity entity,
            SpatialSectionMappingDto matchedSection,
            StadiumSpatialMappingBundleDto spatial
    ) {
        if (spatial == null || spatial.gates() == null) {
            return null;
        }
        List<SpatialGateMappingDto> verifiedGates = spatial.gates().stream()
                .filter(g -> isVerifiedProvenance(g.provenanceStatus()))
                .toList();
        if (verifiedGates.isEmpty()) {
            return null;
        }
        if (entity.getRecommendedGateId() != null) {
            Optional<SpatialGateMappingDto> byId = verifiedGates.stream()
                    .filter(g -> entity.getRecommendedGateId().equals(g.id()))
                    .findFirst();
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        String gateCode = entity.getRecommendedGateCode() != null
                ? entity.getRecommendedGateCode()
                : entity.getGateCode();
        if (gateCode != null) {
            Optional<SpatialGateMappingDto> byCode = verifiedGates.stream()
                    .filter(g -> gateCode.equalsIgnoreCase(g.gateCode()))
                    .findFirst();
            if (byCode.isPresent()) {
                return byCode.get();
            }
        }
        if (matchedSection != null && matchedSection.associatedGateCodes() != null) {
            for (String code : matchedSection.associatedGateCodes()) {
                Optional<SpatialGateMappingDto> match = verifiedGates.stream()
                        .filter(g -> code.equalsIgnoreCase(g.gateCode()))
                        .findFirst();
                if (match.isPresent()) {
                    return match.get();
                }
            }
        }
        return null;
    }

    private static String buildDisclosureMessage(
            CustomerTicketDto ticket,
            SpatialSectionMappingDto matchedSection,
            SpatialGateMappingDto recommendedGate,
            SpatialSeatMappingDto matchedSeat,
            boolean authoritativeNav
    ) {
        if (matchedSeat != null && recommendedGate != null && authoritativeNav) {
            return "Verified official seat, section, entrance gate, and indoor route resolved from published StadiumX registries.";
        }
        if (matchedSection != null && recommendedGate != null) {
            return "Verified section and recommended entry gate resolved. "
                    + (matchedSeat == null ? "Individual seat verification is pending official provider confirmation." : "Indoor routing graph requires published navigation nodes.");
        }
        if ("ESTIMATED".equalsIgnoreCase(ticket.spatialProvenanceStatus())) {
            return "Stadium spatial geometry for this ticket is currently ESTIMATED visual reference only and not authoritative admission truth.";
        }
        return "Ticket saved in wallet, but verified spatial seat/gate mappings are not yet published for this section or stadium.";
    }

    static String maskCredential(String raw) {
        String clean = raw == null ? "" : raw.trim();
        if (clean.length() <= 4) {
            return "****";
        }
        return "****-" + clean.substring(clean.length() - 4).toUpperCase(Locale.ROOT);
    }

    private static String formatSeatLabel(String row, String seat, String officialCode) {
        if (row != null && seat != null) {
            return row + "-" + seat;
        }
        if (officialCode != null && !officialCode.isBlank()) {
            return officialCode.trim();
        }
        return null;
    }

    private static boolean isVerifiedProvenance(String provenanceStatus) {
        return provenanceStatus != null
                && VERIFIED_PROVENANCE.contains(provenanceStatus.trim().toUpperCase(Locale.ROOT));
    }

    private static String normalizeValidationStatus(String raw) {
        return (raw == null || raw.isBlank()) ? "UNVERIFIED" : raw.trim().toUpperCase(Locale.ROOT);
    }

    private static String normalizeOptional(String raw) {
        return (raw == null || raw.isBlank()) ? null : raw.trim();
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
