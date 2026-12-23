package com.stadiumx.ticketing.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.ticketing.infrastructure.persistence.CustomerTicketRepository;
import com.stadiumx.ticketing.infrastructure.persistence.OfficialSeatInventoryRepository;
import com.stadiumx.ticketing.infrastructure.persistence.PaymentReconciliationRepository;
import com.stadiumx.ticketing.infrastructure.persistence.TicketIssuanceRecordRepository;
import com.stadiumx.ticketing.infrastructure.persistence.TicketValidationAuditRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.PaymentReconciliationEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketIssuanceRecordEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketValidationAuditEntity;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Atomic transactional boundary for verified official seat booking transition
 * and authoritative CustomerTicket issuance after confirmed payment settlement.
 */
@Service
public class TransactionalTicketIssuanceService {

    private static final Set<String> PUBLIC_PROVENANCE = Set.of("VERIFIED", "PUBLISHED");
    private static final Set<String> BOOKABLE_AVAILABILITY = Set.of("AVAILABLE", "HELD");

    private final PaymentReconciliationRepository reconciliationRepository;
    private final OfficialSeatInventoryRepository officialSeatRepository;
    private final CustomerTicketRepository customerTicketRepository;
    private final TicketIssuanceRecordRepository issuanceRecordRepository;
    private final TicketValidationAuditRepository auditRepository;
    private final TicketCredentialService credentialService;
    private final ObjectMapper objectMapper;

    public TransactionalTicketIssuanceService(
            PaymentReconciliationRepository reconciliationRepository,
            OfficialSeatInventoryRepository officialSeatRepository,
            CustomerTicketRepository customerTicketRepository,
            TicketIssuanceRecordRepository issuanceRecordRepository,
            TicketCredentialService credentialService,
            ObjectMapper objectMapper
    ) {
        this(
                reconciliationRepository,
                officialSeatRepository,
                customerTicketRepository,
                issuanceRecordRepository,
                null,
                credentialService,
                objectMapper
        );
    }

    @Autowired
    public TransactionalTicketIssuanceService(
            PaymentReconciliationRepository reconciliationRepository,
            OfficialSeatInventoryRepository officialSeatRepository,
            CustomerTicketRepository customerTicketRepository,
            TicketIssuanceRecordRepository issuanceRecordRepository,
            TicketValidationAuditRepository auditRepository,
            TicketCredentialService credentialService,
            ObjectMapper objectMapper
    ) {
        this.reconciliationRepository = reconciliationRepository;
        this.officialSeatRepository = officialSeatRepository;
        this.customerTicketRepository = customerTicketRepository;
        this.issuanceRecordRepository = issuanceRecordRepository;
        this.auditRepository = auditRepository;
        this.credentialService = credentialService;
        this.objectMapper = objectMapper;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public List<UUID> issueTicketsForReconciliation(UUID reconciliationId) {
        PaymentReconciliationEntity reconciliation = reconciliationRepository.findById(reconciliationId)
                .orElseThrow(() -> new ResourceNotFoundException("PaymentReconciliation", reconciliationId));

        if (!"SUCCEEDED".equalsIgnoreCase(reconciliation.getPaymentStatus())) {
            throw new BusinessValidationException(
                    "Tickets cannot be issued before payment reconciliation reaches SUCCEEDED status."
            );
        }

        if ("ISSUED".equalsIgnoreCase(reconciliation.getIssuanceStatus())) {
            return issuanceRecordRepository.findByPaymentReconciliationIdOrderByIssuedAtAsc(reconciliationId)
                    .stream()
                    .map(TicketIssuanceRecordEntity::getCustomerTicketId)
                    .toList();
        }

        List<UUID> requestedSeatIds = parseRequestedSeatIds(reconciliation.getRequestedSeatIdsJson());
        if (requestedSeatIds.isEmpty()) {
            throw new BusinessValidationException("No verified official seat identifiers are attached to checkout.");
        }

        List<OfficialSeatInventoryEntity> loadedSeats = officialSeatRepository.findAllById(requestedSeatIds);
        if (loadedSeats.size() != requestedSeatIds.size()) {
            throw new BusinessValidationException("One or more official seats in this checkout no longer exist.");
        }

        Map<UUID, OfficialSeatInventoryEntity> byId = loadedSeats.stream()
                .collect(Collectors.toMap(OfficialSeatInventoryEntity::getId, Function.identity()));

        Instant now = Instant.now();
        List<UUID> issuedTicketIds = new ArrayList<>(requestedSeatIds.size());

        for (UUID seatId : requestedSeatIds) {
            OfficialSeatInventoryEntity seat = byId.get(seatId);
            if (seat == null) {
                throw new BusinessValidationException("Official seat missing: " + seatId);
            }
            validateOfficialSeatBookable(seat, reconciliation.getStadiumId(), reconciliation.getEventId());

            if (issuanceRecordRepository.existsByPaymentReconciliationIdAndOfficialSeatId(reconciliationId, seatId)) {
                throw new BusinessValidationException("Ticket already issued for seat " + seat.getOfficialSeatCode());
            }

            int seatClaimed = officialSeatRepository.claimSeatForIssuedBooking(seat.getId(), now);
            if (seatClaimed == 0) {
                throw new BusinessValidationException(
                        "Official seat " + seat.getOfficialSeatCode() + " was already booked by a concurrent transaction."
                );
            }

            CustomerTicketEntity ticket = new CustomerTicketEntity();
            String ticketCode = credentialService.generateUniqueTicketCode();
            while (customerTicketRepository.existsByTicketCodeIgnoreCase(ticketCode)) {
                ticketCode = credentialService.generateUniqueTicketCode();
            }
            String salt = credentialService.generateCredentialSalt();
            String qrSig = credentialService.deriveSignedQrSignature(
                    ticketCode,
                    salt,
                    reconciliation.getOwnerUserId(),
                    reconciliation.getEventId(),
                    seat.getId()
            );

            ticket.setOwnerUserId(reconciliation.getOwnerUserId());
            ticket.setOwnerFirebaseUid(reconciliation.getOwnerFirebaseUid());
            ticket.setTicketCode(ticketCode);
            ticket.setBookingReference(reconciliation.getCheckoutReference());
            ticket.setPaymentReconciliationId(reconciliation.getId());
            ticket.setMatchId(reconciliation.getMatchId());
            ticket.setEventId(reconciliation.getEventId());
            ticket.setEventTitle(reconciliation.getEventTitle());
            ticket.setEventStartsAt(reconciliation.getEventStartsAt());
            ticket.setStadiumId(reconciliation.getStadiumId());
            ticket.setStadiumCode(reconciliation.getStadiumCode());
            ticket.setVenueName(reconciliation.getVenueName());
            ticket.setSeatingSectionId(seat.getSeatingSectionId());
            ticket.setOfficialSeatId(seat.getId());
            ticket.setSectionLabel(seat.getStandName() != null ? seat.getStandName() : seat.getSectionCode());
            ticket.setSectionCode(seat.getSectionCode());
            ticket.setStandName(seat.getStandName());
            ticket.setBlockCode(seat.getBlockCode());
            ticket.setRowCode(seat.getRowCode());
            ticket.setSeatNumber(seat.getSeatNumber());
            ticket.setSeatLabel(seat.getRowCode() + "-" + seat.getSeatNumber());
            ticket.setTierLabel(seat.getTier() != null ? seat.getTier() : "OFFICIAL");
            ticket.setGateCode(null);
            ticket.setTicketStatus("VALID");
            ticket.setProvenanceStatus(seat.getProvenanceStatus());
            ticket.setSpatialProvenanceStatus(seat.getProvenanceStatus());
            ticket.setValidationStatus("VERIFIED");
            ticket.setCredentialSalt(salt);
            ticket.setCredentialFingerprint(TicketCredentialService.computeQrCredentialFingerprint(qrSig));
            ticket.setMaskedCredential(TicketCredentialService.maskTicketCredential(ticketCode));
            ticket.setQrTokenHash(credentialService.generateProtectedQrTokenHash(
                    ticketCode,
                    reconciliation.getOwnerUserId(),
                    reconciliation.getEventId(),
                    seat.getId()
            ));
            ticket.setExpiresAt(reconciliation.getEventStartsAt() != null
                    ? reconciliation.getEventStartsAt().plusSeconds(43200)
                    : null);

            CustomerTicketEntity savedTicket = customerTicketRepository.save(ticket);

            TicketIssuanceRecordEntity record = new TicketIssuanceRecordEntity();
            record.setPaymentReconciliationId(reconciliationId);
            record.setCustomerTicketId(savedTicket.getId());
            record.setOfficialSeatId(seat.getId());
            record.setIssuedAt(now);
            issuanceRecordRepository.save(record);

            if (auditRepository != null) {
                TicketValidationAuditEntity audit = new TicketValidationAuditEntity();
                audit.setCustomerTicketId(savedTicket.getId());
                audit.setTicketCode(savedTicket.getTicketCode());
                audit.setMatchId(reconciliation.getMatchId());
                audit.setActorUserId(reconciliation.getOwnerUserId());
                audit.setActorFirebaseUid(reconciliation.getOwnerFirebaseUid());
                audit.setActionType("TICKET_ISSUED");
                audit.setValidationStatus("VERIFIED");
                audit.setValidationOutcome("ISSUED");
                audit.setProviderCode("STADIUMX_STRIPE_CHECKOUT");
                audit.setDetailMessage("Issued official pass for seat " + seat.getOfficialSeatCode() + " after payment confirmation.");
                auditRepository.save(audit);
            }

            issuedTicketIds.add(savedTicket.getId());
        }

        reconciliation.setIssuanceStatus("ISSUED");
        reconciliation.setIssuedAt(now);
        reconciliation.setFailureCode(null);
        reconciliation.setFailureMessage(null);
        reconciliationRepository.save(reconciliation);

        return issuedTicketIds;
    }

    public static void validateOfficialSeatBookable(
            OfficialSeatInventoryEntity seat,
            UUID expectedStadiumId,
            String expectedEventId
    ) {
        if (expectedStadiumId == null || !expectedStadiumId.equals(seat.getStadiumId())) {
            throw new BusinessValidationException(
                    "Official seat " + seat.getOfficialSeatCode() + " does not belong to the requested stadium."
            );
        }
        if (seat.getEventId() != null && !seat.getEventId().isBlank()
                && !seat.getEventId().equals(expectedEventId)) {
            throw new BusinessValidationException(
                    "Official seat " + seat.getOfficialSeatCode() + " is allocated to a different event."
            );
        }
        OfficialSeatInventoryServiceImpl.validateOfficialSeatCode(seat.getOfficialSeatCode());
        String provenance = seat.getProvenanceStatus() != null
                ? seat.getProvenanceStatus().trim().toUpperCase(Locale.ROOT)
                : "UNVERIFIED";
        if (!PUBLIC_PROVENANCE.contains(provenance)) {
            throw new BusinessValidationException(
                    "Official seat " + seat.getOfficialSeatCode()
                            + " cannot be issued because provenance status is " + provenance + "."
            );
        }
        String availability = seat.getAvailabilityStatus() != null
                ? seat.getAvailabilityStatus().trim().toUpperCase(Locale.ROOT)
                : "UNKNOWN";
        if (!BOOKABLE_AVAILABILITY.contains(availability)) {
            throw new BusinessValidationException(
                    "Official seat " + seat.getOfficialSeatCode()
                            + " is not bookable (availability=" + availability + ")."
            );
        }
    }

    private List<UUID> parseRequestedSeatIds(String rawJson) {
        try {
            List<UUID> ids = objectMapper.readValue(rawJson, new TypeReference<>() {});
            return new ArrayList<>(new LinkedHashSet<>(ids));
        } catch (Exception ex) {
            throw new BusinessValidationException("Corrupted seat allocation payload on payment reconciliation.");
        }
    }
}
