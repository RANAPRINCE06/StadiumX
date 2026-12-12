package com.stadiumx.ticketing.internal;

import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.Venue3DModelManifestService;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import com.stadiumx.ticketing.api.TicketingProviderGateway;
import com.stadiumx.ticketing.api.TicketingReadinessService;
import com.stadiumx.ticketing.api.dto.ProviderConnectionStatus;
import com.stadiumx.ticketing.api.dto.ProviderHealthResult;
import com.stadiumx.ticketing.api.dto.StadiumBookingReadinessDto;
import com.stadiumx.ticketing.api.dto.TicketingProviderStatusDto;
import com.stadiumx.ticketing.infrastructure.persistence.TicketingProviderConnectionRepository;
import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketingProviderConnectionEntity;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TicketingReadinessServiceImpl implements TicketingReadinessService {

    static final String VISUAL_PREVIEW_NOTICE =
            "Visual 3D preview seats (PREVIEW-*) are approximate reference markers and are strictly separated from verified official seat inventory.";

    private final StadiumPublicService stadiumPublicService;
    private final Venue3DModelManifestService modelManifestService;
    private final OfficialSeatInventoryService officialSeatInventoryService;
    private final TicketingProviderConnectionRepository providerRepository;
    private final List<TicketingProviderGateway> providerGateways;
    private final ResilientTicketingProviderEvaluator providerEvaluator;

    @Autowired
    public TicketingReadinessServiceImpl(
            StadiumPublicService stadiumPublicService,
            Venue3DModelManifestService modelManifestService,
            OfficialSeatInventoryService officialSeatInventoryService,
            TicketingProviderConnectionRepository providerRepository,
            List<TicketingProviderGateway> providerGateways,
            ResilientTicketingProviderEvaluator providerEvaluator
    ) {
        this.stadiumPublicService = stadiumPublicService;
        this.modelManifestService = modelManifestService;
        this.officialSeatInventoryService = officialSeatInventoryService;
        this.providerRepository = providerRepository;
        this.providerGateways = providerGateways != null ? providerGateways : List.of();
        this.providerEvaluator = providerEvaluator;
    }

    @Override
    public StadiumBookingReadinessDto getPublicBookingReadiness(UUID stadiumId, String eventId) {
        return computeReadiness(stadiumId, eventId, false);
    }

    @Override
    public StadiumBookingReadinessDto getOperatorBookingReadiness(UUID stadiumId, String eventId) {
        return computeReadiness(stadiumId, eventId, true);
    }

    @Override
    @Transactional(readOnly = true)
    public List<TicketingProviderStatusDto> getProviderStatuses() {
        Map<String, TicketingProviderStatusDto> byCode = new LinkedHashMap<>();

        for (TicketingProviderConnectionEntity entity : providerRepository.findAllByOrderByProviderCodeAsc()) {
            byCode.put(
                    entity.getProviderCode(),
                    new TicketingProviderStatusDto(
                            entity.getProviderCode(),
                            entity.getDisplayName(),
                            entity.getAdapterType(),
                            parseStatus(entity.getConnectionStatus()),
                            entity.isEnabled(),
                            entity.getFreshnessTtlSeconds(),
                            entity.getLastHealthCheckAt(),
                            entity.getLastErrorCode(),
                            entity.getLastErrorMessage()
                    )
            );
        }

        for (TicketingProviderGateway gateway : providerGateways) {
            if (!byCode.containsKey(gateway.getProviderCode())) {
                ProviderHealthResult health = gateway.checkHealth();
                byCode.put(
                        gateway.getProviderCode(),
                        new TicketingProviderStatusDto(
                                gateway.getProviderCode(),
                                gateway.getDisplayName(),
                                gateway.getAdapterType(),
                                health.status(),
                                !UnconfiguredTicketingProviderGateway.PROVIDER_CODE.equals(gateway.getProviderCode()),
                                0,
                                health.checkedAt(),
                                health.status() == ProviderConnectionStatus.CONNECTED ? null : health.status().name(),
                                health.message()
                        )
                );
            }
        }

        return List.copyOf(byCode.values());
    }

    @Override
    @Transactional
    public TicketingProviderStatusDto evaluateAndCheckProvider(String providerCode, UUID stadiumId, String eventId) {
        TicketingProviderGateway gateway = providerGateways.stream()
                .filter(g -> g.getProviderCode().equalsIgnoreCase(providerCode))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("TicketingProviderGateway", providerCode));

        ProviderHealthResult health = gateway.checkHealth();
        ResilientTicketingProviderEvaluator.EvaluatedAvailability eval =
                stadiumId != null ? providerEvaluator.evaluate(gateway, stadiumId, eventId) : null;

        ProviderConnectionStatus effectiveStatus = eval != null ? eval.status() : health.status();
        String errorCode = eval != null
                ? eval.errorCode()
                : (effectiveStatus == ProviderConnectionStatus.CONNECTED ? null : effectiveStatus.name());
        String errorMessage = eval != null && eval.errorMessage() != null
                ? eval.errorMessage()
                : health.message();

        TicketingProviderConnectionEntity entity = providerRepository.findByProviderCodeIgnoreCase(gateway.getProviderCode())
                .orElseGet(TicketingProviderConnectionEntity::new);
        entity.setProviderCode(gateway.getProviderCode());
        entity.setDisplayName(gateway.getDisplayName());
        entity.setAdapterType(gateway.getAdapterType());
        entity.setConnectionStatus(effectiveStatus.name());
        entity.setEnabled(!UnconfiguredTicketingProviderGateway.PROVIDER_CODE.equals(gateway.getProviderCode()));
        if (eval != null && eval.freshnessTtlSeconds() > 0) {
            entity.setFreshnessTtlSeconds(eval.freshnessTtlSeconds());
        }
        entity.setLastHealthCheckAt(Instant.now());
        entity.setLastErrorCode(errorCode);
        entity.setLastErrorMessage(errorMessage);

        TicketingProviderConnectionEntity saved = providerRepository.save(entity);
        return new TicketingProviderStatusDto(
                saved.getProviderCode(),
                saved.getDisplayName(),
                saved.getAdapterType(),
                parseStatus(saved.getConnectionStatus()),
                saved.isEnabled(),
                saved.getFreshnessTtlSeconds(),
                saved.getLastHealthCheckAt(),
                saved.getLastErrorCode(),
                saved.getLastErrorMessage()
        );
    }

    private StadiumBookingReadinessDto computeReadiness(UUID stadiumId, String eventId, boolean includeOperatorCounts) {
        StadiumDto stadium = stadiumPublicService.getStadiumById(stadiumId);

        List<StadiumLevelDto> levels = stadiumPublicService.getLevelsByStadiumId(stadiumId);
        int verifiedLevelCount = (int) levels.stream()
                .filter(l -> "ACTIVE".equalsIgnoreCase(l.status()))
                .count();
        int verifiedGateCount = stadiumPublicService.getGatesByStadiumId(stadiumId).size();
        int verifiedSectionCount = stadiumPublicService.getSectionsByStadiumId(stadiumId).size();

        boolean hasActiveCoordRef = hasVerifiedCoordinateReference(stadiumId);
        boolean hasPublishedSpatialGeometry = hasActiveCoordRef || verifiedGateCount > 0 || verifiedSectionCount > 0;
        boolean hasPublished3DModel = hasPublished3DModel(stadiumId);

        long publishedSeatCount = officialSeatInventoryService.countPublishedSeats(stadiumId);
        Long unpublishedSeatCount = includeOperatorCounts
                ? officialSeatInventoryService.countUnpublishedSeats(stadiumId)
                : null;

        TicketingProviderGateway activeGateway = selectPreferredGateway();
        ResilientTicketingProviderEvaluator.EvaluatedAvailability eval =
                providerEvaluator.evaluate(activeGateway, stadiumId, eventId);

        boolean inventoryLive = publishedSeatCount > 0
                && eval.status() == ProviderConnectionStatus.CONNECTED
                && !eval.validSeats().isEmpty();

        boolean checkoutEnabled = hasPublishedSpatialGeometry
                && publishedSeatCount > 0
                && eval.bookable()
                && eval.status() == ProviderConnectionStatus.CONNECTED;

        String readinessMessage = buildReadinessMessage(
                stadium.code(),
                hasPublishedSpatialGeometry,
                hasPublished3DModel,
                publishedSeatCount,
                eval
        );

        return new StadiumBookingReadinessDto(
                stadium.id(),
                stadium.code(),
                stadium.name(),
                hasPublishedSpatialGeometry,
                verifiedLevelCount,
                verifiedGateCount,
                verifiedSectionCount,
                hasPublished3DModel,
                publishedSeatCount,
                unpublishedSeatCount,
                inventoryLive,
                checkoutEnabled,
                eval.providerCode(),
                eval.status(),
                eval.fetchedAt(),
                eval.freshnessTtlSeconds(),
                VISUAL_PREVIEW_NOTICE,
                readinessMessage
        );
    }

    private boolean hasVerifiedCoordinateReference(UUID stadiumId) {
        try {
            SpatialCoordinateReferenceDto coordRef = stadiumPublicService.getActiveCoordinateReference(stadiumId);
            return coordRef != null;
        } catch (ResourceNotFoundException ex) {
            return false;
        }
    }

    private boolean hasPublished3DModel(UUID stadiumId) {
        try {
            return modelManifestService.getPublishedModelForStadium(stadiumId, null) != null;
        } catch (ResourceNotFoundException ex) {
            return false;
        }
    }

    private TicketingProviderGateway selectPreferredGateway() {
        return providerGateways.stream()
                .filter(g -> !UnconfiguredTicketingProviderGateway.PROVIDER_CODE.equals(g.getProviderCode()))
                .findFirst()
                .orElseGet(() -> providerGateways.stream()
                        .findFirst()
                        .orElse(null));
    }

    private static String buildReadinessMessage(
            String stadiumCode,
            boolean hasPublishedSpatialGeometry,
            boolean hasPublished3DModel,
            long publishedSeatCount,
            ResilientTicketingProviderEvaluator.EvaluatedAvailability eval
    ) {
        if (!hasPublishedSpatialGeometry && publishedSeatCount == 0 && !hasPublished3DModel) {
            return stadiumCode + ": Verified spatial geometry, official 3D model, and official seat inventory are not yet published. Only visual preview/onboarding workflows are available.";
        }
        if (publishedSeatCount == 0) {
            return stadiumCode + ": No VERIFIED/PUBLISHED official seat inventory is available. Checkout remains disabled.";
        }
        if (eval.status() != ProviderConnectionStatus.CONNECTED) {
            return stadiumCode + ": Official seat inventory exists (" + publishedSeatCount
                    + " verified seats), but ticketing provider status is " + eval.status().name()
                    + ". Checkout remains disabled.";
        }
        if (!eval.bookable()) {
            return stadiumCode + ": Provider connected, but no live available seats were confirmed. Checkout remains disabled.";
        }
        return stadiumCode + ": Verified spatial data, published seat inventory (" + publishedSeatCount
                + "), and live ticketing provider are connected.";
    }

    private static ProviderConnectionStatus parseStatus(String raw) {
        if (raw == null || raw.isBlank()) {
            return ProviderConnectionStatus.UNCONFIGURED;
        }
        try {
            return ProviderConnectionStatus.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return ProviderConnectionStatus.UNCONFIGURED;
        }
    }
}
