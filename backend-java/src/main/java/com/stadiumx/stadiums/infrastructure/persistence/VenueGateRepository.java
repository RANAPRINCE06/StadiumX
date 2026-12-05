package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.VenueGateEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface VenueGateRepository extends JpaRepository<VenueGateEntity, UUID> {

    List<VenueGateEntity> findByStadiumIdOrderByGateCodeAsc(UUID stadiumId);

    @Query("""
            SELECT g FROM VenueGateEntity g
            WHERE g.stadiumId = :stadiumId
              AND UPPER(g.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
            ORDER BY g.gateCode ASC
            """)
    List<VenueGateEntity> findVerifiedByStadiumIdOrderByGateCodeAsc(@Param("stadiumId") UUID stadiumId);

    List<VenueGateEntity> findByStadiumIdAndLevelId(UUID stadiumId, UUID levelId);

    Optional<VenueGateEntity> findByStadiumIdAndGateCode(UUID stadiumId, String gateCode);

    boolean existsByStadiumIdAndGateCode(UUID stadiumId, String gateCode);

    @Query(value = """
            SELECT * FROM venue_gates g
            WHERE g.stadium_id = :stadiumId
              AND UPPER(g.provenance_status) IN ('VERIFIED', 'PUBLISHED')
              AND g.geographic_location IS NOT NULL
              AND ST_DWithin(
                    g.geographic_location::geography,
                    ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography,
                    :radiusMeters
              )
            ORDER BY ST_Distance(
                    g.geographic_location::geography,
                    ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography
            ) ASC
            """, nativeQuery = true)
    List<VenueGateEntity> findGatesWithinRadius(
            @Param("stadiumId") UUID stadiumId,
            @Param("longitude") double longitude,
            @Param("latitude") double latitude,
            @Param("radiusMeters") double radiusMeters
    );
}
