package com.stadiumx.stadiums.internal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.Venue3DModelManifestService;
import com.stadiumx.stadiums.api.dto.RegisterVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.UpdateVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.Venue3DModelBoundsDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelFormat;
import com.stadiumx.stadiums.api.dto.Venue3DModelManifestDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelOriginDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelValidationResultDto;
import com.stadiumx.stadiums.api.event.StadiumSpatialDataUpdatedEvent;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.Venue3DModelManifestRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.Venue3DModelManifestEntity;
import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class Venue3DModelManifestServiceImpl implements Venue3DModelManifestService {

    private static final Pattern SHA256_PATTERN = Pattern.compile("^[0-9a-fA-F]{64}$");
    private static final Pattern UNSAFE_URL_CHARS = Pattern.compile("[\\s<>'\"`]");
    private static final Set<String> PUBLIC_PROVENANCE = Set.of("VERIFIED", "PUBLISHED");
    private static final Set<String> ALLOWED_REGISTER_PROVENANCE = Set.of("DRAFT", "ESTIMATED", "PLACEHOLDER", "UNVERIFIED");
    private static final Set<String> ALLOWED_FRAMES = Set.of("SRID_0_LOCAL", "THREE_JS_Y_UP");
    private static final Set<String> ALLOWED_UNITS = Set.of("METERS");

    private final Venue3DModelManifestRepository manifestRepository;
    private final StadiumRepository stadiumRepository;
    private final StadiumLevelRepository stadiumLevelRepository;
    private final SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventPublisher;

    public Venue3DModelManifestServiceImpl(Venue3DModelManifestRepository manifestRepository,
                                           StadiumRepository stadiumRepository,
                                           StadiumLevelRepository stadiumLevelRepository,
                                           SpatialCoordinateReferenceRepository coordinateReferenceRepository,
                                           ObjectMapper objectMapper) {
        this(manifestRepository, stadiumRepository, stadiumLevelRepository, coordinateReferenceRepository, objectMapper, null);
    }

    @Autowired
    public Venue3DModelManifestServiceImpl(Venue3DModelManifestRepository manifestRepository,
                                           StadiumRepository stadiumRepository,
                                           StadiumLevelRepository stadiumLevelRepository,
                                           SpatialCoordinateReferenceRepository coordinateReferenceRepository,
                                           ObjectMapper objectMapper,
                                           ApplicationEventPublisher eventPublisher) {
        this.manifestRepository = manifestRepository;
        this.stadiumRepository = stadiumRepository;
        this.stadiumLevelRepository = stadiumLevelRepository;
        this.coordinateReferenceRepository = coordinateReferenceRepository;
        this.objectMapper = objectMapper;
        this.eventPublisher = eventPublisher;
    }

    @Override
    @Transactional(readOnly = true)
    public Venue3DModelManifestDto getPublishedModelForStadium(UUID stadiumId, UUID levelId) {
        assertStadiumExists(stadiumId);
        if (levelId != null) {
            return getPublishedModelForLevel(stadiumId, levelId);
        }

        Venue3DModelManifestEntity active = manifestRepository.findActivePublicByStadiumId(stadiumId)
                .stream()
                .filter(this::isPublicActiveDiscoverable)
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Published 3D model manifest for stadium", stadiumId));

        return toDto(active);
    }

    @Override
    @Transactional(readOnly = true)
    public Venue3DModelManifestDto getPublishedModelVersion(UUID stadiumId, String modelVersion) {
        assertStadiumExists(stadiumId);
        if (modelVersion == null || modelVersion.isBlank()) {
            throw new BusinessValidationException("Model version is required");
        }

        Venue3DModelManifestEntity match = manifestRepository
                .findPublicByStadiumIdAndVersion(stadiumId, modelVersion.trim())
                .filter(this::isPublicVersionDiscoverable)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Published 3D model manifest version '" + modelVersion.trim() + "' for stadium", stadiumId));

        return toDto(match);
    }

    @Override
    @Transactional(readOnly = true)
    public Venue3DModelManifestDto getPublishedModelForLevel(UUID stadiumId, UUID levelId) {
        assertStadiumExists(stadiumId);
        assertLevelBelongsToStadium(stadiumId, levelId);

        Venue3DModelManifestEntity activeForLevel = manifestRepository.findActivePublicByStadiumId(stadiumId)
                .stream()
                .filter(this::isPublicActiveDiscoverable)
                .filter(entity -> entity.getSupportedLevelIds() != null && entity.getSupportedLevelIds().contains(levelId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Published 3D model manifest for stadium '" + stadiumId + "' and level", levelId));

        return toDto(activeForLevel);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Venue3DModelManifestDto> getModelHistory(UUID stadiumId) {
        assertStadiumExists(stadiumId);
        return manifestRepository.findByStadiumIdOrderByCreatedAtDesc(stadiumId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Venue3DModelManifestDto getModelById(UUID stadiumId, UUID modelId) {
        assertStadiumExists(stadiumId);
        Venue3DModelManifestEntity entity = getManifestOrThrow(stadiumId, modelId);
        return toDto(entity);
    }

    @Override
    @Transactional
    public Venue3DModelManifestDto registerDraftModel(UUID stadiumId, RegisterVenue3DModelCommand command, String actor) {
        assertStadiumExists(stadiumId);

        String trimmedVersion = command.modelVersion().trim();
        if (manifestRepository.existsByStadiumIdAndModelVersion(stadiumId, trimmedVersion)) {
            throw new BusinessValidationException(
                    "3D model version '" + trimmedVersion + "' already exists for stadium " + stadiumId);
        }

        String initialProvenance = resolveInitialRegistrationProvenance(command.initialProvenanceStatus());
        String normalizedFrame = normalizeCoordinateFrame(command.coordinateFrame());
        String normalizedUnits = normalizeCoordinateUnits(command.coordinateUnits());
        Set<UUID> validatedLevelIds = validateSupportedLevelIds(stadiumId, command.supportedLevelIds());
        UUID crsId = validateCoordinateReferenceForStadium(stadiumId, command.coordinateReferenceId());

        Venue3DModelManifestEntity entity = new Venue3DModelManifestEntity();
        entity.setStadiumId(stadiumId);
        entity.setCoordinateReferenceId(crsId);
        entity.setModelName(command.modelName().trim());
        entity.setModelVersion(trimmedVersion);
        entity.setDescription(trimToNull(command.description()));
        entity.setAssetUrl(command.assetUrl().trim());
        entity.setAssetFormat(command.assetFormat().name());
        entity.setChecksumSha256(command.checksumSha256().trim().toLowerCase(Locale.ROOT));
        entity.setAssetSizeBytes(command.assetSizeBytes());
        entity.setDracoVersion(trimToNull(command.dracoVersion()));
        entity.setCoordinateFrame(normalizedFrame);
        entity.setCoordinateUnits(normalizedUnits);
        entity.setOriginMetadata(command.originMetadata());
        entity.setBoundsMetadata(validateAndReturnBounds(command.boundsMetadata()));
        entity.setSupportedLevelIds(validatedLevelIds);
        entity.setProvenanceStatus(initialProvenance);
        entity.setValidationStatus("PENDING");
        entity.setActive(false);
        entity.setWithdrawn(false);
        entity.setCreatedBy(normalizeActor(actor));
        entity.setUpdatedBy(normalizeActor(actor));

        List<String> errors = collectTechnicalErrors(entity);
        if (!errors.isEmpty()) {
            throw new BusinessValidationException("Invalid 3D model manifest metadata: " + String.join("; ", errors));
        }

        Venue3DModelManifestEntity saved = manifestRepository.save(entity);
        return toDto(saved);
    }

    @Override
    @Transactional
    public Venue3DModelManifestDto updateDraftModel(UUID stadiumId, UUID modelId, UpdateVenue3DModelCommand command, String actor) {
        assertStadiumExists(stadiumId);
        Venue3DModelManifestEntity entity = getManifestOrThrow(stadiumId, modelId);

        if (entity.isWithdrawn()) {
            throw new BusinessValidationException("Withdrawn 3D model manifest cannot be edited; register a new version.");
        }
        if (!"DRAFT".equalsIgnoreCase(entity.getProvenanceStatus())) {
            throw new BusinessValidationException(
                    "Only DRAFT 3D model manifests can be updated (current provenance: " + entity.getProvenanceStatus() + ").");
        }

        if (command.modelName() != null && !command.modelName().isBlank()) {
            entity.setModelName(command.modelName().trim());
        }
        if (command.description() != null) {
            entity.setDescription(trimToNull(command.description()));
        }
        if (command.assetUrl() != null && !command.assetUrl().isBlank()) {
            entity.setAssetUrl(command.assetUrl().trim());
        }
        if (command.assetFormat() != null) {
            entity.setAssetFormat(command.assetFormat().name());
        }
        if (command.checksumSha256() != null && !command.checksumSha256().isBlank()) {
            entity.setChecksumSha256(command.checksumSha256().trim().toLowerCase(Locale.ROOT));
        }
        if (command.assetSizeBytes() != null) {
            entity.setAssetSizeBytes(command.assetSizeBytes());
        }
        if (command.dracoVersion() != null) {
            entity.setDracoVersion(trimToNull(command.dracoVersion()));
        }
        if (command.coordinateReferenceId() != null) {
            entity.setCoordinateReferenceId(validateCoordinateReferenceForStadium(stadiumId, command.coordinateReferenceId()));
        }
        if (command.coordinateFrame() != null && !command.coordinateFrame().isBlank()) {
            entity.setCoordinateFrame(normalizeCoordinateFrame(command.coordinateFrame()));
        }
        if (command.coordinateUnits() != null && !command.coordinateUnits().isBlank()) {
            entity.setCoordinateUnits(normalizeCoordinateUnits(command.coordinateUnits()));
        }
        if (command.originMetadata() != null) {
            entity.setOriginMetadata(command.originMetadata());
        }
        if (command.boundsMetadata() != null) {
            entity.setBoundsMetadata(validateAndReturnBounds(command.boundsMetadata()));
        }
        if (command.supportedLevelIds() != null) {
            entity.setSupportedLevelIds(validateSupportedLevelIds(stadiumId, command.supportedLevelIds()));
        }

        List<String> errors = collectTechnicalErrors(entity);
        if (!errors.isEmpty()) {
            throw new BusinessValidationException("Invalid 3D model manifest metadata: " + String.join("; ", errors));
        }

        // Any metadata edit requires explicit re-validation before verification/publication
        entity.setValidationStatus("PENDING");
        entity.setValidationNotes(null);
        entity.setValidatedAt(null);
        entity.setUpdatedBy(normalizeActor(actor));

        Venue3DModelManifestEntity saved = manifestRepository.save(entity);
        return toDto(saved);
    }

    @Override
    @Transactional
    public Venue3DModelValidationResultDto validateModelMetadata(UUID stadiumId, UUID modelId, String actor) {
        assertStadiumExists(stadiumId);
        Venue3DModelManifestEntity entity = getManifestOrThrow(stadiumId, modelId);

        if (entity.isWithdrawn()) {
            throw new BusinessValidationException("Withdrawn 3D model manifest cannot be validated.");
        }
        if ("REJECTED".equalsIgnoreCase(entity.getProvenanceStatus())) {
            throw new BusinessValidationException("Rejected 3D model manifest cannot be validated.");
        }

        List<String> errors = collectTechnicalErrors(entity);
        Instant now = Instant.now();
        boolean isValid = errors.isEmpty();

        entity.setValidationStatus(isValid ? "VALIDATED" : "INVALID");
        entity.setValidationNotes(isValid
                ? "Technical metadata validated. Awaiting authorized verification/publication."
                : String.join("; ", errors));
        entity.setValidatedAt(now);
        entity.setUpdatedBy(normalizeActor(actor));

        // Technical validation NEVER promotes provenanceStatus to VERIFIED or PUBLISHED.
        Venue3DModelManifestEntity saved = manifestRepository.save(entity);

        return new Venue3DModelValidationResultDto(
                saved.getId(),
                isValid,
                saved.getValidationStatus(),
                saved.getProvenanceStatus(),
                errors,
                now,
                "Technical metadata checks are independent from real-world provenance verification."
        );
    }

    @Override
    @Transactional
    public Venue3DModelManifestDto verifyModel(UUID stadiumId, UUID modelId, String notes, String actor) {
        assertStadiumExists(stadiumId);
        Venue3DModelManifestEntity entity = getManifestOrThrow(stadiumId, modelId);

        if (entity.isWithdrawn()) {
            throw new BusinessValidationException("Withdrawn 3D model manifest cannot be verified.");
        }
        String status = entity.getProvenanceStatus().toUpperCase(Locale.ROOT);
        if ("REJECTED".equals(status) || "PUBLISHED".equals(status)) {
            throw new BusinessValidationException("3D model in status '" + status + "' cannot be transitioned to VERIFIED.");
        }
        if (!"VALIDATED".equalsIgnoreCase(entity.getValidationStatus())) {
            throw new BusinessValidationException(
                    "3D model must pass metadata validation before verification (current validationStatus: "
                            + entity.getValidationStatus() + ").");
        }

        List<String> errors = collectTechnicalErrors(entity);
        if (!errors.isEmpty()) {
            throw new BusinessValidationException("3D model failed technical checks: " + String.join("; ", errors));
        }

        String resolvedActor = normalizeActor(actor);
        entity.setProvenanceStatus("VERIFIED");
        entity.setVerifiedBy(resolvedActor);
        entity.setVerifiedAt(Instant.now());
        if (notes != null && !notes.isBlank()) {
            entity.setValidationNotes(notes.trim());
        }
        entity.setUpdatedBy(resolvedActor);

        Venue3DModelManifestEntity saved = manifestRepository.save(entity);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new StadiumSpatialDataUpdatedEvent(stadiumId, "MODEL_3D_VERIFIED"));
        }
        return toDto(saved);
    }

    @Override
    @Transactional
    public Venue3DModelManifestDto publishModel(UUID stadiumId, UUID modelId, String actor) {
        assertStadiumExists(stadiumId);
        Venue3DModelManifestEntity entity = getManifestOrThrow(stadiumId, modelId);

        if (entity.isWithdrawn()) {
            throw new BusinessValidationException("Withdrawn 3D model manifest cannot be published.");
        }
        if (!"VERIFIED".equalsIgnoreCase(entity.getProvenanceStatus())) {
            throw new BusinessValidationException(
                    "Only VERIFIED 3D models can be published (current provenanceStatus: " + entity.getProvenanceStatus() + ").");
        }
        if (!"VALIDATED".equalsIgnoreCase(entity.getValidationStatus())) {
            throw new BusinessValidationException("3D model must remain VALIDATED before publication.");
        }

        List<String> errors = collectTechnicalErrors(entity);
        if (!errors.isEmpty()) {
            throw new BusinessValidationException("3D model failed pre-publication checks: " + String.join("; ", errors));
        }

        // Preserve historical versions while keeping at most one active published manifest per stadium
        List<Venue3DModelManifestEntity> currentlyActive = manifestRepository.findByStadiumIdAndActiveTrue(stadiumId);
        String resolvedActor = normalizeActor(actor);
        for (Venue3DModelManifestEntity prior : currentlyActive) {
            if (!prior.getId().equals(entity.getId())) {
                prior.setActive(false);
                prior.setUpdatedBy(resolvedActor);
                manifestRepository.saveAndFlush(prior);
            }
        }

        entity.setProvenanceStatus("PUBLISHED");
        entity.setActive(true);
        entity.setPublishedBy(resolvedActor);
        entity.setPublishedAt(Instant.now());
        entity.setUpdatedBy(resolvedActor);

        Venue3DModelManifestEntity saved = manifestRepository.save(entity);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new StadiumSpatialDataUpdatedEvent(stadiumId, "MODEL_3D_PUBLISHED"));
        }
        return toDto(saved);
    }

    @Override
    @Transactional
    public Venue3DModelManifestDto rejectModel(UUID stadiumId, UUID modelId, String reason, String actor) {
        assertStadiumExists(stadiumId);
        Venue3DModelManifestEntity entity = getManifestOrThrow(stadiumId, modelId);

        if ("PUBLISHED".equalsIgnoreCase(entity.getProvenanceStatus())) {
            throw new BusinessValidationException("Published 3D models must be withdrawn rather than rejected.");
        }
        if (reason == null || reason.isBlank()) {
            throw new BusinessValidationException("Rejection reason is required.");
        }

        String resolvedActor = normalizeActor(actor);
        entity.setProvenanceStatus("REJECTED");
        entity.setActive(false);
        entity.setRejectedBy(resolvedActor);
        entity.setRejectedAt(Instant.now());
        entity.setRejectionReason(reason.trim());
        entity.setUpdatedBy(resolvedActor);

        Venue3DModelManifestEntity saved = manifestRepository.save(entity);
        return toDto(saved);
    }

    @Override
    @Transactional
    public Venue3DModelManifestDto withdrawModel(UUID stadiumId, UUID modelId, String reason, String actor) {
        assertStadiumExists(stadiumId);
        Venue3DModelManifestEntity entity = getManifestOrThrow(stadiumId, modelId);

        if (entity.isWithdrawn()) {
            throw new BusinessValidationException("3D model manifest is already withdrawn.");
        }
        if (!isPublicProvenance(entity.getProvenanceStatus())) {
            throw new BusinessValidationException(
                    "Only VERIFIED or PUBLISHED 3D models can be withdrawn (use reject for non-verified drafts).");
        }
        if (reason == null || reason.isBlank()) {
            throw new BusinessValidationException("Withdrawal reason is required.");
        }

        String resolvedActor = normalizeActor(actor);
        entity.setWithdrawn(true);
        entity.setActive(false);
        entity.setWithdrawnBy(resolvedActor);
        entity.setWithdrawnAt(Instant.now());
        entity.setWithdrawalReason(reason.trim());
        entity.setUpdatedBy(resolvedActor);

        Venue3DModelManifestEntity saved = manifestRepository.save(entity);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new StadiumSpatialDataUpdatedEvent(stadiumId, "MODEL_3D_WITHDRAWN"));
        }
        return toDto(saved);
    }

    private void assertStadiumExists(UUID stadiumId) {
        if (!stadiumRepository.existsById(stadiumId)) {
            throw new ResourceNotFoundException("Stadium", stadiumId);
        }
    }

    private void assertLevelBelongsToStadium(UUID stadiumId, UUID levelId) {
        StadiumLevelEntity level = stadiumLevelRepository.findById(levelId)
                .orElseThrow(() -> new ResourceNotFoundException("StadiumLevel", levelId));
        if (!stadiumId.equals(level.getStadiumId())) {
            throw new BusinessValidationException("Level " + levelId + " does not belong to stadium " + stadiumId);
        }
    }

    private Venue3DModelManifestEntity getManifestOrThrow(UUID stadiumId, UUID modelId) {
        return manifestRepository.findByIdAndStadiumId(modelId, stadiumId)
                .orElseThrow(() -> new ResourceNotFoundException("Venue3DModelManifest", modelId));
    }

    private boolean isPublicProvenance(String provenanceStatus) {
        return provenanceStatus != null && PUBLIC_PROVENANCE.contains(provenanceStatus.trim().toUpperCase(Locale.ROOT));
    }

    private boolean isPublicActiveDiscoverable(Venue3DModelManifestEntity entity) {
        return entity != null
                && entity.isActive()
                && !entity.isWithdrawn()
                && isPublicProvenance(entity.getProvenanceStatus());
    }

    private boolean isPublicVersionDiscoverable(Venue3DModelManifestEntity entity) {
        return entity != null
                && !entity.isWithdrawn()
                && isPublicProvenance(entity.getProvenanceStatus());
    }

    private String resolveInitialRegistrationProvenance(String raw) {
        if (raw == null || raw.isBlank()) {
            return "DRAFT";
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        if (PUBLIC_PROVENANCE.contains(normalized)) {
            throw new BusinessValidationException(
                    "3D model registration cannot self-assign VERIFIED or PUBLISHED status; use verification and publication workflows.");
        }
        if (!ALLOWED_REGISTER_PROVENANCE.contains(normalized)) {
            throw new BusinessValidationException(
                    "Unsupported initial provenance status for 3D model registration: " + normalized);
        }
        return normalized;
    }

    private String normalizeCoordinateFrame(String frame) {
        if (frame == null || frame.isBlank()) {
            throw new BusinessValidationException("Coordinate reference frame is required");
        }
        String normalized = frame.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_FRAMES.contains(normalized)) {
            throw new BusinessValidationException(
                    "Unsupported coordinate frame '" + normalized + "'. Must be SRID_0_LOCAL or THREE_JS_Y_UP.");
        }
        return normalized;
    }

    private String normalizeCoordinateUnits(String units) {
        if (units == null || units.isBlank()) {
            throw new BusinessValidationException("Coordinate units are required");
        }
        String normalized = units.trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_UNITS.contains(normalized)) {
            throw new BusinessValidationException(
                    "Unsupported coordinate units '" + normalized + "'. Must be METERS.");
        }
        return normalized;
    }

    private UUID validateCoordinateReferenceForStadium(UUID stadiumId, UUID crsId) {
        if (crsId == null) {
            return null;
        }
        SpatialCoordinateReferenceEntity crs = coordinateReferenceRepository.findById(crsId)
                .orElseThrow(() -> new ResourceNotFoundException("SpatialCoordinateReference", crsId));
        if (!stadiumId.equals(crs.getStadiumId())) {
            throw new BusinessValidationException("Coordinate reference " + crsId + " does not belong to stadium " + stadiumId);
        }
        return crsId;
    }

    private Set<UUID> validateSupportedLevelIds(UUID stadiumId, List<UUID> rawLevelIds) {
        if (rawLevelIds == null || rawLevelIds.isEmpty()) {
            return new LinkedHashSet<>();
        }
        Set<UUID> validated = new LinkedHashSet<>();
        for (UUID levelId : rawLevelIds) {
            if (levelId == null) {
                continue;
            }
            assertLevelBelongsToStadium(stadiumId, levelId);
            validated.add(levelId);
        }
        return validated;
    }

    private List<String> collectTechnicalErrors(Venue3DModelManifestEntity entity) {
        List<String> errors = new ArrayList<>();

        if (entity.getModelName() == null || entity.getModelName().isBlank()) {
            errors.add("modelName is required");
        }
        if (entity.getModelVersion() == null || entity.getModelVersion().isBlank()) {
            errors.add("modelVersion is required");
        }

        Venue3DModelFormat format = Venue3DModelFormat.fromValue(entity.getAssetFormat());
        if (format == null) {
            errors.add("assetFormat must be GLB or GLTF");
        }

        String url = entity.getAssetUrl() != null ? entity.getAssetUrl().trim() : "";
        if (!isSafeAssetUrlForFormat(url, format)) {
            errors.add("assetUrl must be a safe relative '/...' or HTTPS URL ending in ." +
                    (format != null ? format.name().toLowerCase(Locale.ROOT) : "glb/.gltf"));
        }

        String checksum = entity.getChecksumSha256() != null ? entity.getChecksumSha256().trim() : "";
        if (!SHA256_PATTERN.matcher(checksum).matches()) {
            errors.add("checksumSha256 must be a valid 64-character SHA-256 hex digest");
        }

        if (entity.getAssetSizeBytes() != null && entity.getAssetSizeBytes() <= 0) {
            errors.add("assetSizeBytes must be positive when specified");
        }

        String frame = entity.getCoordinateFrame() != null ? entity.getCoordinateFrame().trim().toUpperCase(Locale.ROOT) : "";
        if (!ALLOWED_FRAMES.contains(frame)) {
            errors.add("coordinateFrame must be SRID_0_LOCAL or THREE_JS_Y_UP");
        }

        String units = entity.getCoordinateUnits() != null ? entity.getCoordinateUnits().trim().toUpperCase(Locale.ROOT) : "";
        if (!ALLOWED_UNITS.contains(units)) {
            errors.add("coordinateUnits must be METERS");
        }

        if (entity.getBoundsMetadata() != null) {
            validateBounds(entity.getBoundsMetadata(), errors);
        }

        return errors;
    }

    private void validateBounds(Venue3DModelBoundsDto bounds, List<String> errors) {
        if (bounds.minX() != null && bounds.maxX() != null && bounds.minX() > bounds.maxX()) {
            errors.add("boundsMetadata minX cannot exceed maxX");
        }
        if (bounds.minY() != null && bounds.maxY() != null && bounds.minY() > bounds.maxY()) {
            errors.add("boundsMetadata minY cannot exceed maxY");
        }
        if (bounds.minZ() != null && bounds.maxZ() != null && bounds.minZ() > bounds.maxZ()) {
            errors.add("boundsMetadata minZ cannot exceed maxZ");
        }
        if (bounds.boundingSphereRadius() != null
                && (!Double.isFinite(bounds.boundingSphereRadius()) || bounds.boundingSphereRadius() <= 0)) {
            errors.add("boundsMetadata boundingSphereRadius must be a positive finite number");
        }
    }

    private boolean isSafeAssetUrlForFormat(String url, Venue3DModelFormat format) {
        if (url.isBlank() || url.contains("..") || UNSAFE_URL_CHARS.matcher(url).find()) {
            return false;
        }
        String lower = url.toLowerCase(Locale.ROOT);
        if (lower.startsWith("javascript:")
                || lower.startsWith("data:")
                || lower.startsWith("vbscript:")
                || lower.startsWith("blob:")
                || lower.startsWith("http://")
                || url.startsWith("//")) {
            return false;
        }

        String pathOnly;
        if (url.startsWith("/")) {
            pathOnly = url.split("[?#]", 2)[0].toLowerCase(Locale.ROOT);
        } else {
            try {
                URI uri = URI.create(url);
                if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getHost().isBlank()) {
                    return false;
                }
                pathOnly = uri.getPath() != null ? uri.getPath().toLowerCase(Locale.ROOT) : "";
            } catch (IllegalArgumentException ex) {
                return false;
            }
        }

        if (format == null) {
            return pathOnly.endsWith(".glb") || pathOnly.endsWith(".gltf");
        }
        return pathOnly.endsWith("." + format.name().toLowerCase(Locale.ROOT));
    }

    private Venue3DModelBoundsDto validateAndReturnBounds(Venue3DModelBoundsDto bounds) {
        if (bounds == null) {
            return null;
        }
        List<String> boundErrors = new ArrayList<>();
        validateBounds(bounds, boundErrors);
        if (!boundErrors.isEmpty()) {
            throw new BusinessValidationException(String.join("; ", boundErrors));
        }
        return bounds;
    }

    private Venue3DModelOriginDto normalizeOriginForDto(Venue3DModelOriginDto origin) {
        if (origin == null) {
            return null;
        }
        if (origin.x() == null && origin.y() == null && origin.z() == null
                && origin.referencePoint() == null && origin.trueNorthBearingDegrees() == null
                && origin.notes() == null) {
            return null;
        }
        return origin;
    }

    private Venue3DModelManifestDto toDto(Venue3DModelManifestEntity e) {
        return new Venue3DModelManifestDto(
                e.getId(),
                e.getStadiumId(),
                e.getCoordinateReferenceId(),
                e.getModelName(),
                e.getModelVersion(),
                e.getDescription(),
                e.getAssetUrl(),
                Venue3DModelFormat.fromValue(e.getAssetFormat()),
                e.getChecksumSha256(),
                e.getAssetSizeBytes(),
                e.getDracoVersion(),
                e.getProvenanceStatus(),
                e.getValidationStatus(),
                e.getValidationNotes(),
                e.getValidatedAt(),
                e.getCoordinateFrame(),
                e.getCoordinateUnits(),
                normalizeOriginForDto(e.getOriginMetadata()),
                e.getBoundsMetadata(),
                e.getSupportedLevelIds() != null ? List.copyOf(e.getSupportedLevelIds()) : List.of(),
                e.isActive(),
                e.isWithdrawn(),
                e.getCreatedBy(),
                e.getUpdatedBy(),
                e.getVerifiedBy(),
                e.getVerifiedAt(),
                e.getPublishedBy(),
                e.getPublishedAt(),
                e.getRejectedBy(),
                e.getRejectedAt(),
                e.getRejectionReason(),
                e.getWithdrawnBy(),
                e.getWithdrawnAt(),
                e.getWithdrawalReason(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }

    private String normalizeActor(String actor) {
        return (actor == null || actor.isBlank()) ? "SYSTEM" : actor.trim();
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
