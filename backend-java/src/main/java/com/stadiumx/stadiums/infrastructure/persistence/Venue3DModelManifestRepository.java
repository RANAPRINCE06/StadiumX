package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.Venue3DModelManifestEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface Venue3DModelManifestRepository extends JpaRepository<Venue3DModelManifestEntity, UUID> {

    List<Venue3DModelManifestEntity> findByStadiumIdOrderByCreatedAtDesc(UUID stadiumId);

    Optional<Venue3DModelManifestEntity> findByIdAndStadiumId(UUID id, UUID stadiumId);

    boolean existsByStadiumIdAndModelVersion(UUID stadiumId, String modelVersion);

    Optional<Venue3DModelManifestEntity> findByStadiumIdAndModelVersion(UUID stadiumId, String modelVersion);

    List<Venue3DModelManifestEntity> findByStadiumIdAndActiveTrue(UUID stadiumId);

    @Query("""
            SELECT m FROM Venue3DModelManifestEntity m
            WHERE m.stadiumId = :stadiumId
              AND m.active = TRUE
              AND m.withdrawn = FALSE
              AND UPPER(m.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
            ORDER BY m.publishedAt DESC, m.createdAt DESC
            """)
    List<Venue3DModelManifestEntity> findActivePublicByStadiumId(@Param("stadiumId") UUID stadiumId);

    @Query("""
            SELECT m FROM Venue3DModelManifestEntity m
            WHERE m.stadiumId = :stadiumId
              AND m.modelVersion = :modelVersion
              AND m.withdrawn = FALSE
              AND UPPER(m.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
            """)
    Optional<Venue3DModelManifestEntity> findPublicByStadiumIdAndVersion(
            @Param("stadiumId") UUID stadiumId,
            @Param("modelVersion") String modelVersion
    );
}
