package com.stadiumx.ticketing.internal;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.stadiums.api.SpatialMappingService;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.SpatialSectionMappingDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.ticketing.api.PaymentProviderGateway;
import com.stadiumx.ticketing.api.PaymentReconciliationService;
import com.stadiumx.ticketing.api.dto.CheckoutQuoteDto;
import com.stadiumx.ticketing.api.dto.CheckoutQuoteDto.SeatPriceLineItem;
import com.stadiumx.ticketing.api.dto.CheckoutQuoteRequest;
import com.stadiumx.ticketing.api.dto.CheckoutStatusDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketStatus;
import com.stadiumx.ticketing.api.dto.InitiateCheckoutRequest;
import com.stadiumx.ticketing.api.dto.PaymentConfigDto;
import com.stadiumx.ticketing.api.dto.PaymentReconciliationStatus;
import com.stadiumx.ticketing.api.dto.StadiumTicketingAnalyticsDto;
import com.stadiumx.ticketing.api.dto.TicketIssuanceStatus;
import com.stadiumx.ticketing.api.dto.WebhookProcessingResultDto;
import com.stadiumx.ticketing.infrastructure.persistence.CustomerTicketRepository;
import com.stadiumx.ticketing.infrastructure.persistence.OfficialSeatInventoryRepository;
import com.stadiumx.ticketing.infrastructure.persistence.PaymentReconciliationRepository;
import com.stadiumx.ticketing.infrastructure.persistence.PaymentWebhookEventRepository;
import com.stadiumx.ticketing.infrastructure.persistence.TicketIssuanceRecordRepository;
import com.stadiumx.ticketing.infrastructure.persistence.TicketValidationAuditRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.PaymentReconciliationEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.PaymentWebhookEventEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketIssuanceRecordEntity;
import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketValidationAuditEntity;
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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentReconciliationServiceImpl implements PaymentReconciliationService {

    private static final long PRICE_VIP_CENTS = 25_000L;
    private static final long PRICE_CAT1_CENTS = 15_000L;
    private static final long PRICE_CAT2_CENTS = 9_500L;
    private static final long PRICE_CAT3_CENTS = 5_500L;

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
    private final SpatialMappingService spatialMappingService;
    private final TicketValidationAuditRepository auditRepository;
    private final int taxRateBps;
    private final String defaultCurrency;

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
        this(
                reconciliationRepository,
                webhookEventRepository,
                issuanceRecordRepository,
                officialSeatRepository,
                customerTicketRepository,
                userPublicService,
                stadiumPublicService,
                paymentProviderGateway,
                issuanceService,
                objectMapper,
                null,
                null,
                0,
                "USD"
        );
    }

    @Autowired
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
            ObjectMapper objectMapper,
            SpatialMappingService spatialMappingService,
            TicketValidationAuditRepository auditRepository,
            @Value("${stadiumx.payments.tax-rate-bps:1800}") int taxRateBps,
            @Value("${stadiumx.payments.default-currency:USD}") String defaultCurrency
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
        this.spatialMappingService = spatialMappingService;
        this.auditRepository = auditRepository;
        this.taxRateBps = Math.max(0, taxRateBps);
        this.defaultCurrency = (defaultCurrency != null && !defaultCurrency.isBlank())
                ? defaultCurrency.trim().toUpperCase(Locale.ROOT)
                : "USD";
    }

    @Override
    public PaymentConfigDto getPublicPaymentConfig() {
        return new PaymentConfigDto(
                "STRIPE",
                paymentProviderGateway.isPaymentApiConfigured(),
                paymentProviderGateway.isWebhookVerificationConfigured(),
                paymentProviderGateway.getPublishableKey(),
                defaultCurrency,
                taxRateBps
        );
    }

    @Override
    @Transactional(readOnly = true)
    public CheckoutQuoteDto quoteCheckout(String firebaseUid, CheckoutQuoteRequest request) {
        resolveAuthenticatedUser(firebaseUid);
        StadiumDto stadium = stadiumPublicService.getStadiumById(request.stadiumId());
        String currency = normalizeCurrency(request.currency());
        PricingBreakdown pricing = computeAuthoritativePricing(
                stadium,
                request.eventId().trim(),
                request.officialSeatIds(),
                currency
        );
        return new CheckoutQuoteDto(
                stadium.id(),
                stadium.code(),
                stadium.name(),
                request.eventId().trim(),
                currency,
                pricing.subtotalCents(),
                pricing.taxCents(),
                pricing.feeCents(),
                pricing.totalCents(),
                taxRateBps,
                paymentProviderGateway.isPaymentApiConfigured(),
                pricing.lineItems()
        );
    }

    @Override
    @Transactional
    public CheckoutStatusDto initiateCheckout(String firebaseUid, InitiateCheckoutRequest request) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        String checkoutRef = request.checkoutReference().trim();

        Optional<PaymentReconciliationEntity> existingOpt = reconciliationRepository
                .findByOwnerUserIdAndCheckoutReference(owner.id(), checkoutRef);
        if (existingOpt.isPresent()) {
            PaymentReconciliationEntity existingEntity = existingOpt.get();
            List<UUID> requestedUniqueSeats = new ArrayList<>(new LinkedHashSet<>(request.officialSeatIds()));
            String requestedJson = serializeSeatIds(requestedUniqueSeats);
            if (!requestedJson.equals(existingEntity.getRequestedSeatIdsJson())) {
                throw new BusinessValidationException(
                        "Checkout reference cannot be reused with a different set of official seats."
                );
            }
            String existingClientSecret = null;
            if (existingEntity.getProviderPaymentIntentId() != null
                    && !existingEntity.getProviderPaymentIntentId().isBlank()
                    && paymentProviderGateway.isPaymentApiConfigured()
                    && ("PENDING".equalsIgnoreCase(existingEntity.getPaymentStatus())
                            || "REQUIRES_PAYMENT".equalsIgnoreCase(existingEntity.getPaymentStatus())
                            || "REQUIRES_ACTION".equalsIgnoreCase(existingEntity.getPaymentStatus()))) {
                try {
                    PaymentProviderGateway.ProviderPaymentIntentResult pi =
                            paymentProviderGateway.retrievePaymentIntent(existingEntity.getProviderPaymentIntentId());
                    existingClientSecret = pi != null ? pi.clientSecret() : null;
                } catch (Exception ignored) {
                    existingClientSecret = null;
                }
            }
            return toCheckoutStatusDto(existingEntity, existingClientSecret);
        }

        StadiumDto stadium = stadiumPublicService.getStadiumById(request.stadiumId());
        String currency = normalizeCurrency(request.currency());

        // Never trust client-submitted prices: compute subtotal, tax, and total strictly server-side.
        PricingBreakdown pricing = computeAuthoritativePricing(
                stadium,
                request.eventId().trim(),
                request.officialSeatIds(),
                currency
        );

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
        entity.setSubtotalCents(pricing.subtotalCents());
        entity.setTaxCents(pricing.taxCents());
        entity.setFeeCents(pricing.feeCents());
        entity.setTaxRateBps(taxRateBps);
        entity.setAmountCents(pricing.totalCents());
        entity.setMatchId(request.matchId());
        entity.setStadiumId(stadium.id());
        entity.setStadiumCode(stadium.code());
        entity.setVenueName(stadium.name());
        entity.setEventId(request.eventId().trim());
        entity.setEventTitle(request.eventTitle().trim());
        entity.setEventStartsAt(request.eventStartsAt());
        entity.setRequestedSeatIdsJson(serializeSeatIds(pricing.uniqueSeatIds()));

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
    @Transactional
    public CheckoutStatusDto cancelCheckout(String firebaseUid, UUID checkoutId) {
        UserProfileDto owner = resolveAuthenticatedUser(firebaseUid);
        PaymentReconciliationEntity entity = reconciliationRepository.findByIdAndOwnerUserId(checkoutId, owner.id())
                .orElseThrow(() -> new ResourceNotFoundException("PaymentReconciliation", checkoutId));

        if ("SUCCEEDED".equalsIgnoreCase(entity.getPaymentStatus())
                || "ISSUED".equalsIgnoreCase(entity.getIssuanceStatus())) {
            throw new BusinessValidationException(
                    "Confirmed or ticket-issued checkouts cannot be cancelled here."
            );
        }
        if ("CANCELLED".equalsIgnoreCase(entity.getPaymentStatus())
                || "REFUNDED".equalsIgnoreCase(entity.getPaymentStatus())) {
            return toCheckoutStatusDto(entity, null);
        }

        if (entity.getProviderPaymentIntentId() != null
                && !entity.getProviderPaymentIntentId().isBlank()
                && paymentProviderGateway.isPaymentApiConfigured()) {
            paymentProviderGateway.cancelPaymentIntent(entity.getProviderPaymentIntentId());
        }

        entity.setPaymentStatus("CANCELLED");
        entity.setIssuanceStatus("FAILED");
        entity.setFailureCode("CUSTOMER_CANCELLED");
        entity.setFailureMessage("Checkout cancelled by customer before payment confirmation.");
        entity = reconciliationRepository.save(entity);
        return toCheckoutStatusDto(entity, null);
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
            case "charge.refunded", "payment_intent.refunded" -> outcome = applyRefundState(
                    reconciliation,
                    event.eventId(),
                    event.failureMessage()
            );
            case "payment_intent.created", "payment_intent.processing", "payment_intent.requires_action" -> outcome = applyProviderPaymentState(
                    reconciliation,
                    normalizedType.endsWith("requires_action")
                            ? "requires_action"
                            : normalizedType.endsWith("processing")
                                    ? "processing"
                                    : "created",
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

    @Override
    @Transactional(readOnly = true)
    public StadiumTicketingAnalyticsDto getStadiumTicketingAnalytics(UUID stadiumId, Instant from, Instant to) {
        List<PaymentReconciliationEntity> checkouts = reconciliationRepository.findByStadiumId(stadiumId)
                .stream()
                .filter(c -> (from == null || (c.getCreatedAt() != null && !c.getCreatedAt().isBefore(from)))
                        && (to == null || (c.getCreatedAt() != null && !c.getCreatedAt().isAfter(to))))
                .toList();

        List<CustomerTicketEntity> tickets = customerTicketRepository.findByStadiumId(stadiumId)
                .stream()
                .filter(t -> (from == null || (t.getCreatedAt() != null && !t.getCreatedAt().isBefore(from)))
                        && (to == null || (t.getCreatedAt() != null && !t.getCreatedAt().isAfter(to))))
                .toList();

        List<OfficialSeatInventoryEntity> seats =
                officialSeatRepository.findByStadiumIdOrderBySectionCodeAscRowCodeAscSeatNumberAsc(stadiumId);

        long succeeded = checkouts.stream().filter(c -> "SUCCEEDED".equalsIgnoreCase(c.getPaymentStatus())).count();
        long failed = checkouts.stream().filter(c -> "FAILED".equalsIgnoreCase(c.getPaymentStatus())).count();
        long refunded = checkouts.stream().filter(c -> "REFUNDED".equalsIgnoreCase(c.getPaymentStatus())).count();
        long grossRev = checkouts.stream()
                .filter(c -> "SUCCEEDED".equalsIgnoreCase(c.getPaymentStatus()) || "REFUNDED".equalsIgnoreCase(c.getPaymentStatus()))
                .mapToLong(PaymentReconciliationEntity::getAmountCents).sum();
        long refundedAmt = checkouts.stream()
                .filter(c -> "REFUNDED".equalsIgnoreCase(c.getPaymentStatus()))
                .mapToLong(PaymentReconciliationEntity::getAmountCents).sum();

        long used = tickets.stream().filter(t -> "USED".equalsIgnoreCase(t.getTicketStatus())).count();
        long revoked = tickets.stream().filter(t -> "REVOKED".equalsIgnoreCase(t.getTicketStatus())).count();

        long pubTotal = seats.stream().filter(s -> "PUBLISHED".equalsIgnoreCase(s.getProvenanceStatus()) || "VERIFIED".equalsIgnoreCase(s.getProvenanceStatus())).count();
        long booked = seats.stream().filter(s -> "BOOKED".equalsIgnoreCase(s.getAvailabilityStatus())).count();
        long avail = seats.stream().filter(s -> "AVAILABLE".equalsIgnoreCase(s.getAvailabilityStatus())).count();
        long held = seats.stream().filter(s -> "HELD".equalsIgnoreCase(s.getAvailabilityStatus())).count();

        String origin = (checkouts.isEmpty() && tickets.isEmpty() && pubTotal == 0)
                ? "UNAVAILABLE_DATA"
                : "LIVE_DATA";

        return new StadiumTicketingAnalyticsDto(
                stadiumId, checkouts.size(), succeeded, failed, refunded,
                grossRev, refundedAmt, tickets.size(), used, revoked,
                pubTotal, booked, avail, held, origin, Instant.now()
        );
    }

    private PricingBreakdown computeAuthoritativePricing(
            StadiumDto stadium,
            String eventId,
            List<UUID> requestedSeatIds,
            String currency
    ) {
        List<UUID> uniqueSeatIds = new ArrayList<>(new LinkedHashSet<>(requestedSeatIds));
        if (uniqueSeatIds.size() != requestedSeatIds.size()) {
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

        Map<UUID, String> sectionTierById = Map.of();
        if (spatialMappingService != null) {
            sectionTierById = spatialMappingService.getPublicSpatialMappings(stadium.id(), null)
                    .sections()
                    .stream()
                    .filter(s -> s.id() != null && s.tier() != null)
                    .collect(Collectors.toMap(
                            SpatialSectionMappingDto::id,
                            SpatialSectionMappingDto::tier,
                            (a, b) -> a
                    ));
        }

        long subtotalCents = 0L;
        List<SeatPriceLineItem> lineItems = new ArrayList<>(uniqueSeatIds.size());
        for (UUID seatId : uniqueSeatIds) {
            OfficialSeatInventoryEntity seat = seatsById.get(seatId);
            TransactionalTicketIssuanceService.validateOfficialSeatBookable(seat, stadium.id(), eventId);

            String effectiveTier = firstNonBlank(
                    seat.getTier(),
                    sectionTierById.get(seat.getSeatingSectionId()),
                    "CAT3"
            );
            long unitPriceCents;
            String pricingSource;
            if (seat.getPriceCents() != null && seat.getPriceCents() > 0L) {
                unitPriceCents = seat.getPriceCents();
                pricingSource = "OFFICIAL_SEAT_PRICE";
            } else {
                unitPriceCents = resolveTierPriceCents(effectiveTier);
                pricingSource = "SERVER_SECTION_TIER_SCHEDULE";
            }

            subtotalCents = Math.addExact(subtotalCents, unitPriceCents);
            lineItems.add(new SeatPriceLineItem(
                    seat.getId(),
                    seat.getOfficialSeatCode(),
                    seat.getSectionCode(),
                    seat.getRowCode(),
                    seat.getSeatNumber(),
                    effectiveTier,
                    unitPriceCents,
                    pricingSource
            ));
        }

        long taxCents = taxRateBps > 0 ? Math.round(subtotalCents * (taxRateBps / 10000.0d)) : 0L;
        long feeCents = 0L;
        long totalCents = Math.addExact(Math.addExact(subtotalCents, taxCents), feeCents);

        return new PricingBreakdown(uniqueSeatIds, subtotalCents, taxCents, feeCents, totalCents, currency, lineItems);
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

        if ("REFUNDED".equalsIgnoreCase(reconciliation.getPaymentStatus())) {
            return "ALREADY_REFUNDED";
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

        if ("ISSUED".equalsIgnoreCase(reconciliation.getIssuanceStatus())
                || "SUCCEEDED".equalsIgnoreCase(reconciliation.getPaymentStatus())) {
            // Protect against out-of-order delayed webhooks overwriting SUCCEEDED/ISSUED
            reconciliationRepository.save(reconciliation);
            return "ALREADY_ISSUED";
        }

        reconciliation.setPaymentStatus(switch (normalized) {
            case "requires_action" -> "REQUIRES_ACTION";
            case "processing" -> "PROCESSING";
            case "created" -> "PENDING";
            default -> "PENDING";
        });
        reconciliationRepository.save(reconciliation);
        return "PROCESSED";
    }

    private String applyRefundState(
            PaymentReconciliationEntity reconciliation,
            String webhookEventId,
            String reason
    ) {
        if ("REFUNDED".equalsIgnoreCase(reconciliation.getPaymentStatus())) {
            return "ALREADY_REFUNDED";
        }
        Instant now = Instant.now();
        reconciliation.setLastWebhookEventId(webhookEventId);
        reconciliation.setPaymentStatus("REFUNDED");
        reconciliation.setRefundedAt(now);
        reconciliation.setFailureCode("PAYMENT_REFUNDED");
        reconciliation.setFailureMessage(
                reason != null && !reason.isBlank()
                        ? reason
                        : "Payment refunded by Stripe; associated unused passes have been revoked."
        );
        reconciliationRepository.save(reconciliation);

        List<CustomerTicketEntity> issuedTickets =
                customerTicketRepository.findAllByPaymentReconciliationId(reconciliation.getId());
        for (CustomerTicketEntity ticket : issuedTickets) {
            if (!"USED".equalsIgnoreCase(ticket.getTicketStatus())) {
                ticket.setTicketStatus("REVOKED");
                customerTicketRepository.save(ticket);

                if (ticket.getOfficialSeatId() != null) {
                    officialSeatRepository.findById(ticket.getOfficialSeatId()).ifPresent(seat -> {
                        if ("BOOKED".equalsIgnoreCase(seat.getAvailabilityStatus())) {
                            seat.setAvailabilityStatus("AVAILABLE");
                            seat.setAvailabilityUpdatedAt(now);
                            officialSeatRepository.save(seat);
                        }
                    });
                }

                if (auditRepository != null) {
                    TicketValidationAuditEntity audit = new TicketValidationAuditEntity();
                    audit.setCustomerTicketId(ticket.getId());
                    audit.setTicketCode(ticket.getTicketCode());
                    audit.setMatchId(ticket.getMatchId());
                    audit.setActorUserId(ticket.getOwnerUserId());
                    audit.setActorFirebaseUid(ticket.getOwnerFirebaseUid());
                    audit.setActionType("PAYMENT_REFUND_REVOKED");
                    audit.setValidationStatus("REVOKED");
                    audit.setValidationOutcome("REVOKED");
                    audit.setProviderCode("STRIPE_WEBHOOK_REFUND");
                    audit.setDetailMessage("Ticket revoked after confirmed payment refund event " + webhookEventId);
                    auditRepository.save(audit);
                }
            }
        }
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
        String metaCheckoutId = metadata.get("checkoutId");
        if (metaCheckoutId != null && !metaCheckoutId.isBlank()
                && !reconciliation.getId().toString().equalsIgnoreCase(metaCheckoutId.trim())) {
            return false;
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
                        .map(t -> toSafeTicketDto(t, entity))
                        .toList();

        long subtotal = entity.getSubtotalCents() > 0 ? entity.getSubtotalCents() : entity.getAmountCents();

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
                subtotal,
                entity.getTaxCents(),
                entity.getFeeCents(),
                entity.getTaxRateBps(),
                entity.getMatchId(),
                entity.getStadiumId(),
                entity.getStadiumCode(),
                entity.getVenueName(),
                entity.getEventId(),
                entity.getEventTitle(),
                entity.getFailureCode(),
                entity.getFailureMessage(),
                entity.getConfirmedAt(),
                entity.getIssuedAt(),
                entity.getRefundedAt(),
                entity.getCreatedAt(),
                issuedTickets
        );
    }

    private CustomerTicketDto toSafeTicketDto(CustomerTicketEntity entity, PaymentReconciliationEntity rec) {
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
                entity.getUpdatedAt(),
                entity.getMatchId(),
                entity.getMaskedCredential(),
                entity.getValidationStatus(),
                entity.getStandName(),
                entity.getSectionCode(),
                entity.getBlockCode(),
                entity.getRowCode(),
                entity.getSeatNumber(),
                entity.getRecommendedGateCode(),
                entity.getRecommendedGateId(),
                entity.getSpatialProvenanceStatus(),
                rec != null ? rec.getId() : entity.getPaymentReconciliationId(),
                rec != null ? rec.getPaymentStatus() : null,
                rec != null ? rec.getIssuanceStatus() : null,
                entity.getValidatedAt(),
                entity.getValidatedGateCode()
        );
    }

    private UserProfileDto resolveAuthenticatedUser(String firebaseUid) {
        if (firebaseUid == null || firebaseUid.isBlank()) {
            throw new UnauthorizedException("Authentication required for ticket checkout.");
        }
        return userPublicService.findByFirebaseUid(firebaseUid.trim())
                .orElseThrow(() -> new UnauthorizedException("Authenticated user record not found."));
    }

    private String normalizeCurrency(String rawCurrency) {
        if (rawCurrency == null || rawCurrency.isBlank()) {
            return defaultCurrency;
        }
        return rawCurrency.trim().toUpperCase(Locale.ROOT);
    }

    private static long resolveTierPriceCents(String tier) {
        if (tier == null) return PRICE_CAT3_CENTS;
        return switch (tier.trim().toUpperCase(Locale.ROOT)) {
            case "VIP", "HOSPITALITY", "CORPORATE_BOX", "SUITES" -> PRICE_VIP_CENTS;
            case "CAT1", "PREMIUM", "CLUB", "PAVILION", "NORTH_PAVILION" -> PRICE_CAT1_CENTS;
            case "CAT2", "LOWER_TIER", "EAST_STAND", "WEST_STAND" -> PRICE_CAT2_CENTS;
            default -> PRICE_CAT3_CENTS;
        };
    }

    private static String firstNonBlank(String a, String b, String fallback) {
        if (a != null && !a.isBlank()) return a.trim();
        if (b != null && !b.isBlank()) return b.trim();
        return fallback;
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
            case "processing" -> "PROCESSING";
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

    private record PricingBreakdown(
            List<UUID> uniqueSeatIds,
            long subtotalCents,
            long taxCents,
            long feeCents,
            long totalCents,
            String currency,
            List<SeatPriceLineItem> lineItems
    ) {
    }
}
