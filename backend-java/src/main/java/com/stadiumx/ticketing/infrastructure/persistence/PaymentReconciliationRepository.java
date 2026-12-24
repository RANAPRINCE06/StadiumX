package com.stadiumx.ticketing.infrastructure.persistence;

import com.stadiumx.ticketing.infrastructure.persistence.entity.PaymentReconciliationEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface PaymentReconciliationRepository extends JpaRepository<PaymentReconciliationEntity, UUID> {

    List<PaymentReconciliationEntity> findByStadiumId(UUID stadiumId);

    Optional<PaymentReconciliationEntity> findByIdAndOwnerUserId(UUID id, UUID ownerUserId);

    Optional<PaymentReconciliationEntity> findByOwnerUserIdAndCheckoutReference(UUID ownerUserId, String checkoutReference);

    Optional<PaymentReconciliationEntity> findByProviderPaymentIntentId(String providerPaymentIntentId);
}
