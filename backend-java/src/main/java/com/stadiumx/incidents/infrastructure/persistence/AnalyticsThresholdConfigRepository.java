package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.AnalyticsThresholdConfigEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface AnalyticsThresholdConfigRepository extends JpaRepository<AnalyticsThresholdConfigEntity, UUID> {
    List<AnalyticsThresholdConfigEntity> findByStadiumIdOrderByMetricKeyAsc(UUID stadiumId);
    Optional<AnalyticsThresholdConfigEntity> findByStadiumIdAndMetricKeyIgnoreCase(UUID stadiumId, String metricKey);
}
