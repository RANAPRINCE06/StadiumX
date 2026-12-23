package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalTaskEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OperationalTaskRepository extends JpaRepository<OperationalTaskEntity, UUID> {
    List<OperationalTaskEntity> findByStadiumIdOrderByCreatedAtDesc(UUID stadiumId);
    Optional<OperationalTaskEntity> findByIdAndStadiumId(UUID id, UUID stadiumId);
}
