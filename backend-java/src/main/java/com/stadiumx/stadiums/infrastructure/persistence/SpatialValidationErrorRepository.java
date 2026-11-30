package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialValidationErrorEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SpatialValidationErrorRepository extends JpaRepository<SpatialValidationErrorEntity, UUID> {

    List<SpatialValidationErrorEntity> findByBatchIdOrderByItemIndexAsc(UUID batchId);
}
