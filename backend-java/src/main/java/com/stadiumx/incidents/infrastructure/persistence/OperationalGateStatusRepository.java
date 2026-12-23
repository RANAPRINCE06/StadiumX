package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalGateStatusEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OperationalGateStatusRepository extends JpaRepository<OperationalGateStatusEntity, UUID> {
    List<OperationalGateStatusEntity> findByStadiumIdOrderByGateCodeAsc(UUID stadiumId);
    Optional<OperationalGateStatusEntity> findByStadiumIdAndGateCodeIgnoreCase(UUID stadiumId, String gateCode);
}
