package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SpatialCoordinateReferenceRepository extends JpaRepository<SpatialCoordinateReferenceEntity, UUID> {

    List<SpatialCoordinateReferenceEntity> findByStadiumId(UUID stadiumId);

    Optional<SpatialCoordinateReferenceEntity> findByStadiumIdAndCoordinateVersion(UUID stadiumId, String coordinateVersion);

    Optional<SpatialCoordinateReferenceEntity> findTopByStadiumIdOrderByCreatedAtDesc(UUID stadiumId);
}
