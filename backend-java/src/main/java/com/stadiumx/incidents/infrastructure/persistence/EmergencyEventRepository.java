package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.EmergencyEventEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EmergencyEventRepository extends JpaRepository<EmergencyEventEntity, UUID> {
    List<EmergencyEventEntity> findByStadiumIdOrderByActivatedAtDesc(UUID stadiumId);
    List<EmergencyEventEntity> findByStadiumIdAndStatusInOrderByActivatedAtDesc(UUID stadiumId, List<String> statuses);
    Optional<EmergencyEventEntity> findByIdAndStadiumId(UUID id, UUID stadiumId);
    boolean existsByEmergencyCodeIgnoreCase(String emergencyCode);
}
