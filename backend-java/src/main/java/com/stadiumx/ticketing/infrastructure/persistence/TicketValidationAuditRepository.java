package com.stadiumx.ticketing.infrastructure.persistence;

import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketValidationAuditEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TicketValidationAuditRepository extends JpaRepository<TicketValidationAuditEntity, UUID> {

    List<TicketValidationAuditEntity> findByCustomerTicketIdAndActorUserIdOrderByCreatedAtDesc(
            UUID customerTicketId,
            UUID actorUserId
    );

    List<TicketValidationAuditEntity> findByCustomerTicketIdOrderByCreatedAtDesc(UUID customerTicketId);

    List<TicketValidationAuditEntity> findTop50ByGateCodeIsNotNullOrderByCreatedAtDesc();
}
