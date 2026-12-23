package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalEventHistoryEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OperationalEventHistoryRepository extends JpaRepository<OperationalEventHistoryEntity, UUID> {
    List<OperationalEventHistoryEntity> findTop100ByStadiumIdOrderByCreatedAtDesc(UUID stadiumId);
}
