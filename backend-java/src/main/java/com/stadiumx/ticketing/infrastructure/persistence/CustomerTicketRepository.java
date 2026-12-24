package com.stadiumx.ticketing.infrastructure.persistence;

import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface CustomerTicketRepository extends JpaRepository<CustomerTicketEntity, UUID> {

    List<CustomerTicketEntity> findByOwnerUserIdOrderByCreatedAtDesc(UUID ownerUserId);

    List<CustomerTicketEntity> findByStadiumId(UUID stadiumId);

    Optional<CustomerTicketEntity> findByIdAndOwnerUserId(UUID id, UUID ownerUserId);

    List<CustomerTicketEntity> findAllByIdInAndOwnerUserId(List<UUID> ids, UUID ownerUserId);

    List<CustomerTicketEntity> findAllByPaymentReconciliationId(UUID paymentReconciliationId);

    boolean existsByCredentialFingerprint(String credentialFingerprint);

    boolean existsByTicketCodeIgnoreCase(String ticketCode);

    Optional<CustomerTicketEntity> findByTicketCodeIgnoreCase(String ticketCode);

    Optional<CustomerTicketEntity> findByCredentialFingerprint(String credentialFingerprint);

    /**
     * Atomic conditional compare-and-set transition from VALID to USED.
     * Enforces database row-level serialization across concurrent gate scanners on both PostgreSQL and H2.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE CustomerTicketEntity t
            SET t.ticketStatus = 'USED',
                t.validatedAt = :validatedAt,
                t.validatedGateCode = :gateCode,
                t.validatedByUid = :staffUid
            WHERE t.id = :ticketId
              AND UPPER(t.ticketStatus) = 'VALID'
            """)
    int claimTicketForGateEntry(
            @Param("ticketId") UUID ticketId,
            @Param("validatedAt") Instant validatedAt,
            @Param("gateCode") String gateCode,
            @Param("staffUid") String staffUid
    );
}
