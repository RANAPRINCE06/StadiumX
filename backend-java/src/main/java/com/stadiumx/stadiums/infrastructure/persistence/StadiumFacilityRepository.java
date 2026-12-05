package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumFacilityEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface StadiumFacilityRepository extends JpaRepository<StadiumFacilityEntity, UUID> {

    List<StadiumFacilityEntity> findByStadiumIdOrderByNameAsc(UUID stadiumId);

    List<StadiumFacilityEntity> findByStadiumIdAndFacilityType(UUID stadiumId, String facilityType);

    @Query("""
            SELECT f FROM StadiumFacilityEntity f
            WHERE f.stadiumId = :stadiumId
              AND UPPER(f.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
            ORDER BY f.name ASC
            """)
    List<StadiumFacilityEntity> findVerifiedByStadiumIdOrderByNameAsc(@Param("stadiumId") UUID stadiumId);

    @Query("""
            SELECT f FROM StadiumFacilityEntity f
            WHERE f.stadiumId = :stadiumId
              AND f.facilityType = :facilityType
              AND UPPER(f.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
            ORDER BY f.name ASC
            """)
    List<StadiumFacilityEntity> findVerifiedByStadiumIdAndFacilityType(
            @Param("stadiumId") UUID stadiumId,
            @Param("facilityType") String facilityType
    );

    List<StadiumFacilityEntity> findByStadiumIdAndLevelId(UUID stadiumId, UUID levelId);

    @Query(value = """
            SELECT * FROM stadium_facilities f
            WHERE f.stadium_id = :stadiumId
              AND UPPER(f.provenance_status) IN ('VERIFIED', 'PUBLISHED')
              AND (:facilityType IS NULL OR f.facility_type = :facilityType)
              AND f.geographic_location IS NOT NULL
              AND ST_DWithin(
                    f.geographic_location::geography,
                    ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography,
                    :radiusMeters
              )
            ORDER BY ST_Distance(
                    f.geographic_location::geography,
                    ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography
            ) ASC
            """, nativeQuery = true)
    List<StadiumFacilityEntity> findFacilitiesNearGeographicLocation(
            @Param("stadiumId") UUID stadiumId,
            @Param("longitude") double longitude,
            @Param("latitude") double latitude,
            @Param("radiusMeters") double radiusMeters,
            @Param("facilityType") String facilityType
    );

    @Query(value = """
            SELECT * FROM stadium_facilities f
            WHERE f.stadium_id = :stadiumId
              AND UPPER(f.provenance_status) IN ('VERIFIED', 'PUBLISHED')
              AND (:levelId IS NULL OR f.level_id = :levelId)
              AND (:facilityType IS NULL OR f.facility_type = :facilityType)
              AND f.local_location IS NOT NULL
              AND ST_Distance(f.local_location, ST_SetSRID(ST_MakePoint(:x, :y), 0)) <= :radiusMeters
            ORDER BY ST_Distance(f.local_location, ST_SetSRID(ST_MakePoint(:x, :y), 0)) ASC
            """, nativeQuery = true)
    List<StadiumFacilityEntity> findFacilitiesNearLocalLocation(
            @Param("stadiumId") UUID stadiumId,
            @Param("levelId") UUID levelId,
            @Param("x") double x,
            @Param("y") double y,
            @Param("radiusMeters") double radiusMeters,
            @Param("facilityType") String facilityType
    );
}
