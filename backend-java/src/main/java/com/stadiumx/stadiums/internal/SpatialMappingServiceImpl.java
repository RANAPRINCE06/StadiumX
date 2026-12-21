package com.stadiumx.stadiums.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.SpatialMappingService;
import com.stadiumx.stadiums.api.dto.SpatialGateMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialMappingDecisionCommand;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand.GateMappingItem;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand.SeatMappingItem;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand.SectionMappingItem;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportResultDto;
import com.stadiumx.stadiums.api.dto.SpatialMappingValidationIssueDto;
import com.stadiumx.stadiums.api.dto.SpatialSeatMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialSectionMappingDto;
import com.stadiumx.stadiums.api.dto.StadiumSpatialMappingBundleDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import com.stadiumx.ticketing.api.OfficialSeatInventoryService;
import com.stadiumx.ticketing.api.dto.OfficialSeatInventoryDto;
import com.stadiumx.ticketing.api.dto.RegisterOfficialSeatCommand;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SpatialMappingServiceImpl implements SpatialMappingService {

    private static final Set<String> PUBLIC_PROVENANCE = Set.of("VERIFIED", "PUBLISHED");
    private static final Set<String> ALLOWED_TIERS = Set.of(
            "LOWER", "UPPER", "LOWER_TIER", "UPPER_TIER", "CLUB_LOUNGE", "VIP_BOX", "GENERAL_STAND"
    );
    private static final Set<String> ALLOWED_GATE_TYPES = Set.of(
            "MAIN_GATE", "SPECTATOR_ENTRANCE", "VIP_ENTRANCE", "STAFF_ENTRANCE",
            "EMERGENCY_EXIT", "INTERNAL_ACCESS", "PEDESTRIAN_OUTER", "VIP_VEHICULAR", "SERVICE_GATE"
    );
    private static final Set<String> IMPORT_ALLOWED_MODES = Set.of("PENDING_VERIFICATION", "ESTIMATED");
    private static final double MAX_LOCAL_EXTENT_M = 2500.0;
    private static final double MAX_ELEVATION_M = 500.0;

    private final StadiumRepository stadiumRepository;
    private final StadiumLevelRepository levelRepository;
    private final SeatingSectionRepository sectionRepository;
    private final VenueGateRepository gateRepository;
    private final OfficialSeatInventoryService officialSeatInventoryService;

    private final GeometryFactory geoFactory4326 = new GeometryFactory(new PrecisionModel(), 4326);
    private final GeometryFactory localFactory0 = new GeometryFactory(new PrecisionModel(), 0);

    public SpatialMappingServiceImpl(
            StadiumRepository stadiumRepository,
            StadiumLevelRepository levelRepository,
            SeatingSectionRepository sectionRepository,
            VenueGateRepository gateRepository,
            OfficialSeatInventoryService officialSeatInventoryService
    ) {
        this.stadiumRepository = stadiumRepository;
        this.levelRepository = levelRepository;
        this.sectionRepository = sectionRepository;
        this.gateRepository = gateRepository;
        this.officialSeatInventoryService = officialSeatInventoryService;
    }

    @Override
    @Transactional(readOnly = true)
    public StadiumSpatialMappingBundleDto getPublicSpatialMappings(UUID stadiumId, String sectionCode) {
        StadiumEntity stadium = requireStadium(stadiumId);
        Map<UUID, Integer> levelIndexById = loadLevelIndexById(stadiumId);

        List<SeatingSectionEntity> verifiedSections = sectionRepository
                .findVerifiedByStadiumIdOrderBySectionCodeAsc(stadiumId)
                .stream()
                .filter(s -> isPublicProvenance(s.getProvenanceStatus()))
                .toList();

        List<VenueGateEntity> verifiedGates = gateRepository
                .findVerifiedByStadiumIdOrderByGateCodeAsc(stadiumId)
                .stream()
                .filter(g -> isPublicProvenance(g.getProvenanceStatus()))
                .toList();

        List<OfficialSeatInventoryDto> publishedSeats = (sectionCode != null && !sectionCode.isBlank())
                ? officialSeatInventoryService.getPublishedSeatsForSection(stadiumId, sectionCode)
                : officialSeatInventoryService.getPublishedSeatsForStadium(stadiumId, null);

        List<OfficialSeatInventoryDto> filteredSeats = publishedSeats.stream()
                .filter(s -> isPublicProvenance(s.provenanceStatus()))
                .toList();

        return assembleBundle(
                stadium,
                "PUBLIC_VERIFIED",
                levelIndexById,
                verifiedSections,
                verifiedGates,
                filteredSeats
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<SpatialSeatMappingDto> getPublicVerifiedSeatsForSection(UUID stadiumId, String sectionCode) {
        requireStadium(stadiumId);
        if (sectionCode == null || sectionCode.isBlank()) {
            return List.of();
        }
        return officialSeatInventoryService.getPublishedSeatsForSection(stadiumId, sectionCode)
                .stream()
                .filter(s -> isPublicProvenance(s.provenanceStatus()))
                .map(this::toSeatMappingDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public StadiumSpatialMappingBundleDto getOperatorSpatialMappings(UUID stadiumId, String sectionCode) {
        StadiumEntity stadium = requireStadium(stadiumId);
        Map<UUID, Integer> levelIndexById = loadLevelIndexById(stadiumId);

        List<SeatingSectionEntity> sections = sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadiumId);
        List<VenueGateEntity> gates = gateRepository.findByStadiumIdOrderByGateCodeAsc(stadiumId);
        List<OfficialSeatInventoryDto> allSeats = officialSeatInventoryService.getAllSeatsForOperator(stadiumId, null);
        if (sectionCode != null && !sectionCode.isBlank()) {
            String targetSection = sectionCode.trim().toUpperCase(Locale.ROOT);
            allSeats = allSeats.stream()
                    .filter(s -> s.sectionCode() != null && targetSection.equals(s.sectionCode().trim().toUpperCase(Locale.ROOT)))
                    .toList();
        }

        return assembleBundle(stadium, "OPERATOR_ALL", levelIndexById, sections, gates, allSeats);
    }

    @Override
    @Transactional(readOnly = true)
    public SpatialMappingImportResultDto previewImport(
            UUID stadiumId,
            SpatialMappingImportCommand command,
            String actor
    ) {
        StadiumEntity stadium = requireStadium(stadiumId);
        ValidationSummary summary = validateImportCommand(stadium.getId(), command);
        return new SpatialMappingImportResultDto(
                stadium.getId(),
                stadium.getCode(),
                true,
                summary.errorCount == 0,
                summary.assignedProvenance,
                summary.sectionsCount,
                summary.gatesCount,
                summary.seatsCount,
                summary.errorCount,
                summary.warningCount,
                summary.issues,
                List.of(),
                List.of(),
                List.of()
        );
    }

    @Override
    @Transactional
    public SpatialMappingImportResultDto commitImport(
            UUID stadiumId,
            SpatialMappingImportCommand command,
            String actor
    ) {
        StadiumEntity stadium = requireStadium(stadiumId);
        ValidationSummary summary = validateImportCommand(stadium.getId(), command);
        if (summary.errorCount > 0) {
            String firstError = summary.issues.stream()
                    .filter(i -> "ERROR".equals(i.severity()))
                    .map(i -> "[" + i.errorCode() + "] " + i.message())
                    .findFirst()
                    .orElse("Spatial mapping import validation failed");
            throw new BusinessValidationException(
                    "Spatial mapping import failed with " + summary.errorCount + " validation error(s): " + firstError);
        }

        String actorId = normalizeActor(actor);
        String batchProvenance = summary.assignedProvenance;
        String batchAttribution = normalizeOptional(command.sourceAttribution());

        Map<Integer, UUID> levelIdsByIndex = levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId)
                .stream()
                .collect(Collectors.toMap(
                        StadiumLevelEntity::getLevelIndex,
                        StadiumLevelEntity::getId,
                        (a, b) -> a
                ));

        Map<String, UUID> sectionIdsByCode = new HashMap<>();
        for (SeatingSectionEntity existing : sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadiumId)) {
            if (existing.getSectionCode() != null) {
                sectionIdsByCode.put(existing.getSectionCode().trim().toUpperCase(Locale.ROOT), existing.getId());
            }
        }

        List<UUID> createdSectionIds = new ArrayList<>();
        if (command.sections() != null) {
            for (SectionMappingItem item : command.sections()) {
                UUID levelId = resolveLevelId(item.levelIndex(), levelIdsByIndex);
                SeatingSectionEntity entity = new SeatingSectionEntity(
                        stadiumId,
                        levelId,
                        item.sectionCode().trim().toUpperCase(Locale.ROOT),
                        item.name().trim(),
                        item.tier() != null && !item.tier().isBlank()
                                ? item.tier().trim().toUpperCase(Locale.ROOT)
                                : "GENERAL_STAND",
                        item.capacity() != null ? item.capacity() : 0,
                        null,
                        null,
                        "ACTIVE",
                        batchProvenance
                );
                entity.setStandName(normalizeOptional(item.standName()));
                entity.setBlockCode(normalizeOptional(item.blockCode()));
                entity.setLocalCenterX(item.localCenterX());
                entity.setLocalCenterY(item.localCenterY());
                entity.setLocalCenterZ(item.localCenterZ());
                entity.setSourceAttribution(
                        firstNonBlank(item.sourceAttribution(), batchAttribution)
                );
                SeatingSectionEntity saved = sectionRepository.save(entity);
                sectionIdsByCode.put(saved.getSectionCode().toUpperCase(Locale.ROOT), saved.getId());
                createdSectionIds.add(saved.getId());
            }
        }

        List<UUID> createdGateIds = new ArrayList<>();
        if (command.gates() != null) {
            for (GateMappingItem item : command.gates()) {
                UUID levelId = resolveLevelId(item.levelIndex(), levelIdsByIndex);
                VenueGateEntity entity = new VenueGateEntity(
                        stadiumId,
                        levelId,
                        item.gateCode().trim().toUpperCase(Locale.ROOT),
                        item.name().trim(),
                        item.gateType() != null && !item.gateType().isBlank()
                                ? item.gateType().trim().toUpperCase(Locale.ROOT)
                                : "MAIN_GATE",
                        toPointGeo(item.longitude(), item.latitude()),
                        toPointLocal(item.localX(), item.localY()),
                        item.turnstileCount() != null ? item.turnstileCount() : 1,
                        item.accessible() == null || item.accessible(),
                        "OPERATIONAL",
                        batchProvenance
                );
                entity.setLocalElevationZ(item.localZ());
                entity.setEntryRestrictions(normalizeOptional(item.entryRestrictions()));
                entity.setAssociatedSections(joinNormalizedTokens(item.associatedSectionCodes()));
                entity.setSourceAttribution(
                        firstNonBlank(item.sourceAttribution(), batchAttribution)
                );
                VenueGateEntity saved = gateRepository.save(entity);
                createdGateIds.add(saved.getId());
            }
        }

        List<UUID> createdSeatIds = List.of();
        if (command.seats() != null && !command.seats().isEmpty()) {
            List<RegisterOfficialSeatCommand> seatCommands = new ArrayList<>(command.seats().size());
            for (SeatMappingItem seat : command.seats()) {
                String sectionKey = seat.sectionCode().trim().toUpperCase(Locale.ROOT);
                UUID sectionId = sectionIdsByCode.get(sectionKey);
                seatCommands.add(new RegisterOfficialSeatCommand(
                        sectionId,
                        sectionKey,
                        seat.rowCode().trim(),
                        seat.seatNumber().trim(),
                        seat.officialSeatCode().trim(),
                        sectionId,
                        "SEATING_SECTION",
                        normalizeOptional(seat.providerCode()),
                        normalizeOptional(seat.externalSeatRef()),
                        firstNonBlank(seat.sourceAttribution(), batchAttribution),
                        normalizeOptional(seat.tier()),
                        normalizeOptional(seat.standName()),
                        normalizeOptional(seat.blockCode()),
                        seat.localX(),
                        seat.localY(),
                        seat.localZ()
                ));
            }
            createdSeatIds = officialSeatInventoryService.registerSeatsWithInitialProvenance(
                    stadiumId,
                    actorId,
                    batchProvenance,
                    seatCommands
            );
        }

        return new SpatialMappingImportResultDto(
                stadium.getId(),
                stadium.getCode(),
                false,
                true,
                batchProvenance,
                summary.sectionsCount,
                summary.gatesCount,
                summary.seatsCount,
                0,
                summary.warningCount,
                summary.issues,
                createdSectionIds,
                createdGateIds,
                createdSeatIds
        );
    }

    @Override
    @Transactional
    public SpatialSectionMappingDto governSection(
            UUID stadiumId,
            UUID sectionId,
            SpatialMappingDecisionCommand command,
            String actor
    ) {
        requireStadium(stadiumId);
        if (command == null || command.action() == null || command.action().isBlank()) {
            throw new BusinessValidationException("action is required");
        }
        SeatingSectionEntity entity = sectionRepository.findById(sectionId)
                .filter(s -> stadiumId.equals(s.getStadiumId()))
                .orElseThrow(() -> new ResourceNotFoundException("SeatingSection", sectionId));

        String targetProvenance = resolveDecisionTarget(entity.getProvenanceStatus(), command.action(), command.reason(), "section");
        String normalizedActor = normalizeActor(actor);
        entity.setProvenanceStatus(targetProvenance);

        if ("VERIFIED".equals(targetProvenance) || "PUBLISHED".equals(targetProvenance)) {
            if (entity.getVerifiedAt() == null) {
                entity.setVerifiedBy(normalizedActor);
                entity.setVerifiedAt(Instant.now());
            }
            entity.setRejectionReason(null);
        } else if ("REJECTED".equals(targetProvenance) || "WITHDRAWN".equals(targetProvenance)) {
            entity.setRejectionReason(normalizeOptional(command.reason()));
        }

        SeatingSectionEntity saved = sectionRepository.save(entity);
        Map<UUID, Integer> levelIndexById = loadLevelIndexById(stadiumId);
        List<VenueGateEntity> gates = gateRepository.findByStadiumIdOrderByGateCodeAsc(stadiumId);
        List<OfficialSeatInventoryDto> allSeats = officialSeatInventoryService.getAllSeatsForOperator(stadiumId, null);
        return assembleBundle(
                requireStadium(stadiumId),
                "OPERATOR_ALL",
                levelIndexById,
                List.of(saved),
                gates,
                allSeats
        ).sections().get(0);
    }

    @Override
    @Transactional
    public SpatialGateMappingDto governGate(
            UUID stadiumId,
            UUID gateId,
            SpatialMappingDecisionCommand command,
            String actor
    ) {
        StadiumEntity stadium = requireStadium(stadiumId);
        if (command == null) {
            throw new BusinessValidationException("decision command is required");
        }
        VenueGateEntity entity = gateRepository.findById(gateId)
                .filter(g -> stadiumId.equals(g.getStadiumId()))
                .orElseThrow(() -> new ResourceNotFoundException("VenueGate", gateId));

        if (command.associatedSectionCodes() != null) {
            Set<String> validSections = sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadiumId)
                    .stream()
                    .map(s -> s.getSectionCode().trim().toUpperCase(Locale.ROOT))
                    .collect(Collectors.toSet());
            for (String code : command.associatedSectionCodes()) {
                if (code == null || code.isBlank()) {
                    continue;
                }
                String upper = code.trim().toUpperCase(Locale.ROOT);
                if (!validSections.contains(upper)) {
                    throw new BusinessValidationException(
                            "Associated section code '" + upper + "' does not exist in stadium " + stadium.getCode());
                }
            }
            entity.setAssociatedSections(joinNormalizedTokens(command.associatedSectionCodes()));
        }

        if (command.action() != null && !command.action().isBlank()) {
            String targetProvenance = resolveDecisionTarget(entity.getProvenanceStatus(), command.action(), command.reason(), "gate");
            String normalizedActor = normalizeActor(actor);
            entity.setProvenanceStatus(targetProvenance);

            if ("VERIFIED".equals(targetProvenance) || "PUBLISHED".equals(targetProvenance)) {
                if (entity.getVerifiedAt() == null) {
                    entity.setVerifiedBy(normalizedActor);
                    entity.setVerifiedAt(Instant.now());
                }
                entity.setRejectionReason(null);
            } else if ("REJECTED".equals(targetProvenance) || "WITHDRAWN".equals(targetProvenance)) {
                entity.setRejectionReason(normalizeOptional(command.reason()));
            }
        }

        VenueGateEntity saved = gateRepository.save(entity);
        Map<UUID, Integer> levelIndexById = loadLevelIndexById(stadiumId);
        return toGateMappingDto(saved, levelIndexById.get(saved.getLevelId()));
    }

    @Override
    @Transactional
    public SpatialSeatMappingDto governSeat(
            UUID stadiumId,
            UUID seatId,
            SpatialMappingDecisionCommand command,
            String actor
    ) {
        requireStadium(stadiumId);
        if (command == null || command.action() == null || command.action().isBlank()) {
            throw new BusinessValidationException("action is required");
        }
        String actionUpper = command.action().trim().toUpperCase(Locale.ROOT);
        String target = switch (actionUpper) {
            case "VERIFY" -> "VERIFIED";
            case "PUBLISH" -> "PUBLISHED";
            case "REJECT" -> "REJECTED";
            case "WITHDRAW" -> "WITHDRAWN";
            default -> throw new BusinessValidationException("Unsupported spatial mapping action: " + command.action());
        };
        OfficialSeatInventoryDto updated = officialSeatInventoryService.transitionSeatDecision(
                stadiumId,
                seatId,
                target,
                command.reason(),
                normalizeActor(actor)
        );
        return toSeatMappingDto(updated);
    }

    private ValidationSummary validateImportCommand(UUID stadiumId, SpatialMappingImportCommand command) {
        List<SpatialMappingValidationIssueDto> issues = new ArrayList<>();
        if (command == null) {
            issues.add(error("IMPORT", "PAYLOAD", "MISSING_PAYLOAD", "Import payload is required"));
            return new ValidationSummary(issues, "PENDING_VERIFICATION", 0, 0, 0);
        }

        String requestedMode = normalizeOptional(command.defaultProvenanceMode());
        String assignedProvenance;
        if (requestedMode == null) {
            assignedProvenance = "PENDING_VERIFICATION";
        } else {
            String upper = requestedMode.toUpperCase(Locale.ROOT);
            if (!IMPORT_ALLOWED_MODES.contains(upper)) {
                issues.add(error(
                        "IMPORT",
                        "PROVENANCE",
                        "PROVENANCE_ELEVATION_FORBIDDEN",
                        "Imports must enter PENDING_VERIFICATION or ESTIMATED; direct '" + upper + "' elevation is prohibited."
                ));
                assignedProvenance = "PENDING_VERIFICATION";
            } else {
                assignedProvenance = upper;
            }
        }

        String defaultAttribution = normalizeOptional(command.sourceAttribution());
        Map<Integer, UUID> existingLevels = loadLevelIdByIndex(stadiumId);

        Map<String, SeatingSectionEntity> existingSectionsByCode = new HashMap<>();
        for (SeatingSectionEntity s : sectionRepository.findByStadiumIdOrderBySectionCodeAsc(stadiumId)) {
            if (s.getSectionCode() != null) {
                existingSectionsByCode.put(s.getSectionCode().trim().toUpperCase(Locale.ROOT), s);
            }
        }
        Map<String, VenueGateEntity> existingGatesByCode = new HashMap<>();
        for (VenueGateEntity g : gateRepository.findByStadiumIdOrderByGateCodeAsc(stadiumId)) {
            if (g.getGateCode() != null) {
                existingGatesByCode.put(g.getGateCode().trim().toUpperCase(Locale.ROOT), g);
            }
        }

        List<SectionMappingItem> sections = command.sections() != null ? command.sections() : List.of();
        List<GateMappingItem> gates = command.gates() != null ? command.gates() : List.of();
        List<SeatMappingItem> seats = command.seats() != null ? command.seats() : List.of();

        if (sections.isEmpty() && gates.isEmpty() && seats.isEmpty()) {
            issues.add(error("IMPORT", "PAYLOAD", "EMPTY_IMPORT", "At least one section, gate, or seat must be provided."));
        }

        Set<String> batchSectionCodes = new HashSet<>();
        for (int i = 0; i < sections.size(); i++) {
            SectionMappingItem item = sections.get(i);
            String ref = item != null && item.sectionCode() != null ? item.sectionCode().trim() : "SECTION#" + (i + 1);
            if (item == null || item.sectionCode() == null || item.sectionCode().isBlank()) {
                issues.add(error("SECTION", ref, "MISSING_SECTION_CODE", "Section code is required."));
                continue;
            }
            String upperCode = item.sectionCode().trim().toUpperCase(Locale.ROOT);
            if (!batchSectionCodes.add(upperCode)) {
                issues.add(error("SECTION", upperCode, "DUPLICATE_CODE_IN_PAYLOAD", "Duplicate sectionCode '" + upperCode + "' in payload."));
            }
            if (existingSectionsByCode.containsKey(upperCode)) {
                SeatingSectionEntity existing = existingSectionsByCode.get(upperCode);
                if (isPublicProvenance(existing.getProvenanceStatus())) {
                    issues.add(error("SECTION", upperCode, "CONFLICT_VERIFIED_RECORD",
                            "Section '" + upperCode + "' already exists as VERIFIED/PUBLISHED and cannot be silently overwritten."));
                } else {
                    issues.add(error("SECTION", upperCode, "DUPLICATE_EXISTING_CODE",
                            "Section '" + upperCode + "' already exists in stadium catalog (" + existing.getProvenanceStatus() + ")."));
                }
            }
            if (item.name() == null || item.name().isBlank()) {
                issues.add(error("SECTION", upperCode, "MISSING_SECTION_NAME", "Section name is required for " + upperCode));
            }
            if (item.levelIndex() == null || !existingLevels.containsKey(item.levelIndex())) {
                issues.add(error("SECTION", upperCode, "MISSING_PARENT_LEVEL",
                        "Section '" + upperCode + "' references missing stadium level index: " + item.levelIndex()));
            }
            if (item.tier() != null && !item.tier().isBlank() && !ALLOWED_TIERS.contains(item.tier().trim().toUpperCase(Locale.ROOT))) {
                issues.add(error("SECTION", upperCode, "INVALID_TIER", "Unsupported tier '" + item.tier() + "' on section " + upperCode));
            }
            if (item.capacity() != null && item.capacity() < 0) {
                issues.add(error("SECTION", upperCode, "INVALID_CAPACITY", "Section capacity cannot be negative for " + upperCode));
            }
            if (firstNonBlank(item.sourceAttribution(), defaultAttribution) == null) {
                issues.add(error("SECTION", upperCode, "MISSING_PROVENANCE", "Source attribution / provenance documentation is required for section " + upperCode));
            }
            validateLocalCoordinates("SECTION", upperCode, item.localCenterX(), item.localCenterY(), item.localCenterZ(), issues);
        }

        Set<String> allKnownSectionCodes = new HashSet<>(existingSectionsByCode.keySet());
        allKnownSectionCodes.addAll(batchSectionCodes);

        Set<String> batchGateCodes = new HashSet<>();
        for (int i = 0; i < gates.size(); i++) {
            GateMappingItem item = gates.get(i);
            String ref = item != null && item.gateCode() != null ? item.gateCode().trim() : "GATE#" + (i + 1);
            if (item == null || item.gateCode() == null || item.gateCode().isBlank()) {
                issues.add(error("GATE", ref, "MISSING_GATE_CODE", "Gate code is required."));
                continue;
            }
            String upperCode = item.gateCode().trim().toUpperCase(Locale.ROOT);
            if (!batchGateCodes.add(upperCode)) {
                issues.add(error("GATE", upperCode, "DUPLICATE_CODE_IN_PAYLOAD", "Duplicate gateCode '" + upperCode + "' in payload."));
            }
            if (existingGatesByCode.containsKey(upperCode)) {
                VenueGateEntity existing = existingGatesByCode.get(upperCode);
                if (isPublicProvenance(existing.getProvenanceStatus())) {
                    issues.add(error("GATE", upperCode, "CONFLICT_VERIFIED_RECORD",
                            "Gate '" + upperCode + "' already exists as VERIFIED/PUBLISHED and cannot be silently overwritten."));
                } else {
                    issues.add(error("GATE", upperCode, "DUPLICATE_EXISTING_CODE",
                            "Gate '" + upperCode + "' already exists (" + existing.getProvenanceStatus() + ")."));
                }
            }
            if (item.name() == null || item.name().isBlank()) {
                issues.add(error("GATE", upperCode, "MISSING_GATE_NAME", "Gate name is required for " + upperCode));
            }
            if (item.levelIndex() != null && !existingLevels.containsKey(item.levelIndex())) {
                issues.add(error("GATE", upperCode, "MISSING_PARENT_LEVEL",
                        "Gate '" + upperCode + "' references missing stadium level index: " + item.levelIndex()));
            }
            if (item.gateType() != null && !item.gateType().isBlank() && !ALLOWED_GATE_TYPES.contains(item.gateType().trim().toUpperCase(Locale.ROOT))) {
                issues.add(error("GATE", upperCode, "INVALID_GATE_TYPE", "Unsupported gateType '" + item.gateType() + "' on gate " + upperCode));
            }
            if (firstNonBlank(item.sourceAttribution(), defaultAttribution) == null) {
                issues.add(error("GATE", upperCode, "MISSING_PROVENANCE", "Source attribution is required for gate " + upperCode));
            }
            if (item.associatedSectionCodes() != null) {
                for (String secCode : item.associatedSectionCodes()) {
                    if (secCode != null && !secCode.isBlank()) {
                        String secUpper = secCode.trim().toUpperCase(Locale.ROOT);
                        if (!allKnownSectionCodes.contains(secUpper)) {
                            issues.add(error("GATE", upperCode, "MISSING_ASSOCIATED_SECTION",
                                    "Gate '" + upperCode + "' references unknown section '" + secUpper + "'."));
                        }
                    }
                }
            }
            validateLocalCoordinates("GATE", upperCode, item.localX(), item.localY(), item.localZ(), issues);
            validateGeoCoordinates("GATE", upperCode, item.longitude(), item.latitude(), issues);
            if (item.localX() == null && item.localY() == null && (item.longitude() == null || item.latitude() == null)) {
                issues.add(warning("GATE", upperCode, "MISSING_SPATIAL_COORDS",
                        "Gate '" + upperCode + "' has neither local nor geographic coordinates; 3D pin placement will require coordinates."));
            }
        }

        Set<String> batchSeatCodes = new HashSet<>();
        for (int i = 0; i < seats.size(); i++) {
            SeatMappingItem seat = seats.get(i);
            String ref = seat != null && seat.officialSeatCode() != null ? seat.officialSeatCode().trim() : "SEAT#" + (i + 1);
            if (seat == null || seat.officialSeatCode() == null || seat.officialSeatCode().isBlank()) {
                issues.add(error("SEAT", ref, "MISSING_SEAT_CODE", "officialSeatCode is required."));
                continue;
            }
            String seatCode = seat.officialSeatCode().trim();
            String upperSeatCode = seatCode.toUpperCase(Locale.ROOT);
            if (!batchSeatCodes.add(upperSeatCode)) {
                issues.add(error("SEAT", seatCode, "DUPLICATE_CODE_IN_PAYLOAD", "Duplicate officialSeatCode '" + seatCode + "' in payload."));
            }
            if (officialSeatInventoryService.existsByStadiumAndSeatCode(stadiumId, seatCode)) {
                issues.add(error("SEAT", seatCode, "CONFLICT_EXISTING_SEAT",
                        "Seat code '" + seatCode + "' already exists in stadium inventory."));
            }
            if (!"ESTIMATED".equals(assignedProvenance) && (
                    upperSeatCode.startsWith("PREVIEW-") || upperSeatCode.startsWith("ESTIMATED-") || upperSeatCode.startsWith("VISUAL-"))) {
                issues.add(error("SEAT", seatCode, "DISALLOWED_PREVIEW_SEAT_CODE",
                        "Official verified/pending seat cannot use preview/estimated identifier '" + seatCode + "'."));
            }
            if (seat.sectionCode() == null || seat.sectionCode().isBlank()) {
                issues.add(error("SEAT", seatCode, "MISSING_PARENT_SECTION", "sectionCode is required for seat " + seatCode));
            } else {
                String secUpper = seat.sectionCode().trim().toUpperCase(Locale.ROOT);
                if (!allKnownSectionCodes.contains(secUpper)) {
                    issues.add(error("SEAT", seatCode, "MISSING_PARENT_SECTION",
                            "Seat '" + seatCode + "' references unknown section '" + secUpper + "'."));
                }
            }
            if (seat.rowCode() == null || seat.rowCode().isBlank() || seat.seatNumber() == null || seat.seatNumber().isBlank()) {
                issues.add(error("SEAT", seatCode, "INVALID_SEAT_HIERARCHY",
                        "rowCode and seatNumber are required in hierarchy for seat " + seatCode));
            }
            if (firstNonBlank(seat.sourceAttribution(), defaultAttribution) == null) {
                issues.add(error("SEAT", seatCode, "MISSING_PROVENANCE", "Source attribution is required for seat " + seatCode));
            }
            validateLocalCoordinates("SEAT", seatCode, seat.localX(), seat.localY(), seat.localZ(), issues);
        }

        return new ValidationSummary(issues, assignedProvenance, sections.size(), gates.size(), seats.size());
    }

    private StadiumSpatialMappingBundleDto assembleBundle(
            StadiumEntity stadium,
            String scope,
            Map<UUID, Integer> levelIndexById,
            List<SeatingSectionEntity> sections,
            List<VenueGateEntity> gates,
            List<OfficialSeatInventoryDto> seats
    ) {
        Map<String, List<String>> gatesBySectionCode = new HashMap<>();
        List<SpatialGateMappingDto> gateDtos = new ArrayList<>(gates.size());
        for (VenueGateEntity g : gates) {
            SpatialGateMappingDto gateDto = toGateMappingDto(g, levelIndexById.get(g.getLevelId()));
            gateDtos.add(gateDto);
            for (String secCode : gateDto.associatedSectionCodes()) {
                gatesBySectionCode.computeIfAbsent(secCode, ignored -> new ArrayList<>()).add(gateDto.gateCode());
            }
        }

        Map<String, Long> seatCountsBySection = seats.stream()
                .filter(s -> s.sectionCode() != null)
                .collect(Collectors.groupingBy(
                        s -> s.sectionCode().trim().toUpperCase(Locale.ROOT),
                        Collectors.counting()
                ));

        List<SpatialSectionMappingDto> sectionDtos = sections.stream()
                .map(s -> {
                    String key = s.getSectionCode() != null ? s.getSectionCode().trim().toUpperCase(Locale.ROOT) : "";
                    List<String> linkedGates = gatesBySectionCode.getOrDefault(key, List.of());
                    long seatCount = seatCountsBySection.getOrDefault(key, 0L);
                    return toSectionMappingDto(s, levelIndexById.get(s.getLevelId()), linkedGates, seatCount);
                })
                .toList();

        List<SpatialSeatMappingDto> seatDtos = seats.stream()
                .map(this::toSeatMappingDto)
                .toList();

        Map<String, Integer> counts = new LinkedHashMap<>();
        countProvenance(sectionDtos.stream().map(SpatialSectionMappingDto::provenanceStatus).toList(), counts);
        countProvenance(gateDtos.stream().map(SpatialGateMappingDto::provenanceStatus).toList(), counts);
        countProvenance(seatDtos.stream().map(SpatialSeatMappingDto::provenanceStatus).toList(), counts);

        boolean hasVerified = sectionDtos.stream().anyMatch(s -> isPublicProvenance(s.provenanceStatus()))
                || gateDtos.stream().anyMatch(g -> isPublicProvenance(g.provenanceStatus()))
                || seatDtos.stream().anyMatch(s -> isPublicProvenance(s.provenanceStatus()));

        String notice = hasVerified
                ? "Verified/published stadium spatial mappings loaded from StadiumX governance registry."
                : "No verified spatial section, gate, or seat mappings are published yet for this stadium. Approximate visual 3D reference geometry remains ESTIMATED only.";

        return new StadiumSpatialMappingBundleDto(
                stadium.getId(),
                stadium.getCode(),
                stadium.getName(),
                scope,
                hasVerified,
                !hasVerified,
                notice,
                sectionDtos,
                gateDtos,
                seatDtos,
                counts,
                Instant.now()
        );
    }

    private SpatialSectionMappingDto toSectionMappingDto(
            SeatingSectionEntity entity,
            Integer levelIndex,
            List<String> associatedGateCodes,
            long mappedSeatCount
    ) {
        return new SpatialSectionMappingDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelId(),
                levelIndex,
                entity.getSectionCode(),
                entity.getName(),
                entity.getTier(),
                entity.getStandName(),
                entity.getBlockCode(),
                entity.getCapacity(),
                entity.getLocalCenterX(),
                entity.getLocalCenterY(),
                entity.getLocalCenterZ(),
                associatedGateCodes != null ? associatedGateCodes.stream().distinct().toList() : List.of(),
                mappedSeatCount,
                entity.getStatus(),
                entity.getProvenanceStatus(),
                entity.getSourceAttribution(),
                entity.getVerifiedBy(),
                entity.getVerifiedAt(),
                entity.getRejectionReason(),
                entity.getCreatedAt()
        );
    }

    private SpatialGateMappingDto toGateMappingDto(VenueGateEntity entity, Integer levelIndex) {
        Double lon = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getX() : null;
        Double lat = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getY() : null;
        Double localX = entity.getLocalLocation() != null ? entity.getLocalLocation().getX() : null;
        Double localY = entity.getLocalLocation() != null ? entity.getLocalLocation().getY() : null;
        return new SpatialGateMappingDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelId(),
                levelIndex,
                entity.getGateCode(),
                entity.getName(),
                entity.getGateType(),
                lon,
                lat,
                localX,
                localY,
                entity.getLocalElevationZ(),
                entity.getTurnstileCount(),
                entity.isAccessible(),
                entity.getEntryRestrictions(),
                splitNormalizedTokens(entity.getAssociatedSections()),
                entity.getStatus(),
                entity.getProvenanceStatus(),
                entity.getSourceAttribution(),
                entity.getVerifiedBy(),
                entity.getVerifiedAt(),
                entity.getRejectionReason(),
                entity.getCreatedAt()
        );
    }

    private SpatialSeatMappingDto toSeatMappingDto(OfficialSeatInventoryDto dto) {
        return new SpatialSeatMappingDto(
                dto.id(),
                dto.stadiumId(),
                dto.seatingSectionId(),
                dto.tier(),
                dto.standName(),
                dto.sectionCode(),
                dto.blockCode(),
                dto.rowCode(),
                dto.seatNumber(),
                dto.officialSeatCode(),
                dto.localX(),
                dto.localY(),
                dto.localZ(),
                dto.availabilityStatus(),
                dto.provenanceStatus(),
                dto.sourceAttribution(),
                dto.verifiedBy(),
                dto.rejectionReason(),
                dto.createdAt()
        );
    }

    private String resolveDecisionTarget(
            String currentProvenance,
            String action,
            String reason,
            String entityLabel
    ) {
        String actionUpper = action.trim().toUpperCase(Locale.ROOT);
        String target = switch (actionUpper) {
            case "VERIFY" -> "VERIFIED";
            case "PUBLISH" -> "PUBLISHED";
            case "REJECT" -> "REJECTED";
            case "WITHDRAW" -> "WITHDRAWN";
            default -> throw new BusinessValidationException("Unsupported spatial mapping action: " + action);
        };
        if ("ESTIMATED".equalsIgnoreCase(currentProvenance)
                && ("VERIFIED".equals(target) || "PUBLISHED".equals(target))) {
            throw new BusinessValidationException(
                    "Estimated " + entityLabel + " records cannot be promoted to VERIFIED or PUBLISHED without surveyed replacement.");
        }
        if ("REJECTED".equals(target) && (reason == null || reason.isBlank())) {
            throw new BusinessValidationException("Rejection reason is required when rejecting a " + entityLabel + " mapping.");
        }
        return target;
    }

    private StadiumEntity requireStadium(UUID stadiumId) {
        return stadiumRepository.findById(stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("Stadium", stadiumId));
    }

    private Map<UUID, Integer> loadLevelIndexById(UUID stadiumId) {
        return levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId).stream()
                .collect(Collectors.toMap(
                        StadiumLevelEntity::getId,
                        StadiumLevelEntity::getLevelIndex,
                        (a, b) -> a
                ));
    }

    private Map<Integer, UUID> loadLevelIdByIndex(UUID stadiumId) {
        return levelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId).stream()
                .collect(Collectors.toMap(
                        StadiumLevelEntity::getLevelIndex,
                        StadiumLevelEntity::getId,
                        (a, b) -> a
                ));
    }

    private UUID resolveLevelId(Integer levelIndex, Map<Integer, UUID> levelIdsByIndex) {
        if (levelIndex == null) {
            return null;
        }
        return levelIdsByIndex.get(levelIndex);
    }

    private Point toPointGeo(Double lon, Double lat) {
        if (lon == null || lat == null) {
            return null;
        }
        return geoFactory4326.createPoint(new Coordinate(lon, lat));
    }

    private Point toPointLocal(Double x, Double y) {
        if (x == null || y == null) {
            return null;
        }
        return localFactory0.createPoint(new Coordinate(x, y));
    }

    private static void validateLocalCoordinates(
            String entityType,
            String ref,
            Double x,
            Double y,
            Double z,
            List<SpatialMappingValidationIssueDto> issues
    ) {
        if (x != null && (!Double.isFinite(x) || Math.abs(x) > MAX_LOCAL_EXTENT_M)) {
            issues.add(error(entityType, ref, "INVALID_COORDINATES", "Local X coordinate out of range (-2500m..2500m) on " + ref));
        }
        if (y != null && (!Double.isFinite(y) || Math.abs(y) > MAX_LOCAL_EXTENT_M)) {
            issues.add(error(entityType, ref, "INVALID_COORDINATES", "Local Y coordinate out of range (-2500m..2500m) on " + ref));
        }
        if (z != null && (!Double.isFinite(z) || Math.abs(z) > MAX_ELEVATION_M)) {
            issues.add(error(entityType, ref, "INVALID_COORDINATES", "Local Z coordinate out of range (-500m..500m) on " + ref));
        }
    }

    private static void validateGeoCoordinates(
            String entityType,
            String ref,
            Double lon,
            Double lat,
            List<SpatialMappingValidationIssueDto> issues
    ) {
        if ((lon == null) != (lat == null)) {
            issues.add(error(entityType, ref, "INVALID_COORDINATES", "Geographic longitude and latitude must be provided together on " + ref));
            return;
        }
        if (lon != null && (!Double.isFinite(lon) || lon < -180.0 || lon > 180.0)) {
            issues.add(error(entityType, ref, "INVALID_COORDINATES", "Geographic longitude out of range [-180, 180] on " + ref));
        }
        if (lat != null && (!Double.isFinite(lat) || lat < -90.0 || lat > 90.0)) {
            issues.add(error(entityType, ref, "INVALID_COORDINATES", "Geographic latitude out of range [-90, 90] on " + ref));
        }
    }

    private static void countProvenance(List<String> statuses, Map<String, Integer> counts) {
        for (String status : statuses) {
            if (status == null || status.isBlank()) {
                continue;
            }
            String key = status.trim().toUpperCase(Locale.ROOT);
            counts.merge(key, 1, Integer::sum);
        }
    }

    private static boolean isPublicProvenance(String provenanceStatus) {
        return provenanceStatus != null && PUBLIC_PROVENANCE.contains(provenanceStatus.trim().toUpperCase(Locale.ROOT));
    }

    private static List<String> splitNormalizedTokens(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(s -> s.toUpperCase(Locale.ROOT))
                .distinct()
                .toList();
    }

    private static String joinNormalizedTokens(List<String> tokens) {
        if (tokens == null || tokens.isEmpty()) {
            return null;
        }
        String joined = tokens.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(s -> s.toUpperCase(Locale.ROOT))
                .distinct()
                .collect(Collectors.joining(","));
        return joined.isBlank() ? null : joined;
    }

    private static String firstNonBlank(String primary, String fallback) {
        String p = normalizeOptional(primary);
        return p != null ? p : normalizeOptional(fallback);
    }

    private static String normalizeOptional(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private static String normalizeActor(String actor) {
        return (actor == null || actor.isBlank()) ? "system-operator" : actor.trim();
    }

    private static SpatialMappingValidationIssueDto error(String type, String ref, String code, String message) {
        return new SpatialMappingValidationIssueDto(type, ref, code, "ERROR", message);
    }

    private static SpatialMappingValidationIssueDto warning(String type, String ref, String code, String message) {
        return new SpatialMappingValidationIssueDto(type, ref, code, "WARNING", message);
    }

    private static final class ValidationSummary {
        final List<SpatialMappingValidationIssueDto> issues;
        final String assignedProvenance;
        final int sectionsCount;
        final int gatesCount;
        final int seatsCount;
        final int errorCount;
        final int warningCount;

        ValidationSummary(
                List<SpatialMappingValidationIssueDto> issues,
                String assignedProvenance,
                int sectionsCount,
                int gatesCount,
                int seatsCount
        ) {
            this.issues = issues;
            this.assignedProvenance = assignedProvenance;
            this.sectionsCount = sectionsCount;
            this.gatesCount = gatesCount;
            this.seatsCount = seatsCount;
            this.errorCount = (int) issues.stream().filter(i -> "ERROR".equals(i.severity())).count();
            this.warningCount = (int) issues.stream().filter(i -> "WARNING".equals(i.severity())).count();
        }
    }
}
