package com.stadiumx.ticketing.infrastructure.persistence;

import com.stadiumx.ticketing.infrastructure.persistence.entity.CustomerTicketEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CustomerTicketRepository extends JpaRepository<CustomerTicketEntity, UUID> {

    List<CustomerTicketEntity> findByOwnerUserIdOrderByCreatedAtDesc(UUID ownerUserId);

    Optional<CustomerTicketEntity> findByIdAndOwnerUserId(UUID id, UUID ownerUserId);

    List<CustomerTicketEntity> findAllByIdInAndOwnerUserId(List<UUID> ids, UUID ownerUserId);

    boolean existsByCredentialFingerprint(String credentialFingerprint);

    boolean existsByTicketCodeIgnoreCase(String ticketCode);
}
