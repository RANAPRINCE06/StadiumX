package com.stadiumx.stadiums.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.CreateCoordinateReferenceCommand;
import com.stadiumx.stadiums.api.dto.CreateNavigationEdgeCommand;
import com.stadiumx.stadiums.api.dto.CreateNavigationNodeCommand;
import com.stadiumx.stadiums.api.dto.CreateSeatingSectionCommand;
import com.stadiumx.stadiums.api.dto.CreateStadiumCommand;
import com.stadiumx.stadiums.api.dto.CreateStadiumFacilityCommand;
import com.stadiumx.stadiums.api.dto.CreateStadiumLevelCommand;
import com.stadiumx.stadiums.api.dto.CreateVenueGateCommand;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SeatingSectionDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import com.stadiumx.stadiums.api.event.StadiumSpatialDataUpdatedEvent;
import com.stadiumx.stadiums.infrastructure.persistence.NavigationEdgeRepository;
import com.stadiumx.stadiums.infrastructure.persistence.NavigationNodeRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.SpatialCoordinateReferenceRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.NavigationEdgeEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.NavigationNodeEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StadiumServiceImpl implements StadiumPublicService {

    private final StadiumRepository stadiumRepository;
    private final StadiumLevelRepository stadiumLevelRepository;
    private final SpatialCoordinateReferenceRepository coordinateReferenceRepository;
    private final VenueGateRepository venueGateRepository;
    private final SeatingSectionRepository seatingSectionRepository;
    private final StadiumFacilityRepository stadiumFacilityRepository;
    private final NavigationNodeRepository navigationNodeRepository;
    private final NavigationEdgeRepository navigationEdgeRepository;
    private final SpatialValidationService spatialValidationService;
    private final CoordinateTransformationService coordinateTransformationService;
    private final ApplicationEventPublisher eventPublisher;

    private final GeometryFactory geoFactory4326 = new GeometryFactory(new PrecisionModel(), 4326);
    private final GeometryFactory localFactory0 = new GeometryFactory(new PrecisionModel(), 0);

    public StadiumServiceImpl(StadiumRepository stadiumRepository,
                              StadiumLevelRepository stadiumLevelRepository,
                              SpatialCoordinateReferenceRepository coordinateReferenceRepository,
                              VenueGateRepository venueGateRepository,
                              SeatingSectionRepository seatingSectionRepository,
                              StadiumFacilityRepository stadiumFacilityRepository,
                              NavigationNodeRepository navigationNodeRepository,
                              NavigationEdgeRepository navigationEdgeRepository,
                              SpatialValidationService spatialValidationService,
                              CoordinateTransformationService coordinateTransformationService) {
        this(stadiumRepository, stadiumLevelRepository, coordinateReferenceRepository, venueGateRepository,
                seatingSectionRepository, stadiumFacilityRepository, navigationNodeRepository,
                navigationEdgeRepository, spatialValidationService, coordinateTransformationService, null);
    }

    @Autowired
    public StadiumServiceImpl(StadiumRepository stadiumRepository,
                              StadiumLevelRepository stadiumLevelRepository,
                              SpatialCoordinateReferenceRepository coordinateReferenceRepository,
                              VenueGateRepository venueGateRepository,
                              SeatingSectionRepository seatingSectionRepository,
                              StadiumFacilityRepository stadiumFacilityRepository,
                              NavigationNodeRepository navigationNodeRepository,
                              NavigationEdgeRepository navigationEdgeRepository,
                              SpatialValidationService spatialValidationService,
                              CoordinateTransformationService coordinateTransformationService,
                              ApplicationEventPublisher eventPublisher) {
        this.stadiumRepository = stadiumRepository;
        this.stadiumLevelRepository = stadiumLevelRepository;
        this.coordinateReferenceRepository = coordinateReferenceRepository;
        this.venueGateRepository = venueGateRepository;
        this.seatingSectionRepository = seatingSectionRepository;
        this.stadiumFacilityRepository = stadiumFacilityRepository;
        this.navigationNodeRepository = navigationNodeRepository;
        this.navigationEdgeRepository = navigationEdgeRepository;
        this.spatialValidationService = spatialValidationService;
        this.coordinateTransformationService = coordinateTransformationService;
        this.eventPublisher = eventPublisher;
    }

    @Override
    @Transactional(readOnly = true)
    public StadiumDto getStadiumById(UUID id) {
        return stadiumRepository.findById(id)
                .map(this::toDto)
                .orElseThrow(() -> new ResourceNotFoundException("Stadium", id));
    }

    @Override
    @Transactional(readOnly = true)
    public StadiumDto getStadiumByCode(String code) {
        return stadiumRepository.findByCode(code)
                .map(this::toDto)
                .orElseThrow(() -> new ResourceNotFoundException("Stadium code", code));
    }

    @Override
    @Transactional(readOnly = true)
    public List<StadiumDto> getAllStadiums() {
        return stadiumRepository.findAll().stream().map(this::toDto).toList();
    }

    @Override
    @Transactional
    public StadiumDto createStadium(CreateStadiumCommand cmd) {
        if (stadiumRepository.existsByCode(cmd.code())) {
            throw new BusinessValidationException("A stadium with code '" + cmd.code() + "' already exists");
        }

        spatialValidationService.validateGeographicCoordinates(cmd.longitude(), cmd.latitude());

        // PostGIS SRID 4326: X = longitude, Y = latitude
        Point location = geoFactory4326.createPoint(new Coordinate(cmd.longitude(), cmd.latitude()));

        // Approximate 500m bounding polygon for venue perimeter
        double d = 0.005;
        Coordinate[] boundaryCoords = new Coordinate[]{
                new Coordinate(cmd.longitude() - d, cmd.latitude() - d),
                new Coordinate(cmd.longitude() + d, cmd.latitude() - d),
                new Coordinate(cmd.longitude() + d, cmd.latitude() + d),
                new Coordinate(cmd.longitude() - d, cmd.latitude() + d),
                new Coordinate(cmd.longitude() - d, cmd.latitude() - d)
        };
        Polygon boundary = geoFactory4326.createPolygon(boundaryCoords);

        StadiumEntity entity = new StadiumEntity(
                cmd.code(),
                cmd.name(),
                cmd.city(),
                cmd.country() != null ? cmd.country() : "India",
                cmd.totalCapacity(),
                location,
                boundary,
                cmd.model3dManifestUrl(),
                cmd.model3dDracoVersion()
        );

        if (cmd.slug() != null) {
            entity.setSlug(cmd.slug());
        }
        if (cmd.description() != null) {
            entity.setDescription(cmd.description());
        }
        if (cmd.state() != null) {
            entity.setState(cmd.state());
        }
        if (cmd.address() != null) {
            entity.setAddress(cmd.address());
        }
        if (cmd.timezone() != null) {
            entity.setTimezone(cmd.timezone());
        }

        StadiumEntity saved = stadiumRepository.save(entity);
        return toDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<StadiumLevelDto> getLevelsByStadiumId(UUID stadiumId) {
        verifyStadiumExists(stadiumId);
        return stadiumLevelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId)
                .stream()
                .filter(level -> level.getStatus() == null || "ACTIVE".equalsIgnoreCase(level.getStatus()))
                .map(this::toLevelDto)
                .toList();
    }

    @Override
    @Transactional
    public StadiumLevelDto createStadiumLevel(CreateStadiumLevelCommand cmd) {
        verifyStadiumExists(cmd.stadiumId());
        StadiumLevelEntity entity = new StadiumLevelEntity(
                cmd.stadiumId(),
                cmd.levelIndex(),
                cmd.name(),
                cmd.elevationMeters(),
                cmd.levelType(),
                cmd.localOriginMetadata(),
                cmd.status()
        );
        StadiumLevelEntity saved = stadiumLevelRepository.save(entity);
        return toLevelDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public SpatialCoordinateReferenceDto getActiveCoordinateReference(UUID stadiumId) {
        verifyStadiumExists(stadiumId);
        return coordinateReferenceRepository.findVerifiedByStadiumIdOrderByCreatedAtDesc(stadiumId)
                .stream()
                .filter(c -> SpatialValidationService.isPublicVerifiedProvenance(c.getProvenanceStatus()))
                .findFirst()
                .map(this::toCoordRefDto)
                .orElseThrow(() -> new ResourceNotFoundException("SpatialCoordinateReference for stadium", stadiumId));
    }

    @Override
    @Transactional
    public SpatialCoordinateReferenceDto createCoordinateReference(CreateCoordinateReferenceCommand cmd) {
        verifyStadiumExists(cmd.stadiumId());
        spatialValidationService.validateGeographicCoordinates(
                cmd.localOriginLongitude().doubleValue(),
                cmd.localOriginLatitude().doubleValue()
        );
        spatialValidationService.validateProvenanceStatus(cmd.provenanceStatus());

        SpatialCoordinateReferenceEntity entity = new SpatialCoordinateReferenceEntity(
                cmd.stadiumId(),
                cmd.geographicSrid() != null ? cmd.geographicSrid() : 4326,
                cmd.projectedSrid() != null ? cmd.projectedSrid() : 32643,
                cmd.localOriginLongitude(),
                cmd.localOriginLatitude(),
                cmd.localOriginElevation(),
                cmd.trueNorthBearingDegrees(),
                cmd.unitOfMeasure(),
                cmd.transformationParameters(),
                cmd.coordinateVersion(),
                cmd.provenanceStatus()
        );

        SpatialCoordinateReferenceEntity saved = coordinateReferenceRepository.save(entity);
        return toCoordRefDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<VenueGateDto> getGatesByStadiumId(UUID stadiumId) {
        verifyStadiumExists(stadiumId);
        return venueGateRepository.findVerifiedByStadiumIdOrderByGateCodeAsc(stadiumId)
                .stream()
                .filter(g -> SpatialValidationService.isPublicVerifiedProvenance(g.getProvenanceStatus()))
                .map(this::toGateDto)
                .toList();
    }

    @Override
    @Transactional
    public VenueGateDto createVenueGate(CreateVenueGateCommand cmd) {
        verifyStadiumExists(cmd.stadiumId());
        if (venueGateRepository.existsByStadiumIdAndGateCode(cmd.stadiumId(), cmd.gateCode())) {
            throw new BusinessValidationException("Gate with code '" + cmd.gateCode() + "' already exists for this stadium");
        }

        Point geoPoint = null;
        Point localPoint = null;

        Double geoLon = cmd.geographicLongitude();
        Double geoLat = cmd.geographicLatitude();
        Double locX = cmd.localX();
        Double locY = cmd.localY();

        if (geoLon != null && geoLat != null) {
            spatialValidationService.validateGeographicCoordinates(geoLon, geoLat);
            geoPoint = geoFactory4326.createPoint(new Coordinate(geoLon, geoLat));
            if (locX == null || locY == null) {
                SpatialPointDto localPt = coordinateTransformationService.globalToLocal(cmd.stadiumId(), geoLon, geoLat);
                locX = localPt.x();
                locY = localPt.y();
            }
        }

        if (locX != null && locY != null) {
            localPoint = localFactory0.createPoint(new Coordinate(locX, locY));
            if (geoPoint == null) {
                SpatialPointDto geoPt = coordinateTransformationService.localToGlobal(cmd.stadiumId(), locX, locY);
                geoLon = geoPt.x();
                geoLat = geoPt.y();
                geoPoint = geoFactory4326.createPoint(new Coordinate(geoLon, geoLat));
            }
        }

        spatialValidationService.validateProvenanceStatus(cmd.provenanceStatus());

        VenueGateEntity entity = new VenueGateEntity(
                cmd.stadiumId(),
                cmd.levelId(),
                cmd.gateCode(),
                cmd.name(),
                cmd.gateType(),
                geoPoint,
                localPoint,
                cmd.turnstileCount(),
                cmd.isAccessible(),
                cmd.status(),
                cmd.provenanceStatus()
        );

        VenueGateEntity saved = venueGateRepository.save(entity);
        return toGateDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<SeatingSectionDto> getSectionsByStadiumId(UUID stadiumId) {
        verifyStadiumExists(stadiumId);
        return seatingSectionRepository.findVerifiedByStadiumIdOrderBySectionCodeAsc(stadiumId)
                .stream()
                .filter(s -> SpatialValidationService.isPublicVerifiedProvenance(s.getProvenanceStatus()))
                .map(this::toSectionDto)
                .toList();
    }

    @Override
    @Transactional
    public SeatingSectionDto createSeatingSection(CreateSeatingSectionCommand cmd) {
        verifyStadiumExists(cmd.stadiumId());
        if (seatingSectionRepository.existsByStadiumIdAndSectionCode(cmd.stadiumId(), cmd.sectionCode())) {
            throw new BusinessValidationException("Seating section with code '" + cmd.sectionCode() + "' already exists for this stadium");
        }
        spatialValidationService.validateProvenanceStatus(cmd.provenanceStatus());

        SeatingSectionEntity entity = new SeatingSectionEntity(
                cmd.stadiumId(),
                cmd.levelId(),
                cmd.sectionCode(),
                cmd.name(),
                cmd.tier(),
                cmd.capacity(),
                null,
                null,
                cmd.status(),
                cmd.provenanceStatus()
        );

        SeatingSectionEntity saved = seatingSectionRepository.save(entity);
        return toSectionDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<StadiumFacilityDto> getFacilitiesByStadiumId(UUID stadiumId, String facilityType) {
        verifyStadiumExists(stadiumId);
        List<StadiumFacilityEntity> facilities = facilityType != null && !facilityType.isBlank()
                ? stadiumFacilityRepository.findVerifiedByStadiumIdAndFacilityType(stadiumId, facilityType.toUpperCase())
                : stadiumFacilityRepository.findVerifiedByStadiumIdOrderByNameAsc(stadiumId);
        return facilities.stream()
                .filter(f -> SpatialValidationService.isPublicVerifiedProvenance(f.getProvenanceStatus()))
                .map(this::toFacilityDto)
                .toList();
    }

    @Override
    @Transactional
    public StadiumFacilityDto createStadiumFacility(CreateStadiumFacilityCommand cmd) {
        verifyStadiumExists(cmd.stadiumId());
        spatialValidationService.validateProvenanceStatus(cmd.provenanceStatus());

        Point geoPoint = null;
        Point localPoint = null;

        Double geoLon = cmd.geographicLongitude();
        Double geoLat = cmd.geographicLatitude();
        Double locX = cmd.localX();
        Double locY = cmd.localY();

        if (geoLon != null && geoLat != null) {
            spatialValidationService.validateGeographicCoordinates(geoLon, geoLat);
            geoPoint = geoFactory4326.createPoint(new Coordinate(geoLon, geoLat));
            if (locX == null || locY == null) {
                SpatialPointDto localPt = coordinateTransformationService.globalToLocal(cmd.stadiumId(), geoLon, geoLat);
                locX = localPt.x();
                locY = localPt.y();
            }
        }

        if (locX != null && locY != null) {
            localPoint = localFactory0.createPoint(new Coordinate(locX, locY));
            if (geoPoint == null) {
                SpatialPointDto geoPt = coordinateTransformationService.localToGlobal(cmd.stadiumId(), locX, locY);
                geoLon = geoPt.x();
                geoLat = geoPt.y();
                geoPoint = geoFactory4326.createPoint(new Coordinate(geoLon, geoLat));
            }
        }

        StadiumFacilityEntity entity = new StadiumFacilityEntity(
                cmd.stadiumId(),
                cmd.levelId(),
                cmd.facilityType(),
                cmd.name(),
                geoPoint,
                localPoint,
                cmd.accessibilityAttributes(),
                cmd.operatingStatus(),
                cmd.provenanceStatus()
        );

        StadiumFacilityEntity saved = stadiumFacilityRepository.save(entity);
        return toFacilityDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<NavigationNodeDto> getNavigationNodesByStadiumId(UUID stadiumId, UUID levelId) {
        return getNavigationNodesByStadiumId(stadiumId, levelId, false);
    }

    @Override
    @Transactional(readOnly = true)
    public List<NavigationNodeDto> getNavigationNodesByStadiumId(UUID stadiumId, UUID levelId, boolean includeUnverified) {
        verifyStadiumExists(stadiumId);
        List<NavigationNodeEntity> nodes = levelId != null
                ? navigationNodeRepository.findByStadiumIdAndLevelId(stadiumId, levelId)
                : navigationNodeRepository.findByStadiumId(stadiumId);

        return nodes.stream()
                .filter(n -> includeUnverified ||
                        SpatialValidationService.isPublicVerifiedProvenance(n.getProvenanceStatus()))
                .map(this::toNavNodeDto)
                .toList();
    }

    @Override
    @Transactional
    public NavigationNodeDto createNavigationNode(CreateNavigationNodeCommand cmd) {
        verifyStadiumExists(cmd.stadiumId());
        if (navigationNodeRepository.existsByStadiumIdAndNodeCode(cmd.stadiumId(), cmd.nodeCode())) {
            throw new BusinessValidationException("Navigation node with code '" + cmd.nodeCode() + "' already exists for this stadium");
        }
        spatialValidationService.validateProvenanceStatus(cmd.provenanceStatus());

        Point localPos = localFactory0.createPoint(new Coordinate(cmd.localX(), cmd.localY()));

        NavigationNodeEntity entity = new NavigationNodeEntity(
                cmd.stadiumId(),
                cmd.levelId(),
                cmd.nodeCode(),
                cmd.nodeType(),
                localPos,
                cmd.elevationMeters(),
                cmd.accessibilityAttributes(),
                cmd.status(),
                cmd.provenanceStatus()
        );

        NavigationNodeEntity saved = navigationNodeRepository.save(entity);
        publishSpatialUpdate(cmd.stadiumId(), "NAVIGATION_NODE_CREATED");
        return toNavNodeDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<NavigationEdgeDto> getNavigationEdgesByStadiumId(UUID stadiumId) {
        return getNavigationEdgesByStadiumId(stadiumId, false);
    }

    @Override
    @Transactional(readOnly = true)
    public List<NavigationEdgeDto> getNavigationEdgesByStadiumId(UUID stadiumId, boolean includeUnverified) {
        verifyStadiumExists(stadiumId);
        return navigationEdgeRepository.findByStadiumId(stadiumId)
                .stream()
                .filter(e -> includeUnverified ||
                        SpatialValidationService.isPublicVerifiedProvenance(e.getProvenanceStatus()))
                .map(this::toNavEdgeDto)
                .toList();
    }

    @Override
    @Transactional
    public NavigationEdgeDto createNavigationEdge(CreateNavigationEdgeCommand cmd) {
        verifyStadiumExists(cmd.stadiumId());
        if (cmd.sourceNodeId().equals(cmd.targetNodeId())) {
            throw new BusinessValidationException("Navigation edge source and target nodes cannot be identical (self-loop rejected)");
        }
        spatialValidationService.validateProvenanceStatus(cmd.provenanceStatus());
        if (!navigationNodeRepository.existsById(cmd.sourceNodeId())) {
            throw new ResourceNotFoundException("Source navigation node", cmd.sourceNodeId());
        }
        if (!navigationNodeRepository.existsById(cmd.targetNodeId())) {
            throw new ResourceNotFoundException("Target navigation node", cmd.targetNodeId());
        }

        NavigationEdgeEntity entity = new NavigationEdgeEntity(
                cmd.stadiumId(),
                cmd.sourceNodeId(),
                cmd.targetNodeId(),
                cmd.distanceMeters(),
                cmd.travelMode(),
                cmd.isBidirectional() != null ? cmd.isBidirectional() : true,
                cmd.accessibilityAttributes(),
                cmd.traversalStatus(),
                null
        );
        if (cmd.provenanceStatus() != null) {
            entity.setProvenanceStatus(cmd.provenanceStatus());
        }

        NavigationEdgeEntity saved = navigationEdgeRepository.save(entity);
        publishSpatialUpdate(cmd.stadiumId(), "NAVIGATION_EDGE_CREATED");
        return toNavEdgeDto(saved);
    }

    private void publishSpatialUpdate(UUID stadiumId, String reason) {
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new StadiumSpatialDataUpdatedEvent(stadiumId, reason));
        }
    }

    private void verifyStadiumExists(UUID stadiumId) {
        if (!stadiumRepository.existsById(stadiumId)) {
            throw new ResourceNotFoundException("Stadium", stadiumId);
        }
    }

    private StadiumDto toDto(StadiumEntity entity) {
        Double lat = entity.getLocation() != null ? entity.getLocation().getY() : null;
        Double lon = entity.getLocation() != null ? entity.getLocation().getX() : null;

        return new StadiumDto(
                entity.getId(),
                entity.getCode(),
                entity.getSlug(),
                entity.getName(),
                entity.getDescription(),
                entity.getCity(),
                entity.getState(),
                entity.getCountry(),
                entity.getAddress(),
                entity.getTimezone(),
                entity.getStatus(),
                entity.getTotalCapacity(),
                lat,
                lon,
                entity.getModel3dManifestUrl(),
                entity.getModel3dDracoVersion(),
                entity.getCreatedAt()
        );
    }

    private StadiumLevelDto toLevelDto(StadiumLevelEntity entity) {
        return new StadiumLevelDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelIndex(),
                entity.getName(),
                entity.getElevationMeters(),
                entity.getLevelType(),
                entity.getLocalOriginMetadata(),
                entity.getStatus()
        );
    }

    private SpatialCoordinateReferenceDto toCoordRefDto(SpatialCoordinateReferenceEntity entity) {
        return new SpatialCoordinateReferenceDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getGeographicSrid(),
                entity.getProjectedSrid(),
                entity.getLocalOriginLongitude(),
                entity.getLocalOriginLatitude(),
                entity.getLocalOriginElevation(),
                entity.getTrueNorthBearingDegrees(),
                entity.getUnitOfMeasure(),
                entity.getTransformationParameters(),
                entity.getCoordinateVersion(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt()
        );
    }

    private VenueGateDto toGateDto(VenueGateEntity entity) {
        Double geoLon = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getX() : null;
        Double geoLat = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getY() : null;
        Double locX = entity.getLocalLocation() != null ? entity.getLocalLocation().getX() : null;
        Double locY = entity.getLocalLocation() != null ? entity.getLocalLocation().getY() : null;

        List<String> associatedSections = parseCsvTokens(entity.getAssociatedSections());

        return new VenueGateDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelId(),
                entity.getGateCode(),
                entity.getName(),
                entity.getGateType(),
                geoLon,
                geoLat,
                locX,
                locY,
                entity.getTurnstileCount(),
                entity.isAccessible(),
                entity.getStatus(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt(),
                entity.getLocalElevationZ(),
                associatedSections,
                entity.getEntryRestrictions(),
                entity.getSourceAttribution()
        );
    }

    private SeatingSectionDto toSectionDto(SeatingSectionEntity entity) {
        return new SeatingSectionDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelId(),
                entity.getSectionCode(),
                entity.getName(),
                entity.getTier(),
                entity.getCapacity(),
                entity.getStatus(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt(),
                entity.getStandName(),
                entity.getBlockCode(),
                entity.getLocalCenterX(),
                entity.getLocalCenterY(),
                entity.getLocalCenterZ(),
                entity.getSourceAttribution()
        );
    }

    private static List<String> parseCsvTokens(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return java.util.Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(token -> !token.isEmpty())
                .distinct()
                .toList();
    }

    private StadiumFacilityDto toFacilityDto(StadiumFacilityEntity entity) {
        Double geoLon = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getX() : null;
        Double geoLat = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getY() : null;
        Double locX = entity.getLocalLocation() != null ? entity.getLocalLocation().getX() : null;
        Double locY = entity.getLocalLocation() != null ? entity.getLocalLocation().getY() : null;

        return new StadiumFacilityDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelId(),
                entity.getFacilityType(),
                entity.getName(),
                geoLon,
                geoLat,
                locX,
                locY,
                entity.getAccessibilityAttributes(),
                entity.getOperatingStatus(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt()
        );
    }

    private NavigationNodeDto toNavNodeDto(NavigationNodeEntity entity) {
        Double locX = entity.getLocalPosition() != null ? entity.getLocalPosition().getX() : null;
        Double locY = entity.getLocalPosition() != null ? entity.getLocalPosition().getY() : null;

        return new NavigationNodeDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelId(),
                entity.getNodeCode(),
                entity.getNodeType(),
                locX,
                locY,
                entity.getElevationMeters(),
                entity.getAccessibilityAttributes(),
                entity.getStatus(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt()
        );
    }

    private NavigationEdgeDto toNavEdgeDto(NavigationEdgeEntity entity) {
        return new NavigationEdgeDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getSourceNodeId(),
                entity.getTargetNodeId(),
                entity.getDistanceMeters(),
                entity.getTravelMode(),
                entity.isBidirectional(),
                entity.getAccessibilityAttributes(),
                entity.getTraversalStatus(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt()
        );
    }
}
