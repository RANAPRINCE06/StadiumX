package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.OperationalRecommendationEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OperationalRecommendationRepository extends JpaRepository<OperationalRecommendationEntity, UUID> {
    List<OperationalRecommendationEntity> findByStadiumIdOrderByGeneratedAtDesc(UUID stadiumId);
    Optional<OperationalRecommendationEntity> findByIdempotencyKey(String idempotencyKey);
    Optional<OperationalRecommendationEntity> findByIdAndStadiumId(UUID id, UUID stadiumId);
}
