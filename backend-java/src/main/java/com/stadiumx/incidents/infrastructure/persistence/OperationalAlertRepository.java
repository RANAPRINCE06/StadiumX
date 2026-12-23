package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalAlertEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OperationalAlertRepository extends JpaRepository<OperationalAlertEntity, UUID> {
    List<OperationalAlertEntity> findByStadiumIdOrderByCreatedAtDesc(UUID stadiumId);
    Optional<OperationalAlertEntity> findByIdempotencyKey(String idempotencyKey);
    Optional<OperationalAlertEntity> findByIdAndStadiumId(UUID id, UUID stadiumId);
}
