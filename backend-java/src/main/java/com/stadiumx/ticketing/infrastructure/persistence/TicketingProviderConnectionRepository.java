package com.stadiumx.ticketing.infrastructure.persistence;

import com.stadiumx.ticketing.infrastructure.persistence.entity.TicketingProviderConnectionEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TicketingProviderConnectionRepository extends JpaRepository<TicketingProviderConnectionEntity, UUID> {

    Optional<TicketingProviderConnectionEntity> findByProviderCodeIgnoreCase(String providerCode);

    List<TicketingProviderConnectionEntity> findAllByOrderByProviderCodeAsc();
}
