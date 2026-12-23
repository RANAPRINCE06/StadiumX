package com.stadiumx.ticketing.internal;

import com.stadiumx.stadiums.api.SpatialMappingService;
import com.stadiumx.stadiums.api.dto.SpatialGateMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialSectionMappingDto;
import com.stadiumx.stadiums.api.dto.StadiumSpatialMappingBundleDto;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import com.stadiumx.ticketing.api.TicketCredentialValidationProvider;
import com.stadiumx.ticketing.api.dto.GateValidationOutcome;
import com.stadiumx.ticketing.api.dto.LinkTicketCommand;
import com.stadiumx.ticketing.api.dto.OfficialSeatInventoryDto;
import com.stadiumx.ticketing.infrastructure.persistence.TicketingProviderConnectionRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketingProviderConnectionEntity;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Provider-backed & authoritative registry ticket credential validator.
 * Rejects malformed or preview-only credentials, checks provider configuration state,
 * and resolves seats/gates strictly against VERIFIED / PUBLISHED spatial & inventory records.
 * Never elevates user-entered unverified seat details to VERIFIED provenance.
 */
@Component
public class RegistryTicketCredentialValidator implements TicketCredentialValidationProvider {

    private static final Pattern SAFE_CREDENTIAL_PATTERN =
            Pattern.compile("^[A-Za-z0-9\\-_.:]{6,128}$");
    private static final Set<String> PUBLIC_PROVENANCE = Set.of("VERIFIED", "PUBLISHED");
    private static final List<String> DISALLOWED_PREFIXES = List.of("PREVIEW-", "ESTIMATED-", "FAKE-", "DEMO-");

    private final OfficialSeatInventoryService officialSeatInventoryService;
    private final SpatialMappingService spatialMappingService;
    private final TicketingProviderConnectionRepository providerRepository;
    private final TicketCredentialService ticketCredentialService;

    public RegistryTicketCredentialValidator(
            OfficialSeatInventoryService officialSeatInventoryService,
            SpatialMappingService spatialMappingService,
            TicketingProviderConnectionRepository providerRepository
    ) {
        this(officialSeatInventoryService, spatialMappingService, providerRepository, null);
    }

    @Autowired
    public RegistryTicketCredentialValidator(
            OfficialSeatInventoryService officialSeatInventoryService,
            SpatialMappingService spatialMappingService,
            TicketingProviderConnectionRepository providerRepository,
            TicketCredentialService ticketCredentialService
    ) {
        this.officialSeatInventoryService = officialSeatInventoryService;
        this.spatialMappingService = spatialMappingService;
        this.providerRepository = providerRepository;
        this.ticketCredentialService = ticketCredentialService;
    }

    @Override
    public GateCredentialCheckResult verifyPresentedCredential(
            PresentedCredentialSnapshot ticket,
            String presentedSignature,
            String presentedRawCredential,
            UUID scannerStadiumId,
            UUID scannerMatchId,
            String scannerMatchCode,
            Instant now
    ) {
        if (ticket == null) {
            return new GateCredentialCheckResult(
                    false,
                    GateValidationOutcome.INVALID_CREDENTIAL,
                    "STADIUMX_REGISTRY",
                    "Ticket pass not found or credential signature does not match any persisted record."
            );
        }

        boolean isStadiumXIssued = ticket.paymentReconciliationId() != null && ticket.credentialSalt() != null;
        String verificationSource = isStadiumXIssued
                ? "STADIUMX_ISSUED"
                : ("VERIFIED".equalsIgnoreCase(ticket.validationStatus())
                        ? "EXTERNAL_INVENTORY_LINKED"
                        : "EXTERNAL_PROVIDER_UNCONFIGURED");

        // 1. Cryptographic signature or hashed passcode verification
        if (isStadiumXIssued) {
            if (ticketCredentialService == null
                    || presentedSignature == null
                    || presentedSignature.isBlank()) {
                return new GateCredentialCheckResult(
                        false,
                        GateValidationOutcome.INVALID_CREDENTIAL,
                        verificationSource,
                        "StadiumX-issued ticket requires a valid server-signed cryptographic QR signature."
                );
            }
            UUID anchorId = ticket.officialSeatId() != null ? ticket.officialSeatId() : ticket.stadiumId();
            String expectedSig = ticketCredentialService.deriveSignedQrSignature(
                    ticket.ticketCode(),
                    ticket.credentialSalt(),
                    ticket.ownerUserId(),
                    ticket.eventId(),
                    anchorId
            );
            String presentedFingerprint = TicketCredentialService.computeQrCredentialFingerprint(presentedSignature);
            boolean sigMatches = constantTimeEquals(expectedSig, presentedSignature.trim().toLowerCase(Locale.ROOT));
            boolean fpMatches = ticket.credentialFingerprint() != null
                    && constantTimeEquals(ticket.credentialFingerprint(), presentedFingerprint);
            if (!sigMatches || !fpMatches) {
                return new GateCredentialCheckResult(
                        false,
                        GateValidationOutcome.INVALID_CREDENTIAL,
                        verificationSource,
                        "QR cryptographic signature verification failed for StadiumX ticket " + ticket.ticketCode() + "."
                );
            }
        } else {
            String candidate = (presentedRawCredential != null && !presentedRawCredential.isBlank())
                    ? presentedRawCredential.trim()
                    : (presentedSignature != null ? presentedSignature.trim() : "");
            if (ticket.credentialFingerprint() == null || candidate.isBlank()) {
                return new GateCredentialCheckResult(
                        false,
                        GateValidationOutcome.INVALID_CREDENTIAL,
                        verificationSource,
                        "Presented credential does not match the linked ticket fingerprint."
                );
            }
            String presentedLinkFp = TicketCredentialService.sha256Hex("LINK|" + candidate.toUpperCase(Locale.ROOT));
            if (!constantTimeEquals(ticket.credentialFingerprint(), presentedLinkFp)) {
                return new GateCredentialCheckResult(
                        false,
                        GateValidationOutcome.INVALID_CREDENTIAL,
                        verificationSource,
                        "Ticket credential fingerprint verification failed."
                );
            }
            if (!"VERIFIED".equalsIgnoreCase(ticket.validationStatus())) {
                return new GateCredentialCheckResult(
                        false,
                        GateValidationOutcome.INVALID_CREDENTIAL,
                        "EXTERNAL_PROVIDER_UNCONFIGURED",
                        "External ticketing provider is not configured; unverified linked credential cannot be admitted."
                );
            }
        }

        // 2. Lifecycle status checks (REVOKED/CANCELLED checked before general payment settlement so refunded revoked passes report REVOKED clearly)
        String status = ticket.ticketStatus() != null
                ? ticket.ticketStatus().trim().toUpperCase(Locale.ROOT)
                : "VALID";
        if ("REVOKED".equals(status) || "CANCELLED".equals(status) || "REFUNDED".equalsIgnoreCase(ticket.paymentStatus())) {
            return new GateCredentialCheckResult(
                    false,
                    GateValidationOutcome.REVOKED,
                    verificationSource,
                    "Ticket has been " + ("REFUNDED".equalsIgnoreCase(ticket.paymentStatus()) ? "REFUNDED & REVOKED" : status) + " and cannot be admitted."
            );
        }

        // 3. Payment settlement check for checkout-issued tickets
        if (ticket.paymentReconciliationId() != null) {
            if (!"SUCCEEDED".equalsIgnoreCase(ticket.paymentStatus())
                    || !"ISSUED".equalsIgnoreCase(ticket.issuanceStatus())) {
                return new GateCredentialCheckResult(
                        false,
                        GateValidationOutcome.PAYMENT_NOT_CONFIRMED,
                        verificationSource,
                        "Payment reconciliation is not settled (status=" + ticket.paymentStatus() + "). Entry denied."
                );
            }
        }

        if ("USED".equals(status)) {
            return new GateCredentialCheckResult(
                    false,
                    GateValidationOutcome.ALREADY_USED,
                    verificationSource,
                    "Duplicate entry blocked: this ticket pass has already been used."
            );
        }
        if ("EXPIRED".equals(status) || (ticket.expiresAt() != null && now != null && ticket.expiresAt().isBefore(now))) {
            return new GateCredentialCheckResult(
                    false,
                    GateValidationOutcome.EXPIRED,
                    verificationSource,
                    "Ticket pass has expired and is no longer valid for gate entry."
            );
        }

        // 4. Venue and match context check
        if (scannerStadiumId != null && ticket.stadiumId() != null && !scannerStadiumId.equals(ticket.stadiumId())) {
            return new GateCredentialCheckResult(
                    false,
                    GateValidationOutcome.WRONG_MATCH,
                    verificationSource,
                    "Ticket is valid only for another stadium venue."
            );
        }
        if (scannerMatchId != null) {
            boolean matchesId = ticket.matchId() != null && scannerMatchId.equals(ticket.matchId());
            boolean matchesCode = scannerMatchCode != null
                    && ticket.eventId() != null
                    && scannerMatchCode.equalsIgnoreCase(ticket.eventId());
            if (!matchesId && !matchesCode) {
                return new GateCredentialCheckResult(
                        false,
                        GateValidationOutcome.WRONG_MATCH,
                        verificationSource,
                        "Ticket does not belong to the selected match fixture."
                );
            }
        }

        return new GateCredentialCheckResult(
                true,
                GateValidationOutcome.ACCEPTED,
                verificationSource,
                "Cryptographic ticket verification succeeded. Entry authorized."
        );
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) return false;
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8)
        );
    }

    @Override
    public ValidationOutcome validateTicketCredential(
            LinkTicketCommand command,
            UUID stadiumId,
            String matchCode
    ) {
        if (command == null || command.ticketCredential() == null) {
            return rejected("MISSING_CREDENTIAL", "Ticket credential is required.");
        }
        String rawCredential = command.ticketCredential().trim();
        String upperCredential = rawCredential.toUpperCase(Locale.ROOT);
        if (!SAFE_CREDENTIAL_PATTERN.matcher(rawCredential).matches()) {
            return rejected(
                    "INVALID_CREDENTIAL_FORMAT",
                    "Ticket credential must be 6-128 alphanumeric, '-', '_', '.', or ':' characters."
            );
        }
        for (String disallowed : DISALLOWED_PREFIXES) {
            if (upperCredential.startsWith(disallowed)) {
                return rejected(
                        "DISALLOWED_PREVIEW_CREDENTIAL",
                        "Demo or preview credentials cannot be linked as verified stadium passes."
                );
            }
        }

        String requestedProvider = normalizeUpper(command.providerCode());
        if (requestedProvider != null) {
            Optional<TicketingProviderConnectionEntity> conn =
                    providerRepository.findByProviderCodeIgnoreCase(requestedProvider);
            if (conn.isPresent() && !conn.get().isEnabled()) {
                return new ValidationOutcome(
                        true,
                        "PENDING_VALIDATION",
                        requestedProvider,
                        "Credential format accepted; external ticketing provider '" + requestedProvider
                                + "' is currently unconfigured/disabled, so ticket remains PENDING_VALIDATION.",
                        null, null, null, normalizeUpper(command.sectionCode()),
                        null, normalizeUpper(command.rowCode()), normalizeOptional(command.seatNumber()),
                        null, null, null, "UNVERIFIED"
                );
            }
        }

        StadiumSpatialMappingBundleDto verifiedSpatial =
                spatialMappingService.getPublicSpatialMappings(stadiumId, null);
        List<OfficialSeatInventoryDto> verifiedSeats =
                officialSeatInventoryService.getPublishedSeatsForStadium(stadiumId, null)
                        .stream()
                        .filter(s -> isPublicProvenance(s.provenanceStatus()))
                        .toList();

        OfficialSeatInventoryDto matchedSeat = findMatchingVerifiedSeat(command, verifiedSeats);
        String resolvedSectionCode = matchedSeat != null
                ? matchedSeat.sectionCode()
                : normalizeUpper(command.sectionCode());

        SpatialSectionMappingDto matchedSection = findMatchingVerifiedSection(
                resolvedSectionCode,
                matchedSeat != null ? matchedSeat.seatingSectionId() : null,
                verifiedSpatial.sections()
        );

        SpatialGateMappingDto recommendedGate = findRecommendedVerifiedGate(
                matchedSection,
                command.preferredGateCode(),
                verifiedSpatial.gates()
        );

        if (matchedSeat != null) {
            String provenance = normalizeUpper(matchedSeat.spatialObjectId() != null && matchedSection != null
                    ? matchedSection.provenanceStatus()
                    : matchedSeat.provenanceStatus());
            return new ValidationOutcome(
                    true,
                    "VERIFIED",
                    requestedProvider != null ? requestedProvider : "OFFICIAL_INVENTORY_REGISTRY",
                    "Ticket credential linked and matched against official verified seat inventory.",
                    matchedSeat.id(),
                    matchedSeat.seatingSectionId(),
                    firstNonBlank(matchedSeat.standName(), matchedSection != null ? matchedSection.standName() : null),
                    matchedSeat.sectionCode(),
                    firstNonBlank(matchedSeat.blockCode(), matchedSection != null ? matchedSection.blockCode() : null),
                    matchedSeat.rowCode(),
                    matchedSeat.seatNumber(),
                    firstNonBlank(matchedSeat.tier(), matchedSection != null ? matchedSection.tier() : null),
                    recommendedGate != null ? recommendedGate.gateCode() : null,
                    recommendedGate != null ? recommendedGate.id() : null,
                    provenance
            );
        }

        if (matchedSection != null) {
            return new ValidationOutcome(
                    true,
                    "PENDING_VALIDATION",
                    requestedProvider != null ? requestedProvider : "LOCAL_CREDENTIAL_PARSER",
                    "Ticket credential recorded for match " + matchCode
                            + ". Section '" + matchedSection.sectionCode()
                            + "' is spatially verified, but individual seat verification requires official ticketing provider confirmation.",
                    null,
                    matchedSection.id(),
                    matchedSection.standName(),
                    matchedSection.sectionCode(),
                    matchedSection.blockCode(),
                    normalizeUpper(command.rowCode()),
                    normalizeOptional(command.seatNumber()),
                    matchedSection.tier(),
                    recommendedGate != null ? recommendedGate.gateCode() : null,
                    recommendedGate != null ? recommendedGate.id() : null,
                    matchedSection.provenanceStatus()
            );
        }

        return new ValidationOutcome(
                true,
                "PENDING_VALIDATION",
                requestedProvider != null ? requestedProvider : "LOCAL_CREDENTIAL_PARSER",
                "Ticket credential recorded, but official seat inventory and verified spatial section mapping are unavailable for this stadium.",
                null,
                null,
                null,
                normalizeUpper(command.sectionCode()),
                null,
                normalizeUpper(command.rowCode()),
                normalizeOptional(command.seatNumber()),
                null,
                null,
                null,
                "UNVERIFIED"
        );
    }

    private static OfficialSeatInventoryDto findMatchingVerifiedSeat(
            LinkTicketCommand command,
            List<OfficialSeatInventoryDto> verifiedSeats
    ) {
        String officialCode = normalizeUpper(command.officialSeatCode());
        if (officialCode != null) {
            Optional<OfficialSeatInventoryDto> byCode = verifiedSeats.stream()
                    .filter(s -> officialCode.equalsIgnoreCase(s.officialSeatCode()))
                    .findFirst();
            if (byCode.isPresent()) {
                return byCode.get();
            }
        }
        String sec = normalizeUpper(command.sectionCode());
        String row = normalizeUpper(command.rowCode());
        String num = normalizeOptional(command.seatNumber());
        if (sec != null && row != null && num != null) {
            return verifiedSeats.stream()
                    .filter(s -> sec.equalsIgnoreCase(s.sectionCode())
                            && row.equalsIgnoreCase(s.rowCode())
                            && num.equalsIgnoreCase(s.seatNumber()))
                    .findFirst()
                    .orElse(null);
        }
        return null;
    }

    private static SpatialSectionMappingDto findMatchingVerifiedSection(
            String sectionCode,
            UUID sectionId,
            List<SpatialSectionMappingDto> verifiedSections
    ) {
        if (sectionId != null) {
            Optional<SpatialSectionMappingDto> byId = verifiedSections.stream()
                    .filter(s -> sectionId.equals(s.id()))
                    .findFirst();
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        if (sectionCode == null) {
            return null;
        }
        return verifiedSections.stream()
                .filter(s -> sectionCode.equalsIgnoreCase(s.sectionCode()))
                .findFirst()
                .orElse(null);
    }

    private static SpatialGateMappingDto findRecommendedVerifiedGate(
            SpatialSectionMappingDto matchedSection,
            String preferredGateCode,
            List<SpatialGateMappingDto> verifiedGates
    ) {
        if (verifiedGates == null || verifiedGates.isEmpty()) {
            return null;
        }
        String cleanPreferred = normalizeUpper(preferredGateCode);
        if (matchedSection != null) {
            List<String> linked = matchedSection.associatedGateCodes();
            if (cleanPreferred != null && linked.stream().anyMatch(g -> cleanPreferred.equalsIgnoreCase(g))) {
                Optional<SpatialGateMappingDto> explicit = verifiedGates.stream()
                        .filter(g -> cleanPreferred.equalsIgnoreCase(g.gateCode()))
                        .findFirst();
                if (explicit.isPresent()) {
                    return explicit.get();
                }
            }
            if (linked != null && !linked.isEmpty()) {
                Optional<SpatialGateMappingDto> accessibleLinked = verifiedGates.stream()
                        .filter(g -> linked.stream().anyMatch(c -> c.equalsIgnoreCase(g.gateCode())))
                        .filter(SpatialGateMappingDto::accessible)
                        .findFirst();
                if (accessibleLinked.isPresent()) {
                    return accessibleLinked.get();
                }
                return verifiedGates.stream()
                        .filter(g -> linked.stream().anyMatch(c -> c.equalsIgnoreCase(g.gateCode())))
                        .findFirst()
                        .orElse(null);
            }
        }
        if (cleanPreferred != null) {
            Optional<SpatialGateMappingDto> exact = verifiedGates.stream()
                    .filter(g -> cleanPreferred.equalsIgnoreCase(g.gateCode()))
                    .findFirst();
            if (exact.isPresent()) {
                return exact.get();
            }
        }
        return null;
    }

    private static ValidationOutcome rejected(String code, String message) {
        return new ValidationOutcome(
                false, "REJECTED", code, message,
                null, null, null, null, null, null, null, null, null, null, null
        );
    }

    private static boolean isPublicProvenance(String provenanceStatus) {
        return provenanceStatus != null && PUBLIC_PROVENANCE.contains(provenanceStatus.trim().toUpperCase(Locale.ROOT));
    }

    private static String normalizeUpper(String raw) {
        return (raw == null || raw.isBlank()) ? null : raw.trim().toUpperCase(Locale.ROOT);
    }

    private static String normalizeOptional(String raw) {
        return (raw == null || raw.isBlank()) ? null : raw.trim();
    }

    private static String firstNonBlank(String a, String b) {
        String ca = normalizeOptional(a);
        return ca != null ? ca : normalizeOptional(b);
    }
}
