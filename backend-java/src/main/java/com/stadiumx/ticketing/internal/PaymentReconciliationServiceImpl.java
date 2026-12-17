package com.stadiumx.ticketing.internal;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.ticketing.api.PaymentProviderGateway;
import com.stadiumx.ticketing.api.PaymentReconciliationService;
import com.stadiumx.ticketing.api.dto.CheckoutStatusDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import com.stadiumx.ticketing.api.dto.InitiateCheckoutRequest;
import com.stadiumx.ticketing.api.dto.PaymentReconciliationStatus;
import com.stadiumx.ticketing.api.dto.TicketIssuanceStatus;
import com.stadiumx.ticketing.api.dto.WebhookProcessingResultDto;
import com.stadiumx.ticketing.infrastructure.persistence.CustomerTicketRepository;
import com.stadiumx.ticketing.infrastructure.persistence.OfficialSeatInventoryRepository;
import com.stadiumx.ticketing.infrastructure.persistence.PaymentReconciliationRepository;
import com.stadiumx.ticketing.infrastructure.persistence.PaymentWebhookEventRepository;
import com.stadiumx.ticketing.infrastructure.persistence.TicketIssuanceRecordRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.PaymentReconciliationEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.PaymentWebhookEventEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketIssuanceRecordEntity;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentReconciliationServiceImpl implements PaymentReconciliationService {

    private final PaymentReconciliationRepository reconciliationRepository;
    private final PaymentWebhookEventRepository webhookEventRepository;
    private final TicketIssuanceRecordRepository issuanceRecordRepository;
    private final OfficialSeatInventoryRepository officialSeatRepository;
    private final CustomerTicketRepository customerTicketRepository;
    private final UserPublicService userPublicService;
    private final StadiumPublicService stadiumPublicService;
    private final PaymentProviderGateway paymentProviderGateway;
    private final TransactionalTicketIssuanceService issuanceService;
    private final ObjectMapper objectMapper;

    public PaymentReconciliationServiceImpl(
            PaymentReconciliationRepository reconciliationRepository,
            PaymentWebhookEventRepository webhookEventRepository,
            TicketIssuanceRecordRepository issuanceRecordRepository,
            OfficialSeatInventoryRepository officialSeatRepository,
            CustomerTicketRepository customerTicketRepository,
            UserPublicService userPublicService,
            StadiumPublicService stadiumPublicService,
            PaymentProviderGateway paymentProviderGateway,
            TransactionalTicketIssuanceService issuanceService,
            ObjectMapper objectMapper
    ) {
        this.reconciliationRepository = reconciliationRepository;
        this.webhookEventRepository = webhookEventRepository;
        this.issuanceRecordRepository = issuanceRecordRepository;
        this.officialSeatRepository = officialSeatRepository;
        this.customerTicketRepository = customerTicketRepository;
        this.userPublicService = userPublicService;
        this.stadiumPublicService = stadiumPublicService;
        this.paymentProviderGateway = paymentProviderGateway;
        this.issuanceService = issuanceService;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional
    public CheckoutStatusDto initiateCheckout(String firebaseUid, InitiateCheckoutRequest request) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        String checkoutRef = request.checkoutReference().trim();

        Optional<PaymentReconciliationEntity> existing = reconciliationRepository
                .findByOwnerUserIdAndCheckoutReference(owner.id(), checkoutRef);
        if (existing.isPresent()) {
            return toCheckoutStatusDto(existing.get(), null);
        }

        StadiumDto stadium = stadiumPublicService.getStadiumById(request.stadiumId());
        List<UUID> uniqueSeatIds = new ArrayList<>(new LinkedHashSet<>(request.officialSeatIds()));
        if (uniqueSeatIds.size() != request.officialSeatIds().size()) {
            throw new BusinessValidationException("Duplicate official seat identifiers in checkout request.");
        }

        List<OfficialSeatInventoryEntity> seats = officialSeatRepository.findAllById(uniqueSeatIds);
        if (seats.size() != uniqueSeatIds.size()) {
            throw new BusinessValidationException(
                    "One or more selected seats do not exist in authoritative official seat inventory."
            );
        }
        Map<UUID, OfficialSeatInventoryEntity> seatsById = seats.stream()
                .collect(Collectors.toMap(OfficialSeatInventoryEntity::getId, Function.identity()));
        for (UUID seatId : uniqueSeatIds) {
            TransactionalTicketIssuanceService.validateOfficialSeatBookable(
                    seatsById.get(seatId),
                    stadium.id(),
                    request.eventId().trim()
            );
        }

        String currency = (request.currency() == null || request.currency().isBlank())
                ? "USD"
                : request.currency().trim().toUpperCase(Locale.ROOT);
        String idempotencyKey = "stx_chk_" + owner.id() + "_"
                + TicketCredentialService.sha256Hex(checkoutRef).substring(0, 24);

        PaymentReconciliationEntity entity = new PaymentReconciliationEntity();
        entity.setOwnerUserId(owner.id());
        entity.setOwnerFirebaseUid(owner.firebaseUid());
        entity.setCheckoutReference(checkoutRef);
        entity.setIdempotencyKey(idempotencyKey);
        entity.setProvider("STRIPE");
        entity.setPaymentStatus("PENDING");
        entity.setIssuanceStatus("NOT_STARTED");
        entity.setCurrency(currency);
        entity.setAmountCents(request.amountCents());
        entity.setStadiumId(stadium.id());
        entity.setStadiumCode(stadium.code());
        entity.setVenueName(stadium.name());
        entity.setEventId(request.eventId().trim());
        entity.setEventTitle(request.eventTitle().trim());
        entity.setEventStartsAt(request.eventStartsAt());
        entity.setRequestedSeatIdsJson(serializeSeatIds(uniqueSeatIds));

        PaymentReconciliationEntity saved = reconciliationRepository.saveAndFlush(entity);

        PaymentProviderGateway.ProviderPaymentIntentResult intent = paymentProviderGateway.createPaymentIntent(
                new PaymentProviderGateway.CreateProviderIntentCommand(
                        saved.getId(),
                        saved.getCheckoutReference(),
                        saved.getIdempotencyKey(),
                        owner.id(),
                        owner.firebaseUid(),
                        stadium.id(),
                        saved.getEventId(),
                        saved.getAmountCents(),
                        saved.getCurrency()
                )
        );

        saved.setProviderPaymentIntentId(intent.paymentIntentId());
        saved.setPaymentStatus(mapProviderPaymentStatus(intent.status()));
        saved = reconciliationRepository.save(saved);

        return toCheckoutStatusDto(saved, intent.clientSecret());
    }

    @Override
    @Transactional(readOnly = true)
    public CheckoutStatusDto getCheckoutStatus(String firebaseUid, UUID checkoutId) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        PaymentReconciliationEntity entity = reconciliationRepository.findByIdAndOwnerUserId(checkoutId, owner.id())
                .orElseThrow(() -> new ResourceNotFoundException("PaymentReconciliation", checkoutId));
        return toCheckoutStatusDto(entity, null);
    }

    @Override
    public CheckoutStatusDto reconcileCheckout(String firebaseUid, UUID checkoutId) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        PaymentReconciliationEntity entity = reconciliationRepository.findByIdAndOwnerUserId(checkoutId, owner.id())
                .orElseThrow(() -> new ResourceNotFoundException("PaymentReconciliation", checkoutId));

        if ("ISSUED".equalsIgnoreCase(entity.getIssuanceStatus())) {
            return toCheckoutStatusDto(entity, null);
        }

        if (entity.getProviderPaymentIntentId() == null || entity.getProviderPaymentIntentId().isBlank()) {
            throw new BusinessValidationException("Checkout has no payment provider intent reference to reconcile.");
        }

        PaymentProviderGateway.ProviderPaymentIntentResult providerResult =
                paymentProviderGateway.retrievePaymentIntent(entity.getProviderPaymentIntentId());

        if (!metadataMatchesCheckout(providerResult.metadata(), entity)) {
            markReconciliationRequired(entity, "OWNERSHIP_MISMATCH",
                    "Provider metadata does not match authenticated checkout owner.");
            return toCheckoutStatusDto(entity, null);
        }

        applyProviderPaymentState(
                entity,
                providerResult.status(),
                providerResult.amountCents(),
                providerResult.currency(),
                providerResult.failureCode(),
                providerResult.failureMessage(),
                null
        );

        PaymentReconciliationEntity updated = reconciliationRepository.findByIdAndOwnerUserId(checkoutId, owner.id())
                .orElse(entity);
        return toCheckoutStatusDto(updated, providerResult.clientSecret());
    }

    @Override
    public WebhookProcessingResultDto handleStripeWebhook(String rawPayload, String stripeSignatureHeader) {
        PaymentProviderGateway.VerifiedWebhookEvent event =
                paymentProviderGateway.verifyAndParseWebhook(rawPayload, stripeSignatureHeader);

        Optional<PaymentWebhookEventEntity> duplicateCheck =
                webhookEventRepository.findByProviderEventId(event.eventId());
        if (duplicateCheck.isPresent()) {
            return new WebhookProcessingResultDto(
                    true,
                    true,
                    event.eventId(),
                    event.eventType(),
                    "DUPLICATE_IGNORED"
            );
        }

        String payloadHash = TicketCredentialService.sha256Hex(rawPayload);
        PaymentWebhookEventEntity webhookLog = new PaymentWebhookEventEntity();
        webhookLog.setProvider("STRIPE");
        webhookLog.setProviderEventId(event.eventId());
        webhookLog.setEventType(event.eventType());
        webhookLog.setProviderPaymentIntentId(event.paymentIntentId());
        webhookLog.setPayloadSha256(payloadHash);
        webhookLog.setReceivedAt(Instant.now());

        if (event.paymentIntentId() == null || event.paymentIntentId().isBlank()) {
            webhookLog.setProcessingOutcome("UNMATCHED_PAYMENT");
            webhookEventRepository.save(webhookLog);
            return new WebhookProcessingResultDto(true, false, event.eventId(), event.eventType(), "UNMATCHED_PAYMENT");
        }

        Optional<PaymentReconciliationEntity> reconciliationOpt =
                reconciliationRepository.findByProviderPaymentIntentId(event.paymentIntentId());
        if (reconciliationOpt.isEmpty()) {
            webhookLog.setProcessingOutcome("UNMATCHED_PAYMENT");
            webhookEventRepository.save(webhookLog);
            return new WebhookProcessingResultDto(true, false, event.eventId(), event.eventType(), "UNMATCHED_PAYMENT");
        }

        PaymentReconciliationEntity reconciliation = reconciliationOpt.get();

        if (!metadataMatchesCheckout(event.metadata(), reconciliation)) {
            markReconciliationRequired(
                    reconciliation,
                    "OWNERSHIP_MISMATCH",
                    "Webhook metadata ownerUserId/checkoutReference mismatch; ticket issuance blocked."
            );
            reconciliation.setLastWebhookEventId(event.eventId());
            reconciliationRepository.save(reconciliation);

            webhookLog.setProcessingOutcome("REJECTED_OWNERSHIP");
            webhookEventRepository.save(webhookLog);
            return new WebhookProcessingResultDto(true, false, event.eventId(), event.eventType(), "REJECTED_OWNERSHIP");
        }

        String normalizedType = event.eventType().trim().toLowerCase(Locale.ROOT);
        String outcome;
        switch (normalizedType) {
            case "payment_intent.succeeded" -> outcome = applyProviderPaymentState(
                    reconciliation,
                    "succeeded",
                    event.amountCents(),
                    event.currency(),
                    null,
                    null,
                    event.eventId()
            );
            case "payment_intent.payment_failed" -> outcome = applyProviderPaymentState(
                    reconciliation,
                    "payment_failed",
                    event.amountCents(),
                    event.currency(),
                    event.failureCode() != null ? event.failureCode() : "PAYMENT_FAILED",
                    event.failureMessage() != null ? event.failureMessage() : "Payment attempt failed at provider.",
                    event.eventId()
            );
            case "payment_intent.canceled" -> outcome = applyProviderPaymentState(
                    reconciliation,
                    "canceled",
                    event.amountCents(),
                    event.currency(),
                    "PAYMENT_CANCELLED",
                    "Payment intent was cancelled before confirmation.",
                    event.eventId()
            );
            case "payment_intent.processing", "payment_intent.requires_action" -> outcome = applyProviderPaymentState(
                    reconciliation,
                    normalizedType.endsWith("requires_action") ? "requires_action" : "processing",
                    event.amountCents(),
                    event.currency(),
                    null,
                    null,
                    event.eventId()
            );
            default -> outcome = "IGNORED_EVENT_TYPE";
        }

        webhookLog.setProcessingOutcome(outcome);
        webhookEventRepository.save(webhookLog);
        return new WebhookProcessingResultDto(true, false, event.eventId(), event.eventType(), outcome);
    }

    private String applyProviderPaymentState(
            PaymentReconciliationEntity reconciliation,
            String providerStatus,
            long providerAmountCents,
            String providerCurrency,
            String failureCode,
            String failureMessage,
            String webhookEventId
    ) {
        if (webhookEventId != null) {
            reconciliation.setLastWebhookEventId(webhookEventId);
        }

        String normalized = providerStatus != null ? providerStatus.trim().toLowerCase(Locale.ROOT) : "pending";
        if ("succeeded".equals(normalized)) {
            if (providerAmountCents != reconciliation.getAmountCents()
                    || (providerCurrency != null && !providerCurrency.equalsIgnoreCase(reconciliation.getCurrency()))) {
                markReconciliationRequired(
                        reconciliation,
                        "AMOUNT_OR_CURRENCY_MISMATCH",
                        "Confirmed payment amount or currency did not match expected checkout total."
                );
                return "RECONCILIATION_REQUIRED";
            }

            if ("ISSUED".equalsIgnoreCase(reconciliation.getIssuanceStatus())) {
                reconciliation.setPaymentStatus("SUCCEEDED");
                reconciliationRepository.save(reconciliation);
                return "ALREADY_ISSUED";
            }

            reconciliation.setPaymentStatus("SUCCEEDED");
            if (reconciliation.getConfirmedAt() == null) {
                reconciliation.setConfirmedAt(Instant.now());
            }
            reconciliationRepository.save(reconciliation);

            try {
                issuanceService.issueTicketsForReconciliation(reconciliation.getId());
                return "PROCESSED";
            } catch (BusinessValidationException ex) {
                markReconciliationRequired(reconciliation, "ISSUANCE_INVENTORY_CONFLICT", ex.getMessage());
                return "RECONCILIATION_REQUIRED";
            }
        }

        if ("payment_failed".equals(normalized) || "failed".equals(normalized)) {
            if (!"ISSUED".equalsIgnoreCase(reconciliation.getIssuanceStatus())) {
                reconciliation.setPaymentStatus("FAILED");
                reconciliation.setIssuanceStatus("FAILED");
                reconciliation.setFailureCode(failureCode);
                reconciliation.setFailureMessage(failureMessage);
                reconciliationRepository.save(reconciliation);
            }
            return "PROCESSED";
        }

        if ("canceled".equals(normalized) || "cancelled".equals(normalized)) {
            if (!"ISSUED".equalsIgnoreCase(reconciliation.getIssuanceStatus())) {
                reconciliation.setPaymentStatus("CANCELLED");
                reconciliation.setIssuanceStatus("FAILED");
                reconciliation.setFailureCode(failureCode);
                reconciliation.setFailureMessage(failureMessage);
                reconciliationRepository.save(reconciliation);
            }
            return "PROCESSED";
        }

        reconciliation.setPaymentStatus("requires_action".equals(normalized) ? "REQUIRES_ACTION" : "PENDING");
        reconciliationRepository.save(reconciliation);
        return "PROCESSED";
    }

    private void markReconciliationRequired(
            PaymentReconciliationEntity entity,
            String code,
            String message
    ) {
        entity.setPaymentStatus("RECONCILIATION_REQUIRED");
        entity.setIssuanceStatus("RECONCILIATION_REQUIRED");
        entity.setFailureCode(code);
        entity.setFailureMessage(message);
        reconciliationRepository.save(entity);
    }

    private static boolean metadataMatchesCheckout(
            Map<String, String> metadata,
            PaymentReconciliationEntity reconciliation
    ) {
        if (metadata == null || metadata.isEmpty()) {
            return true;
        }
        String metaOwnerId = metadata.get("ownerUserId");
        if (metaOwnerId != null && !metaOwnerId.isBlank()
                && !reconciliation.getOwnerUserId().toString().equalsIgnoreCase(metaOwnerId.trim())) {
            return false;
        }
        String metaCheckoutRef = metadata.get("checkoutReference");
        if (metaCheckoutRef != null && !metaCheckoutRef.isBlank()
                && !reconciliation.getCheckoutReference().equals(metaCheckoutRef.trim())) {
            return false;
        }
        String metaFirebaseUid = metadata.get("ownerFirebaseUid");
        if (metaFirebaseUid != null && !metaFirebaseUid.isBlank()
                && !reconciliation.getOwnerFirebaseUid().equals(metaFirebaseUid.trim())) {
            return false;
        }
        return true;
    }

    private CheckoutStatusDto toCheckoutStatusDto(PaymentReconciliationEntity entity, String clientSecret) {
        List<UUID> ticketIds = issuanceRecordRepository
                .findByPaymentReconciliationIdOrderByIssuedAtAsc(entity.getId())
                .stream()
                .map(TicketIssuanceRecordEntity::getCustomerTicketId)
                .toList();

        List<CustomerTicketDto> issuedTickets = ticketIds.isEmpty()
                ? List.of()
                : customerTicketRepository.findAllByIdInAndOwnerUserId(ticketIds, entity.getOwnerUserId())
                        .stream()
                        .map(this::toSafeTicketDto)
                        .toList();

        return new CheckoutStatusDto(
                entity.getId(),
                entity.getCheckoutReference(),
                entity.getProvider(),
                parsePaymentStatus(entity.getPaymentStatus()),
                parseIssuanceStatus(entity.getIssuanceStatus()),
                paymentProviderGateway.isPaymentApiConfigured(),
                clientSecret,
                entity.getCurrency(),
                entity.getAmountCents(),
                entity.getStadiumId(),
                entity.getStadiumCode(),
                entity.getVenueName(),
                entity.getEventId(),
                entity.getEventTitle(),
                entity.getFailureCode(),
                entity.getFailureMessage(),
                entity.getConfirmedAt(),
                entity.getIssuedAt(),
                entity.getCreatedAt(),
                issuedTickets
        );
    }

    private CustomerTicketDto toSafeTicketDto(CustomerTicketEntity entity) {
        CustomerTicketStatus effectiveStatus = CustomerTicketWalletServiceImpl.resolveEffectiveStatus(entity, Instant.now());
        String provenance = entity.getProvenanceStatus() != null
                ? entity.getProvenanceStatus().trim().toUpperCase(Locale.ROOT)
                : "UNVERIFIED";
        return new CustomerTicketDto(
                entity.getId(),
                entity.getTicketCode(),
                entity.getBookingReference(),
                entity.getEventId(),
                entity.getEventTitle(),
                entity.getEventStartsAt(),
                entity.getStadiumId(),
                entity.getStadiumCode(),
                entity.getVenueName(),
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

    private UserProfileDto resolveAuthenticatedUser(String firebaseUid) {
        if (firebaseUid == null || firebaseUid.isBlank()) {
            throw new UnauthorizedException("Authentication required for ticket checkout.");
        }
        return userPublicService.findByFirebaseUid(firebaseUid.trim())
                .orElseThrow(() -> new UnauthorizedException("Authenticated user record not found."));
    }

    private String serializeSeatIds(List<UUID> seatIds) {
        try {
            return objectMapper.writeValueAsString(seatIds);
        } catch (JsonProcessingException ex) {
            throw new BusinessValidationException("Unable to serialize official seat identifiers.");
        }
    }

    private static String mapProviderPaymentStatus(String raw) {
        if (raw == null || raw.isBlank()) return "PENDING";
        return switch (raw.trim().toLowerCase(Locale.ROOT)) {
            case "succeeded" -> "SUCCEEDED";
            case "requires_action" -> "REQUIRES_ACTION";
            case "canceled" -> "CANCELLED";
            case "requires_payment_method", "processing" -> "PENDING";
            default -> "PENDING";
        };
    }

    private static PaymentReconciliationStatus parsePaymentStatus(String raw) {
        try {
            return PaymentReconciliationStatus.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (Exception ex) {
            return PaymentReconciliationStatus.PENDING;
        }
    }

    private static TicketIssuanceStatus parseIssuanceStatus(String raw) {
        try {
            return TicketIssuanceStatus.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (Exception ex) {
            return TicketIssuanceStatus.NOT_STARTED;
        }
    }
}
