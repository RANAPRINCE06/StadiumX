package com.stadiumx.fan.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.fan.api.FanExperienceService;
import com.stadiumx.fan.api.dto.FanDtos.ChecklistItemDto;
import com.stadiumx.fan.api.dto.FanDtos.CreateOrUpdatePlanRequest;
import com.stadiumx.fan.api.dto.FanDtos.FacilityDiscoveryItemDto;
import com.stadiumx.fan.api.dto.FanDtos.FanDashboardDto;
import com.stadiumx.fan.api.dto.FanDtos.FanDataOrigin;
import com.stadiumx.fan.api.dto.FanDtos.FanPreferencesDto;
import com.stadiumx.fan.api.dto.FanDtos.FanRecommendationDto;
import com.stadiumx.fan.api.dto.FanDtos.MatchdayPlanDto;
import com.stadiumx.fan.api.dto.FanDtos.MatchdayTimelineEntryDto;
import com.stadiumx.fan.api.dto.FanDtos.NavigationActivityDto;
import com.stadiumx.fan.api.dto.FanDtos.RecordNavigationActivityRequest;
import com.stadiumx.fan.api.dto.FanDtos.UpdateFanPreferencesRequest;
import com.stadiumx.fan.api.dto.FanDtos.UpsertChecklistItemRequest;
import com.stadiumx.fan.infrastructure.persistence.FanPreferencesRepository;
import com.stadiumx.fan.infrastructure.persistence.MatchdayNavigationActivityRepository;
import com.stadiumx.fan.infrastructure.persistence.MatchdayPlanChecklistItemRepository;
import com.stadiumx.fan.infrastructure.persistence.MatchdayPlanRepository;
import com.stadiumx.fan.infrastructure.persistence.entity.FanPreferencesEntity;
import com.stadiumx.fan.infrastructure.persistence.entity.MatchdayNavigationActivityEntity;
import com.stadiumx.fan.infrastructure.persistence.entity.MatchdayPlanChecklistItemEntity;
import com.stadiumx.fan.infrastructure.persistence.entity.MatchdayPlanEntity;
import com.stadiumx.groups.api.GroupPublicService;
import com.stadiumx.groups.api.dto.GroupDtos.GroupSummaryDto;
import com.stadiumx.matches.api.MatchPublicService;
import com.stadiumx.matches.api.dto.MatchAnnouncementDto;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.notifications.api.NotificationPublicService;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationPageDto;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import com.stadiumx.ticketing.api.CustomerTicketWalletService;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.ticketing.api.dto.CustomerTicketPageDto;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FanExperienceServiceImpl implements FanExperienceService {

    public static final String RECOMMENDATION_MODEL_LABEL =
            "RULE_BASED_EXPLAINABLE_V1 (Transparent Rules — Not ML-Trained)";

    private static final Set<String> SUPPORTED_LANGUAGES = Set.of("en", "hi", "gu");
    private static final List<String[]> DEFAULT_CHECKLIST = List.of(
            new String[]{"ticket-ready", "Verify match ticket is available in My Tickets wallet", "TICKET"},
            new String[]{"entry-gate", "Confirm recommended entry gate and walking route", "NAVIGATION"},
            new String[]{"valid-id", "Carry government-issued photo ID matching booking name", "PREPARATION"},
            new String[]{"hydrate", "Locate nearest drinking water & restroom facilities", "COMFORT"},
            new String[]{"group-sync", "Confirm meeting point with your matchday group (optional)", "GROUP"}
    );

    private final FanPreferencesRepository prefsRepo;
    private final MatchdayPlanRepository planRepo;
    private final MatchdayPlanChecklistItemRepository checklistRepo;
    private final MatchdayNavigationActivityRepository navActivityRepo;
    private final UserPublicService userPublicService;
    private final StadiumPublicService stadiumPublicService;
    private final MatchPublicService matchPublicService;
    private final CustomerTicketWalletService ticketWalletService;
    private final GroupPublicService groupService;
    private final NotificationPublicService notificationService;
    private final ObjectMapper objectMapper;

    public FanExperienceServiceImpl(
            FanPreferencesRepository prefsRepo,
            MatchdayPlanRepository planRepo,
            MatchdayPlanChecklistItemRepository checklistRepo,
            MatchdayNavigationActivityRepository navActivityRepo,
            UserPublicService userPublicService,
            StadiumPublicService stadiumPublicService,
            MatchPublicService matchPublicService,
            CustomerTicketWalletService ticketWalletService,
            GroupPublicService groupService,
            NotificationPublicService notificationService,
            ObjectMapper objectMapper
    ) {
        this.prefsRepo = prefsRepo;
        this.planRepo = planRepo;
        this.checklistRepo = checklistRepo;
        this.navActivityRepo = navActivityRepo;
        this.userPublicService = userPublicService;
        this.stadiumPublicService = stadiumPublicService;
        this.matchPublicService = matchPublicService;
        this.ticketWalletService = ticketWalletService;
        this.groupService = groupService;
        this.notificationService = notificationService;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public FanDashboardDto getDashboard(String firebaseUid, UUID stadiumId) {
        UserProfileDto user = requireUser(firebaseUid);
        StadiumDto stadium = stadiumId != null ? stadiumPublicService.getStadiumById(stadiumId) : null;
        UUID effectiveStadiumId = stadium != null ? stadium.id() : null;

        FanPreferencesDto prefs = toPreferencesDto(prefsRepo.findByUserId(user.id()).orElse(null));
        List<MatchSummaryDto> matches = matchPublicService
                .searchPublicMatches(null, null, effectiveStadiumId, null, null, null)
                .stream()
                .filter(m -> !"COMPLETED".equalsIgnoreCase(m.matchStatus())
                        && !"CANCELLED".equalsIgnoreCase(m.matchStatus()))
                .limit(10)
                .toList();

        CustomerTicketPageDto walletPage = ticketWalletService
                .getWalletTicketsForUser(firebaseUid, null, effectiveStadiumId, 0, 10);
        List<CustomerTicketDto> tickets = walletPage != null && walletPage.items() != null
                ? walletPage.items()
                : List.of();

        List<MatchdayPlanDto> plans = getPlansInternal(user, effectiveStadiumId, tickets, matches, prefs);
        MatchdayPlanDto activePlan = plans.isEmpty() ? null : plans.get(0);

        List<MatchAnnouncementDto> announcements = matches.isEmpty()
                ? List.of()
                : matchPublicService.getActiveAnnouncementsForMatch(matches.get(0).id());

        List<FacilityDiscoveryItemDto> recommendedFacilities = effectiveStadiumId != null
                ? discoverFacilitiesInternal(effectiveStadiumId, null, null, prefs.wheelchairAccessibleRouting(), prefs)
                        .stream().limit(6).toList()
                : List.of();

        NotificationPageDto notifications = notificationService.getNotificationsForUser(firebaseUid, false, 0, 10);
        List<NavigationActivityDto> recentNav = getRecentNavigationActivity(firebaseUid, effectiveStadiumId);
        List<GroupSummaryDto> groups = groupService.listGroupsForUser(firebaseUid, effectiveStadiumId);

        List<FanRecommendationDto> recs = buildRecommendations(
                prefs, matches, tickets, activePlan, recommendedFacilities, groups, announcements
        );

        return new FanDashboardDto(
                effectiveStadiumId,
                stadium != null ? stadium.code() : null,
                stadium != null ? stadium.name() : null,
                matches,
                tickets,
                activePlan,
                recommendedFacilities,
                announcements,
                notifications,
                recentNav,
                groups,
                recs,
                prefs,
                prefs.consentPersonalization()
                        ? "Personalization uses explicit opt-in preferences only (" + RECOMMENDATION_MODEL_LABEL + ")."
                        : "Personalization disabled by user consent. Only neutral venue and match context is shown.",
                Instant.now()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public FanPreferencesDto getPreferences(String firebaseUid) {
        UserProfileDto user = requireUser(firebaseUid);
        return toPreferencesDto(prefsRepo.findByUserId(user.id()).orElse(null));
    }

    @Override
    @Transactional
    public FanPreferencesDto updatePreferences(String firebaseUid, UpdateFanPreferencesRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        String lang = request.preferredLanguage().trim().toLowerCase(Locale.ROOT);
        if (!SUPPORTED_LANGUAGES.contains(lang)) {
            throw new BusinessValidationException("Unsupported preferredLanguage. Allowed: en, hi, gu.");
        }

        FanPreferencesEntity entity = prefsRepo.findByUserId(user.id())
                .orElseGet(() -> {
                    FanPreferencesEntity p = new FanPreferencesEntity();
                    p.setUserId(user.id());
                    return p;
                });
        entity.setWheelchairAccessibleRouting(Boolean.TRUE.equals(request.wheelchairAccessibleRouting()));
        entity.setReducedWalkingPreference(Boolean.TRUE.equals(request.reducedWalkingPreference()));
        entity.setPreferredLanguage(lang);
        entity.setFoodPreferencesJson(writeStringList(request.foodPreferences()));
        entity.setFacilityPreferencesJson(writeStringList(request.facilityPreferences()));
        entity.setArrivalLeadMinutes(request.arrivalLeadMinutes());
        entity.setChecklistRemindersEnabled(Boolean.TRUE.equals(request.checklistRemindersEnabled()));
        entity.setInAppNotificationsEnabled(Boolean.TRUE.equals(request.inAppNotificationsEnabled()));
        entity.setMatchdayRemindersEnabled(Boolean.TRUE.equals(request.matchdayRemindersEnabled()));
        entity.setGroupUpdatesEnabled(Boolean.TRUE.equals(request.groupUpdatesEnabled()));
        entity.setTicketUpdatesEnabled(Boolean.TRUE.equals(request.ticketUpdatesEnabled()));
        entity.setGateFacilityAlertsEnabled(Boolean.TRUE.equals(request.gateFacilityAlertsEnabled()));
        entity.setAnnouncementsEnabled(Boolean.TRUE.equals(request.announcementsEnabled()));
        // External providers are not configured — keep disabled regardless of client request
        entity.setEmailNotificationsEnabled(false);
        entity.setSmsNotificationsEnabled(false);
        entity.setPushNotificationsEnabled(false);
        entity.setConsentPersonalization(Boolean.TRUE.equals(request.consentPersonalization()));

        return toPreferencesDto(prefsRepo.save(entity));
    }

    @Override
    @Transactional(readOnly = true)
    public List<MatchdayPlanDto> getPlans(String firebaseUid, UUID stadiumId) {
        UserProfileDto user = requireUser(firebaseUid);
        FanPreferencesDto prefs = toPreferencesDto(prefsRepo.findByUserId(user.id()).orElse(null));
        CustomerTicketPageDto walletPage = ticketWalletService.getWalletTicketsForUser(firebaseUid, null, stadiumId, 0, 20);
        List<CustomerTicketDto> tickets = walletPage != null && walletPage.items() != null ? walletPage.items() : List.of();
        List<MatchSummaryDto> matches = matchPublicService.searchPublicMatches(null, null, stadiumId, null, null, null);
        return getPlansInternal(user, stadiumId, tickets, matches, prefs);
    }

    @Override
    @Transactional
    public MatchdayPlanDto upsertPlan(String firebaseUid, CreateOrUpdatePlanRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        StadiumDto stadium = stadiumPublicService.getStadiumById(request.stadiumId());
        FanPreferencesDto prefs = toPreferencesDto(prefsRepo.findByUserId(user.id()).orElse(null));

        CustomerTicketDto linkedTicket = null;
        if (request.ticketId() != null) {
            linkedTicket = ticketWalletService.getWalletTicketByIdForUser(firebaseUid, request.ticketId());
            if (!stadium.id().equals(linkedTicket.stadiumId())) {
                throw new BusinessValidationException("Linked ticket does not belong to the selected stadium.");
            }
        }

        MatchSummaryDto match = request.matchId() != null
                ? matchPublicService.findPublicMatchSummary(request.matchId()).orElse(null)
                : null;

        MatchdayPlanEntity plan = (request.matchId() != null
                ? planRepo.findFirstByUserIdAndStadiumIdAndMatchId(user.id(), stadium.id(), request.matchId())
                : java.util.Optional.<MatchdayPlanEntity>empty())
                .orElseGet(() -> {
                    MatchdayPlanEntity p = new MatchdayPlanEntity();
                    p.setUserId(user.id());
                    p.setStadiumId(stadium.id());
                    p.setMatchId(request.matchId());
                    return p;
                });

        plan.setTicketId(linkedTicket != null ? linkedTicket.id() : null);
        String defaultTitle = match != null ? match.title() + " Plan" : stadium.name() + " Matchday Plan";
        plan.setPlanTitle(request.planTitle() != null && !request.planTitle().isBlank()
                ? request.planTitle().trim()
                : defaultTitle);

        Instant arrival = request.suggestedArrivalAt();
        if (arrival == null && match != null && match.scheduledStartAt() != null) {
            arrival = match.scheduledStartAt().minus(Duration.ofMinutes(prefs.arrivalLeadMinutes()));
        }
        plan.setSuggestedArrivalAt(arrival);
        plan.setAccessibleRoutePreferred(request.accessibleRoutePreferred() != null
                ? request.accessibleRoutePreferred()
                : prefs.wheelchairAccessibleRouting());
        plan.setNotes(request.notes() != null ? request.notes().trim() : null);
        plan.setProvenanceStatus(linkedTicket != null
                ? mapSpatialOrigin(linkedTicket.spatialProvenanceStatus() != null
                        ? linkedTicket.spatialProvenanceStatus()
                        : linkedTicket.provenanceStatus()).name()
                : FanDataOrigin.ESTIMATED_DATA.name());
        boolean isNew = plan.getId() == null;
        plan = planRepo.save(plan);

        if (isNew) {
            int order = 0;
            for (String[] def : DEFAULT_CHECKLIST) {
                MatchdayPlanChecklistItemEntity item = new MatchdayPlanChecklistItemEntity();
                item.setPlanId(plan.getId());
                item.setItemKey(def[0]);
                item.setLabel(def[1]);
                item.setCategory(def[2]);
                item.setSortOrder(order++);
                checklistRepo.save(item);
            }
        }

        List<MatchdayPlanChecklistItemEntity> items = checklistRepo.findByPlanIdOrderBySortOrderAsc(plan.getId());
        List<MatchAnnouncementDto> announcements = plan.getMatchId() != null
                ? matchPublicService.getActiveAnnouncementsForMatch(plan.getMatchId())
                : List.of();
        return toPlanDto(plan, items, linkedTicket, match, announcements);
    }

    @Override
    @Transactional
    public ChecklistItemDto toggleChecklistItem(String firebaseUid, UUID planId, UUID itemId, boolean completed) {
        UserProfileDto user = requireUser(firebaseUid);
        planRepo.findByIdAndUserId(planId, user.id())
                .orElseThrow(() -> new ResourceNotFoundException("MatchdayPlan", planId));
        MatchdayPlanChecklistItemEntity item = checklistRepo.findByIdAndPlanId(itemId, planId)
                .orElseThrow(() -> new ResourceNotFoundException("ChecklistItem", itemId));
        item.setCompleted(completed);
        item.setCompletedAt(completed ? Instant.now() : null);
        return toChecklistDto(checklistRepo.save(item));
    }

    @Override
    @Transactional
    public ChecklistItemDto addChecklistItem(String firebaseUid, UUID planId, UpsertChecklistItemRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        planRepo.findByIdAndUserId(planId, user.id())
                .orElseThrow(() -> new ResourceNotFoundException("MatchdayPlan", planId));
        String key = request.itemKey().trim().toLowerCase(Locale.ROOT);
        MatchdayPlanChecklistItemEntity item = checklistRepo.findByPlanIdAndItemKey(planId, key)
                .orElseGet(() -> {
                    MatchdayPlanChecklistItemEntity created = new MatchdayPlanChecklistItemEntity();
                    created.setPlanId(planId);
                    created.setItemKey(key);
                    created.setSortOrder(100);
                    return created;
                });
        item.setLabel(request.label().trim());
        item.setCategory(request.category() != null && !request.category().isBlank()
                ? request.category().trim().toUpperCase(Locale.ROOT)
                : "PREPARATION");
        if (request.completed() != null) {
            item.setCompleted(request.completed());
            item.setCompletedAt(request.completed() ? Instant.now() : null);
        }
        return toChecklistDto(checklistRepo.save(item));
    }

    @Override
    @Transactional
    public NavigationActivityDto recordNavigationActivity(String firebaseUid, RecordNavigationActivityRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        stadiumPublicService.getStadiumById(request.stadiumId());

        MatchdayNavigationActivityEntity entity = new MatchdayNavigationActivityEntity();
        entity.setUserId(user.id());
        entity.setStadiumId(request.stadiumId());
        entity.setMatchId(request.matchId());
        entity.setOriginLabel(request.originLabel().trim());
        entity.setDestinationLabel(request.destinationLabel().trim());
        entity.setDestinationType(request.destinationType() != null && !request.destinationType().isBlank()
                ? request.destinationType().trim().toUpperCase(Locale.ROOT)
                : "GATE");
        entity.setEstimatedDurationSeconds(request.estimatedDurationSeconds());
        entity.setAccessibleRoute(Boolean.TRUE.equals(request.accessibleRoute()));
        entity.setDataOrigin(mapSpatialOrigin(request.dataOrigin()).name());
        entity.setVisitedAt(Instant.now());
        return toNavActivityDto(navActivityRepo.save(entity));
    }

    @Override
    @Transactional(readOnly = true)
    public List<NavigationActivityDto> getRecentNavigationActivity(String firebaseUid, UUID stadiumId) {
        UserProfileDto user = requireUser(firebaseUid);
        List<MatchdayNavigationActivityEntity> rows = stadiumId != null
                ? navActivityRepo.findTop20ByUserIdAndStadiumIdOrderByVisitedAtDesc(user.id(), stadiumId)
                : navActivityRepo.findTop20ByUserIdOrderByVisitedAtDesc(user.id());
        return rows.stream().map(FanExperienceServiceImpl::toNavActivityDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<FacilityDiscoveryItemDto> discoverFacilities(
            String firebaseUid, UUID stadiumId, String category, String query, boolean accessibleOnly
    ) {
        UserProfileDto user = requireUser(firebaseUid);
        FanPreferencesDto prefs = toPreferencesDto(prefsRepo.findByUserId(user.id()).orElse(null));
        return discoverFacilitiesInternal(stadiumId, category, query, accessibleOnly, prefs);
    }

    @Override
    @Transactional(readOnly = true)
    public List<FanRecommendationDto> getRecommendations(String firebaseUid, UUID stadiumId, UUID matchId) {
        UserProfileDto user = requireUser(firebaseUid);
        FanPreferencesDto prefs = toPreferencesDto(prefsRepo.findByUserId(user.id()).orElse(null));
        List<MatchSummaryDto> matches = matchPublicService
                .searchPublicMatches(null, null, stadiumId, null, null, null);
        CustomerTicketPageDto walletPage = ticketWalletService.getWalletTicketsForUser(firebaseUid, null, stadiumId, 0, 10);
        List<CustomerTicketDto> tickets = walletPage != null && walletPage.items() != null ? walletPage.items() : List.of();
        List<MatchdayPlanDto> plans = getPlansInternal(user, stadiumId, tickets, matches, prefs);
        MatchdayPlanDto activePlan = plans.isEmpty() ? null : plans.get(0);
        List<FacilityDiscoveryItemDto> facilities = stadiumId != null
                ? discoverFacilitiesInternal(stadiumId, null, null, prefs.wheelchairAccessibleRouting(), prefs)
                : List.of();
        List<GroupSummaryDto> groups = groupService.listGroupsForUser(firebaseUid, stadiumId);
        UUID effectiveMatch = matchId != null ? matchId : (!matches.isEmpty() ? matches.get(0).id() : null);
        List<MatchAnnouncementDto> announcements = effectiveMatch != null
                ? matchPublicService.getActiveAnnouncementsForMatch(effectiveMatch)
                : List.of();
        return buildRecommendations(prefs, matches, tickets, activePlan, facilities, groups, announcements);
    }

    private List<MatchdayPlanDto> getPlansInternal(
            UserProfileDto user, UUID stadiumId,
            List<CustomerTicketDto> tickets, List<MatchSummaryDto> matches, FanPreferencesDto prefs
    ) {
        List<MatchdayPlanEntity> plans = stadiumId != null
                ? planRepo.findByUserIdAndStadiumIdOrderByUpdatedAtDesc(user.id(), stadiumId)
                : planRepo.findByUserIdOrderByUpdatedAtDesc(user.id());
        if (plans.isEmpty()) return List.of();

        // Batch-load all checklist items to prevent N+1 queries
        Set<UUID> planIds = plans.stream().map(MatchdayPlanEntity::getId).collect(Collectors.toSet());
        Map<UUID, List<MatchdayPlanChecklistItemEntity>> itemsByPlan = checklistRepo
                .findByPlanIdInOrderBySortOrderAsc(planIds)
                .stream()
                .collect(Collectors.groupingBy(MatchdayPlanChecklistItemEntity::getPlanId));

        Map<UUID, CustomerTicketDto> ticketById = tickets.stream()
                .collect(Collectors.toMap(CustomerTicketDto::id, t -> t, (a, b) -> a));
        Map<UUID, MatchSummaryDto> matchById = matches.stream()
                .collect(Collectors.toMap(MatchSummaryDto::id, m -> m, (a, b) -> a));
        Map<UUID, List<MatchAnnouncementDto>> announcementsByMatch = new java.util.HashMap<>();

        return plans.stream().map(p -> {
            CustomerTicketDto ticket = p.getTicketId() != null ? ticketById.get(p.getTicketId()) : null;
            MatchSummaryDto match = p.getMatchId() != null ? matchById.get(p.getMatchId()) : null;
            List<MatchAnnouncementDto> ann = p.getMatchId() != null
                    ? announcementsByMatch.computeIfAbsent(
                            p.getMatchId(),
                            matchPublicService::getActiveAnnouncementsForMatch)
                    : List.of();
            return toPlanDto(p, itemsByPlan.getOrDefault(p.getId(), List.of()), ticket, match, ann);
        }).toList();
    }

    private List<FacilityDiscoveryItemDto> discoverFacilitiesInternal(
            UUID stadiumId, String categoryFilter, String query, boolean accessibleOnly, FanPreferencesDto prefs
    ) {
        if (stadiumId == null) return List.of();
        stadiumPublicService.getStadiumById(stadiumId);
        List<FacilityDiscoveryItemDto> out = new ArrayList<>();

        List<StadiumFacilityDto> facilities = stadiumPublicService.getFacilitiesByStadiumId(stadiumId, null);
        for (StadiumFacilityDto f : facilities) {
            String normalizedCat = mapFacilityCategory(f.facilityType());
            boolean hasCoords = f.localX() != null && f.localY() != null
                    && Double.isFinite(f.localX()) && Double.isFinite(f.localY());
            boolean accessible = f.accessibilityAttributes() != null
                    && f.accessibilityAttributes().toLowerCase(Locale.ROOT).contains("wheelchair");
            FanDataOrigin origin = mapSpatialOrigin(f.provenanceStatus());
            boolean verifiedStatus = origin == FanDataOrigin.VERIFIED_DATA && f.operatingStatus() != null;

            out.add(new FacilityDiscoveryItemDto(
                    f.id(), f.stadiumId(), f.levelId(), normalizedCat, f.facilityType(), f.name(),
                    f.operatingStatus() != null ? f.operatingStatus() : "UNAVAILABLE",
                    verifiedStatus, accessible,
                    hasCoords ? f.localX() : null,
                    hasCoords ? f.localY() : null,
                    null, hasCoords, null,
                    hasCoords
                            ? "Walking duration requires an active PostGIS navigation route."
                            : "Coordinates unavailable — no distance or walking time fabricated.",
                    origin
            ));
        }

        // Include entry & exit gates as part of smart stadium discovery
        List<VenueGateDto> gates = stadiumPublicService.getGatesByStadiumId(stadiumId);
        for (VenueGateDto g : gates) {
            boolean hasCoords = g.localX() != null && g.localY() != null
                    && Double.isFinite(g.localX()) && Double.isFinite(g.localY());
            FanDataOrigin origin = mapSpatialOrigin(g.provenanceStatus());
            out.add(new FacilityDiscoveryItemDto(
                    g.id(), g.stadiumId(), g.levelId(), "GATES", g.gateType(),
                    g.gateCode() + " — " + g.name(),
                    g.status() != null ? g.status() : "UNAVAILABLE",
                    origin == FanDataOrigin.VERIFIED_DATA && g.status() != null,
                    g.isAccessible(),
                    hasCoords ? g.localX() : null,
                    hasCoords ? g.localY() : null,
                    g.localZ(), hasCoords, null,
                    hasCoords
                            ? "Use StadiumX Navigation to calculate verified walking route."
                            : "Gate coordinates unavailable — verify signage onsite.",
                    origin
            ));
        }

        String normCat = categoryFilter != null && !categoryFilter.isBlank()
                ? categoryFilter.trim().toUpperCase(Locale.ROOT) : null;
        String q = query != null && !query.isBlank()
                ? query.trim().toLowerCase(Locale.ROOT) : null;

        return out.stream()
                .filter(i -> normCat == null || "ALL".equals(normCat) || i.category().equalsIgnoreCase(normCat))
                .filter(i -> !accessibleOnly || i.accessible())
                .filter(i -> q == null
                        || i.name().toLowerCase(Locale.ROOT).contains(q)
                        || i.category().toLowerCase(Locale.ROOT).contains(q)
                        || i.rawType().toLowerCase(Locale.ROOT).contains(q))
                .sorted(Comparator
                        .comparing((FacilityDiscoveryItemDto i) -> prefs.facilityPreferences().contains(i.category()) ? 0 : 1)
                        .thenComparing(FacilityDiscoveryItemDto::category)
                        .thenComparing(FacilityDiscoveryItemDto::name))
                .toList();
    }

    private List<FanRecommendationDto> buildRecommendations(
            FanPreferencesDto prefs,
            List<MatchSummaryDto> matches,
            List<CustomerTicketDto> tickets,
            MatchdayPlanDto activePlan,
            List<FacilityDiscoveryItemDto> facilities,
            List<GroupSummaryDto> groups,
            List<MatchAnnouncementDto> announcements
    ) {
        List<FanRecommendationDto> recs = new ArrayList<>();
        if (!prefs.consentPersonalization()) {
            recs.add(new FanRecommendationDto(
                    "rec-neutral-info", "ANNOUNCEMENT",
                    "Personalization Paused by Preference",
                    "Personalized tips are paused because you turned off personalization consent.",
                    "Shown because consentPersonalization is set to false in Fan Preferences.",
                    RECOMMENDATION_MODEL_LABEL, 1.0, FanDataOrigin.VERIFIED_DATA,
                    "preferences", "Review Preferences"
            ));
            return recs;
        }

        if (!tickets.isEmpty()) {
            CustomerTicketDto t = tickets.get(0);
            String gate = t.recommendedGateCode() != null ? t.recommendedGateCode() : t.gateCode();
            recs.add(new FanRecommendationDto(
                    "rec-ticket-gate", "NAVIGATION",
                    gate != null ? "Inspect Entry Gate " + gate + " in 3D" : "Check Entry Gate for " + t.ticketCode(),
                    "Review your mapped seating section and recommended gate before heading to the venue.",
                    "Recommended because your ticket wallet contains active booking " + t.bookingReference() + ".",
                    RECOMMENDATION_MODEL_LABEL, gate != null ? 0.88 : 0.65,
                    mapSpatialOrigin(t.spatialProvenanceStatus() != null ? t.spatialProvenanceStatus() : t.provenanceStatus()),
                    "venues", "Open 3D Twin"
            ));
        }

        if (!matches.isEmpty() && matches.get(0).scheduledStartAt() != null) {
            Instant target = matches.get(0).scheduledStartAt().minus(Duration.ofMinutes(prefs.arrivalLeadMinutes()));
            recs.add(new FanRecommendationDto(
                    "rec-arrival", "PLANNING",
                    "Plan Arrival " + prefs.arrivalLeadMinutes() + " min Before First Ball",
                    "Target venue arrival around " + target + " for " + matches.get(0).title() + ".",
                    "Computed from your explicit arrivalLeadMinutes (" + prefs.arrivalLeadMinutes() + "m) and scheduled match start.",
                    RECOMMENDATION_MODEL_LABEL, 0.84, FanDataOrigin.ESTIMATED_DATA,
                    "planner", "Open Matchday Planner"
            ));
        }

        if (prefs.wheelchairAccessibleRouting()) {
            long accCount = facilities.stream().filter(FacilityDiscoveryItemDto::accessible).count();
            recs.add(new FanRecommendationDto(
                    "rec-accessible", "ACCESSIBILITY",
                    "Step-Free & Accessible Routing Enabled",
                    accCount > 0
                            ? accCount + " accessible facility/gate entries found in current venue catalog."
                            : "No verified accessible facility metadata is published yet for this venue.",
                    "Shown because you explicitly enabled wheelchairAccessibleRouting in Fan Preferences.",
                    RECOMMENDATION_MODEL_LABEL, accCount > 0 ? 0.82 : 0.45,
                    accCount > 0 ? FanDataOrigin.VERIFIED_DATA : FanDataOrigin.UNAVAILABLE_DATA,
                    "facilities", "Browse Accessible Facilities"
            ));
        }

        if (groups.isEmpty()) {
            recs.add(new FanRecommendationDto(
                    "rec-group", "GROUP",
                    "Coordinate Arrival With Friends",
                    "Create a private matchday group with revocable invite tokens and opt-in seat sharing.",
                    "Shown because you have not joined any active matchday group for this venue.",
                    RECOMMENDATION_MODEL_LABEL, 0.72, FanDataOrigin.VERIFIED_DATA,
                    "groups", "Create Group"
            ));
        } else if (groups.get(0).meetingPoint() == null) {
            recs.add(new FanRecommendationDto(
                    "rec-group-mp", "GROUP",
                    "Set a Meeting Point for " + groups.get(0).name(),
                    "Add an agreed meeting point label or verified zone so members can coordinate easily.",
                    "Shown because your active group '" + groups.get(0).name() + "' has no meeting point set.",
                    RECOMMENDATION_MODEL_LABEL, 0.78, FanDataOrigin.ESTIMATED_DATA,
                    "groups", "Update Meeting Point"
            ));
        }

        if (activePlan != null) {
            long pending = activePlan.checklist().stream().filter(c -> !c.completed()).count();
            if (pending > 0) {
                recs.add(new FanRecommendationDto(
                        "rec-checklist", "PLANNING",
                        pending + " Checklist Item(s) Remaining",
                        "Review your matchday checklist before leaving for the stadium.",
                        "Based on incomplete items in your saved matchday plan '" + activePlan.planTitle() + "'.",
                        RECOMMENDATION_MODEL_LABEL, 0.86, FanDataOrigin.VERIFIED_DATA,
                        "planner", "View Checklist"
                ));
            }
        }

        if (!announcements.isEmpty()) {
            recs.add(new FanRecommendationDto(
                    "rec-announcement", "ANNOUNCEMENT",
                    announcements.get(0).title(),
                    announcements.get(0).message(),
                    "Active official matchday announcement published for your selected match.",
                    RECOMMENDATION_MODEL_LABEL, 0.92, FanDataOrigin.VERIFIED_DATA,
                    "dashboard", "View Announcements"
            ));
        }

        return recs;
    }

    private MatchdayPlanDto toPlanDto(
            MatchdayPlanEntity plan,
            List<MatchdayPlanChecklistItemEntity> items,
            CustomerTicketDto ticket,
            MatchSummaryDto match,
            List<MatchAnnouncementDto> announcements
    ) {
        List<MatchdayTimelineEntryDto> timeline = new ArrayList<>();
        if (plan.getSuggestedArrivalAt() != null) {
            timeline.add(new MatchdayTimelineEntryDto(
                    "tl-arrival", plan.getSuggestedArrivalAt(),
                    "Suggested Venue Arrival",
                    "Based on your arrival lead preference (advisory only).",
                    "ARRIVAL", FanDataOrigin.ESTIMATED_DATA
            ));
        }
        if (match != null && match.gatesOpenAt() != null) {
            timeline.add(new MatchdayTimelineEntryDto(
                    "tl-gates", match.gatesOpenAt(),
                    "Stadium Gates Open",
                    match.venueName() + " gates scheduled to open.",
                    "GATE", mapSpatialOrigin(match.provenanceStatus())
            ));
        }
        if (match != null && match.scheduledStartAt() != null) {
            timeline.add(new MatchdayTimelineEntryDto(
                    "tl-start", match.scheduledStartAt(),
                    match.title(),
                    match.competition() != null ? match.competition() : "Scheduled fixture",
                    "MATCH", mapSpatialOrigin(match.provenanceStatus())
            ));
        }
        timeline.sort(Comparator.comparing(MatchdayTimelineEntryDto::timestamp));

        return new MatchdayPlanDto(
                plan.getId(), plan.getStadiumId(), plan.getMatchId(), plan.getTicketId(),
                plan.getPlanTitle(), plan.getSuggestedArrivalAt(), plan.isAccessibleRoutePreferred(),
                plan.getNotes(),
                ticket != null ? (ticket.recommendedGateCode() != null ? ticket.recommendedGateCode() : ticket.gateCode()) : null,
                ticket != null ? ticket.seatLabel() : null,
                ticket != null ? (ticket.sectionCode() != null ? ticket.sectionCode() : ticket.sectionLabel()) : null,
                null,
                "Walking duration is only shown when a verified PostGIS navigation route is calculated.",
                mapSpatialOrigin(plan.getProvenanceStatus()),
                items.stream().map(FanExperienceServiceImpl::toChecklistDto).toList(),
                timeline,
                announcements,
                plan.getUpdatedAt()
        );
    }

    private FanPreferencesDto toPreferencesDto(FanPreferencesEntity e) {
        if (e == null) {
            return new FanPreferencesDto(
                    false, false, "en", List.of(), List.of(), 90,
                    true, true, true, true, true, true, true,
                    false, false, false, true, false, null
            );
        }
        return new FanPreferencesDto(
                e.isWheelchairAccessibleRouting(),
                e.isReducedWalkingPreference(),
                e.getPreferredLanguage(),
                readStringList(e.getFoodPreferencesJson()),
                readStringList(e.getFacilityPreferencesJson()),
                e.getArrivalLeadMinutes(),
                e.isChecklistRemindersEnabled(),
                e.isInAppNotificationsEnabled(),
                e.isMatchdayRemindersEnabled(),
                e.isGroupUpdatesEnabled(),
                e.isTicketUpdatesEnabled(),
                e.isGateFacilityAlertsEnabled(),
                e.isAnnouncementsEnabled(),
                false, false, false,
                e.isConsentPersonalization(),
                false,
                e.getUpdatedAt()
        );
    }

    private UserProfileDto requireUser(String firebaseUid) {
        if (firebaseUid == null || firebaseUid.isBlank()) {
            throw new UnauthorizedException("Authentication required.");
        }
        return userPublicService.findByFirebaseUid(firebaseUid.trim())
                .orElseThrow(() -> new UnauthorizedException("Authenticated user profile not found."));
    }

    private List<String> readStringList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }

    private String writeStringList(List<String> list) {
        if (list == null || list.isEmpty()) return "[]";
        try {
            List<String> cleaned = list.stream()
                    .filter(s -> s != null && !s.isBlank())
                    .map(String::trim)
                    .limit(15)
                    .toList();
            return objectMapper.writeValueAsString(cleaned);
        } catch (Exception ex) {
            return "[]";
        }
    }

    private static String mapFacilityCategory(String rawType) {
        if (rawType == null) return "HELP_DESK";
        String u = rawType.trim().toUpperCase(Locale.ROOT);
        if (u.contains("FOOD") || u.contains("BEVERAGE") || u.contains("CONCESSION") || u.contains("CANTEEN")) return "FOOD_BEVERAGE";
        if (u.contains("RESTROOM") || u.contains("TOILET") || u.contains("WASHROOM")) return "RESTROOMS";
        if (u.contains("WATER") || u.contains("HYDRATION")) return "DRINKING_WATER";
        if (u.contains("FIRST_AID") || u.contains("FIRST AID")) return "FIRST_AID";
        if (u.contains("MEDICAL") || u.contains("CLINIC")) return "MEDICAL";
        if (u.contains("MERCH") || u.contains("SHOP") || u.contains("STORE")) return "MERCHANDISE";
        if (u.contains("PARK")) return "PARKING";
        if (u.contains("ACCESS") || u.contains("ELEVATOR") || u.contains("LIFT") || u.contains("RAMP") || u.contains("WHEELCHAIR")) return "ACCESSIBILITY";
        if (u.contains("GATE") || u.contains("EXIT") || u.contains("ENTRY")) return "GATES";
        return "HELP_DESK";
    }

    private static FanDataOrigin mapSpatialOrigin(String raw) {
        if (raw == null) return FanDataOrigin.UNAVAILABLE_DATA;
        String u = raw.trim().toUpperCase(Locale.ROOT);
        if (u.contains("VERIFIED") || u.contains("PUBLISHED")) return FanDataOrigin.VERIFIED_DATA;
        if (u.contains("ESTIMATED")) return FanDataOrigin.ESTIMATED_DATA;
        if (u.contains("SIMULATED")) return FanDataOrigin.SIMULATED_DATA;
        return FanDataOrigin.UNAVAILABLE_DATA;
    }

    private static ChecklistItemDto toChecklistDto(MatchdayPlanChecklistItemEntity i) {
        return new ChecklistItemDto(
                i.getId(), i.getItemKey(), i.getLabel(), i.getCategory(),
                i.isCompleted(), i.getCompletedAt(), i.getSortOrder()
        );
    }

    private static NavigationActivityDto toNavActivityDto(MatchdayNavigationActivityEntity n) {
        return new NavigationActivityDto(
                n.getId(), n.getStadiumId(), n.getMatchId(),
                n.getOriginLabel(), n.getDestinationLabel(), n.getDestinationType(),
                n.getEstimatedDurationSeconds(), n.isAccessibleRoute(),
                mapSpatialOrigin(n.getDataOrigin()), n.getVisitedAt()
        );
    }
}
