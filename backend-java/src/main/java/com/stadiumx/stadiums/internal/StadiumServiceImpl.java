package com.stadiumx.stadiums.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.CreateStadiumCommand;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumLevelRepository;
import com.stadiumx.stadiums.infrastructure.persistence.StadiumRepository;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumEntity;
import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import java.util.List;
import java.util.UUID;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StadiumServiceImpl implements StadiumPublicService {

    private final StadiumRepository stadiumRepository;
    private final StadiumLevelRepository stadiumLevelRepository;
    private final GeometryFactory geometryFactory = new GeometryFactory(new PrecisionModel(), 4326);

    public StadiumServiceImpl(StadiumRepository stadiumRepository, StadiumLevelRepository stadiumLevelRepository) {
        this.stadiumRepository = stadiumRepository;
        this.stadiumLevelRepository = stadiumLevelRepository;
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

        // PostGIS SRID 4326: X = longitude, Y = latitude
        Point location = geometryFactory.createPoint(new Coordinate(cmd.longitude(), cmd.latitude()));

        // Approximate 500m bounding polygon for venue perimeter
        double d = 0.005;
        Coordinate[] boundaryCoords = new Coordinate[]{
                new Coordinate(cmd.longitude() - d, cmd.latitude() - d),
                new Coordinate(cmd.longitude() + d, cmd.latitude() - d),
                new Coordinate(cmd.longitude() + d, cmd.latitude() + d),
                new Coordinate(cmd.longitude() - d, cmd.latitude() + d),
                new Coordinate(cmd.longitude() - d, cmd.latitude() - d)
        };
        Polygon boundary = geometryFactory.createPolygon(boundaryCoords);

        StadiumEntity entity = new StadiumEntity(
                cmd.code(),
                cmd.name(),
                cmd.city(),
                cmd.country(),
                cmd.totalCapacity(),
                location,
                boundary,
                cmd.model3dManifestUrl(),
                cmd.model3dDracoVersion()
        );

        StadiumEntity saved = stadiumRepository.save(entity);
        return toDto(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public List<StadiumLevelDto> getLevelsByStadiumId(UUID stadiumId) {
        if (!stadiumRepository.existsById(stadiumId)) {
            throw new ResourceNotFoundException("Stadium", stadiumId);
        }
        return stadiumLevelRepository.findByStadiumIdOrderByLevelIndexAsc(stadiumId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    private StadiumDto toDto(StadiumEntity entity) {
        Double lat = entity.getLocation() != null ? entity.getLocation().getY() : null;
        Double lon = entity.getLocation() != null ? entity.getLocation().getX() : null;

        return new StadiumDto(
                entity.getId(),
                entity.getCode(),
                entity.getName(),
                entity.getCity(),
                entity.getCountry(),
                entity.getTotalCapacity(),
                lat,
                lon,
                entity.getModel3dManifestUrl(),
                entity.getModel3dDracoVersion(),
                entity.getCreatedAt()
        );
    }

    private StadiumLevelDto toDto(StadiumLevelEntity entity) {
        return new StadiumLevelDto(
                entity.getId(),
                entity.getStadiumId(),
                entity.getLevelIndex(),
                entity.getName(),
                entity.getElevationMeters()
        );
    }
}
