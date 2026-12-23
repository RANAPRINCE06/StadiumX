package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.IncidentEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface IncidentRepository extends JpaRepository<IncidentEntity, UUID> {
    List<IncidentEntity> findByStadiumIdOrderByCreatedAtDesc(UUID stadiumId);
    List<IncidentEntity> findByStadiumIdAndStatusInOrderByCreatedAtDesc(UUID stadiumId, List<String> statuses);
    Optional<IncidentEntity> findByIdAndStadiumId(UUID id, UUID stadiumId);
    boolean existsByIncidentCodeIgnoreCase(String incidentCode);
}
