package com.stadiumx.ticketing.infrastructure.persistence;

import com.stadiumx.ticketing.infrastructure.persistence.entity.OfficialSeatInventoryEntity;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface OfficialSeatInventoryRepository extends JpaRepository<OfficialSeatInventoryEntity, UUID> {

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE OfficialSeatInventoryEntity s
            SET s.availabilityStatus = 'BOOKED',
                s.availabilityUpdatedAt = :updatedAt
            WHERE s.id = :seatId
              AND UPPER(s.availabilityStatus) IN ('AVAILABLE', 'HELD')
              AND UPPER(s.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
            """)
    int claimSeatForIssuedBooking(
            @Param("seatId") UUID seatId,
            @Param("updatedAt") Instant updatedAt
    );

    @Query("""
            SELECT s FROM OfficialSeatInventoryEntity s
            WHERE s.stadiumId = :stadiumId
              AND UPPER(s.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
              AND (:eventId IS NULL OR s.eventId = :eventId)
            ORDER BY s.sectionCode ASC, s.rowCode ASC, s.seatNumber ASC
            """)
    List<OfficialSeatInventoryEntity> findPublishedByStadiumId(
            @Param("stadiumId") UUID stadiumId,
            @Param("eventId") String eventId
    );

    @Query("""
            SELECT s FROM OfficialSeatInventoryEntity s
            WHERE s.stadiumId = :stadiumId
              AND UPPER(s.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
              AND UPPER(s.sectionCode) = UPPER(:sectionCode)
            ORDER BY s.rowCode ASC, s.seatNumber ASC
            """)
    List<OfficialSeatInventoryEntity> findPublishedByStadiumIdAndSectionCode(
            @Param("stadiumId") UUID stadiumId,
            @Param("sectionCode") String sectionCode
    );

    List<OfficialSeatInventoryEntity> findByStadiumIdOrderBySectionCodeAscRowCodeAscSeatNumberAsc(UUID stadiumId);

    java.util.Optional<OfficialSeatInventoryEntity> findByStadiumIdAndOfficialSeatCodeIgnoreCase(
            UUID stadiumId,
            String officialSeatCode
    );

    @Query("""
            SELECT s FROM OfficialSeatInventoryEntity s
            WHERE s.stadiumId = :stadiumId
              AND (:eventId IS NULL OR s.eventId = :eventId)
            ORDER BY s.sectionCode ASC, s.rowCode ASC, s.seatNumber ASC
            """)
    List<OfficialSeatInventoryEntity> findAllByStadiumIdForOperator(
            @Param("stadiumId") UUID stadiumId,
            @Param("eventId") String eventId
    );

    boolean existsByStadiumIdAndOfficialSeatCodeIgnoreCase(UUID stadiumId, String officialSeatCode);

    @Query("""
            SELECT COUNT(s) FROM OfficialSeatInventoryEntity s
            WHERE s.stadiumId = :stadiumId
              AND UPPER(s.provenanceStatus) IN ('VERIFIED', 'PUBLISHED')
            """)
    long countPublishedByStadiumId(@Param("stadiumId") UUID stadiumId);

    @Query("""
            SELECT COUNT(s) FROM OfficialSeatInventoryEntity s
            WHERE s.stadiumId = :stadiumId
              AND UPPER(s.provenanceStatus) NOT IN ('VERIFIED', 'PUBLISHED')
            """)
    long countUnpublishedByStadiumId(@Param("stadiumId") UUID stadiumId);
}
