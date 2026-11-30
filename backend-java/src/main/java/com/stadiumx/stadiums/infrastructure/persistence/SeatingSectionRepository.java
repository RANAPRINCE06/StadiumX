package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.SeatingSectionEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface SeatingSectionRepository extends JpaRepository<SeatingSectionEntity, UUID> {

    List<SeatingSectionEntity> findByStadiumIdOrderBySectionCodeAsc(UUID stadiumId);

    List<SeatingSectionEntity> findByStadiumIdAndLevelId(UUID stadiumId, UUID levelId);

    Optional<SeatingSectionEntity> findByStadiumIdAndSectionCode(UUID stadiumId, String sectionCode);

    boolean existsByStadiumIdAndSectionCode(UUID stadiumId, String sectionCode);

    @Query(value = """
            SELECT * FROM seating_sections s
            WHERE s.stadium_id = :stadiumId
              AND s.local_boundary IS NOT NULL
              AND ST_Contains(s.local_boundary, ST_SetSRID(ST_MakePoint(:x, :y), 0))
            LIMIT 1
            """, nativeQuery = true)
    Optional<SeatingSectionEntity> findSectionContainingLocalPoint(
            @Param("stadiumId") UUID stadiumId,
            @Param("x") double x,
            @Param("y") double y
    );

    @Query(value = """
            SELECT * FROM seating_sections s
            WHERE s.stadium_id = :stadiumId
              AND s.geographic_boundary IS NOT NULL
              AND ST_Contains(s.geographic_boundary, ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326))
            LIMIT 1
            """, nativeQuery = true)
    Optional<SeatingSectionEntity> findSectionContainingGeographicPoint(
            @Param("stadiumId") UUID stadiumId,
            @Param("longitude") double longitude,
            @Param("latitude") double latitude
    );
}
