package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.CrowdForecastEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CrowdForecastRepository extends JpaRepository<CrowdForecastEntity, UUID> {
    List<CrowdForecastEntity> findTop100ByStadiumIdOrderByGeneratedAtDesc(UUID stadiumId);
    List<CrowdForecastEntity> findTop50ByStadiumIdAndZoneCodeIgnoreCaseOrderByGeneratedAtDesc(UUID stadiumId, String zoneCode);
}
