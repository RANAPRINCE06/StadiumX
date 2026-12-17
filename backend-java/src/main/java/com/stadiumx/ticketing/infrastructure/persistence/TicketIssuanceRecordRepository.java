package com.stadiumx.ticketing.infrastructure.persistence;

import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketIssuanceRecordEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TicketIssuanceRecordRepository extends JpaRepository<TicketIssuanceRecordEntity, UUID> {

    List<TicketIssuanceRecordEntity> findByPaymentReconciliationIdOrderByIssuedAtAsc(UUID paymentReconciliationId);

    boolean existsByPaymentReconciliationIdAndOfficialSeatId(UUID paymentReconciliationId, UUID officialSeatId);
}
