package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialImportItemEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SpatialImportItemRepository extends JpaRepository<SpatialImportItemEntity, UUID> {

    List<SpatialImportItemEntity> findByBatchIdOrderByRecordIndexAsc(UUID batchId);

    List<SpatialImportItemEntity> findByBatchIdAndStatus(UUID batchId, String status);
}
