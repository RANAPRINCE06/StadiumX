package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.SpatialImportBatchEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SpatialImportBatchRepository extends JpaRepository<SpatialImportBatchEntity, UUID> {

    Page<SpatialImportBatchEntity> findByStadiumIdOrderByCreatedAtDesc(UUID stadiumId, Pageable pageable);

    List<SpatialImportBatchEntity> findByStadiumIdAndStatus(UUID stadiumId, String status);
}
