package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.CrowdMeasurementEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CrowdMeasurementRepository extends JpaRepository<CrowdMeasurementEntity, UUID> {
    List<CrowdMeasurementEntity> findTop100ByStadiumIdOrderByMeasuredAtDesc(UUID stadiumId);
    List<CrowdMeasurementEntity> findTop50ByStadiumIdAndZoneCodeIgnoreCaseOrderByMeasuredAtDesc(UUID stadiumId, String zoneCode);
    Optional<CrowdMeasurementEntity> findFirstByStadiumIdAndZoneCodeIgnoreCaseOrderByMeasuredAtDesc(UUID stadiumId, String zoneCode);
}
