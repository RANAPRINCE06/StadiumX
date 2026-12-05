package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialCoordinateReferenceEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface SpatialCoordinateReferenceRepository extends JpaRepository<SpatialCoordinateReferenceEntity, UUID> {

    List<SpatialCoordinateReferenceEntity> findByStadiumId(UUID stadiumId);

    Optional<SpatialCoordinateReferenceEntity> findByStadiumIdAndCoordinateVersion(UUID stadiumId, String coordinateVersion);

    Optional<SpatialCoordinateReferenceEntity> findTopByStadiumIdOrderByCreatedAtDesc(UUID stadiumId);

    @Query("""
            SELECT c FROM SpatialCoordinateReferenceEntity c
            WHERE c.stadiumId = :stadiumId
              AND UPPER(c.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
            ORDER BY c.createdAt DESC
            """)
    List<SpatialCoordinateReferenceEntity> findVerifiedByStadiumIdOrderByCreatedAtDesc(@Param("stadiumId") UUID stadiumId);
}
