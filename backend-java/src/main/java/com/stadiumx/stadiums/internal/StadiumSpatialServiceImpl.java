package com.stadiumx.stadiums.internal;

import com.stadiumx.stadiums.api.CoordinateTransformationService;
import com.stadiumx.stadiums.api.StadiumSpatialService;
import com.stadiumx.stadiums.api.dto.SeatingSectionDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import com.stadiumx.stadiums.infrastructure.persistence.SeatingSectionRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumFacilityRepository;
import com.stadiumx.stadiums.infrastructure.persistence.VenueGateRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StadiumSpatialServiceImpl implements StadiumSpatialService {

    private final VenueGateRepository venueGateRepository;
    private final StadiumFacilityRepository stadiumFacilityRepository;
    private final SeatingSectionRepository seatingSectionRepository;
    private final CoordinateTransformationService coordinateTransformationService;

    public StadiumSpatialServiceImpl(VenueGateRepository venueGateRepository,
                                     StadiumFacilityRepository stadiumFacilityRepository,
                                     SeatingSectionRepository seatingSectionRepository,
                                     CoordinateTransformationService coordinateTransformationService) {
        this.venueGateRepository = venueGateRepository;
        this.stadiumFacilityRepository = stadiumFacilityRepository;
        this.seatingSectionRepository = seatingSectionRepository;
        this.coordinateTransformationService = coordinateTransformationService;
    }

    @Override
    @Transactional(readOnly = true)
    public List<VenueGateDto> findGatesNear(UUID stadiumId, double longitude, double latitude, double radiusMeters) {
        return venueGateRepository.findGatesWithinRadius(stadiumId, longitude, latitude, radiusMeters)
                .stream()
                .filter(g -> SpatialValidationService.isPublicVerifiedProvenance(g.getProvenanceStatus()))
                .map(this::toGateDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<StadiumFacilityDto> findFacilitiesNearGeographic(UUID stadiumId, double longitude, double latitude,
                                                                 double radiusMeters, String facilityType) {
        return stadiumFacilityRepository.findFacilitiesNearGeographicLocation(stadiumId, longitude, latitude, radiusMeters, facilityType)
                .stream()
                .filter(f -> SpatialValidationService.isPublicVerifiedProvenance(f.getProvenanceStatus()))
                .map(this::toFacilityDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<StadiumFacilityDto> findFacilitiesNearLocal(UUID stadiumId, UUID levelId, double x, double y,
                                                           double radiusMeters, String facilityType) {
        return stadiumFacilityRepository.findFacilitiesNearLocalLocation(stadiumId, levelId, x, y, radiusMeters, facilityType)
                .stream()
                .filter(f -> SpatialValidationService.isPublicVerifiedProvenance(f.getProvenanceStatus()))
                .map(this::toFacilityDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<SeatingSectionDto> findSectionContainingLocalPoint(UUID stadiumId, double x, double y) {
        return seatingSectionRepository.findSectionContainingLocalPoint(stadiumId, x, y)
                .filter(s -> SpatialValidationService.isPublicVerifiedProvenance(s.getProvenanceStatus()))
                .map(this::toSectionDto);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<SeatingSectionDto> findSectionContainingGeographicPoint(UUID stadiumId, double longitude, double latitude) {
        return seatingSectionRepository.findSectionContainingGeographicPoint(stadiumId, longitude, latitude)
                .filter(s -> SpatialValidationService.isPublicVerifiedProvenance(s.getProvenanceStatus()))
                .map(this::toSectionDto);
    }

    @Override
    public SpatialPointDto convertGlobalToLocal(UUID stadiumId, double longitude, double latitude) {
        return coordinateTransformationService.globalToLocal(stadiumId, longitude, latitude);
    }

    @Override
    public SpatialPointDto convertLocalToGlobal(UUID stadiumId, double localX, double localY) {
        return coordinateTransformationService.localToGlobal(stadiumId, localX, localY);
    }

    private VenueGateDto toGateDto(VenueGateEntity entity) {
        Double geoLon = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getX() : null;
        Double geoLat = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getY() : null;
        Double localX = entity.getLocalLocation() != null ? entity.getLocalLocation().getX() : null;
        Double localY = entity.getLocalLocation() != null ? entity.getLocalLocation().getY() : null;

        return new VenueGateDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelId(),
                entity.getGateCode(),
                entity.getName(),
                entity.getGateType(),
                geoLon,
                geoLat,
                localX,
                localY,
                entity.getTurnstileCount(),
                entity.isAccessible(),
                entity.getStatus(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt()
        );
    }

    private StadiumFacilityDto toFacilityDto(StadiumFacilityEntity entity) {
        Double geoLon = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getX() : null;
        Double geoLat = entity.getGeographicLocation() != null ? entity.getGeographicLocation().getY() : null;
        Double localX = entity.getLocalLocation() != null ? entity.getLocalLocation().getX() : null;
        Double localY = entity.getLocalLocation() != null ? entity.getLocalLocation().getY() : null;

        return new StadiumFacilityDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelId(),
                entity.getFacilityType(),
                entity.getName(),
                geoLon,
                geoLat,
                localX,
                localY,
                entity.getAccessibilityAttributes(),
                entity.getOperatingStatus(),
                entity.getProvenanceStatus(),
                entity.getCreatedAt()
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
                entity.getCreatedAt()
        );
    }
}
