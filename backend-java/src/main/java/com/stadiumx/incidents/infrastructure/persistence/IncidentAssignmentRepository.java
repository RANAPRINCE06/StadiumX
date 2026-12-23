package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.IncidentAssignmentEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface IncidentAssignmentRepository extends JpaRepository<IncidentAssignmentEntity, UUID> {
    List<IncidentAssignmentEntity> findByIncidentIdOrderByCreatedAtDesc(UUID incidentId);
}
