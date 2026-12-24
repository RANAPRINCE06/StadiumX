package com.stadiumx.fan.infrastructure.persistence;

import com.stadiumx.fan.infrastructure.persistence.entity.MatchdayPlanEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchdayPlanRepository extends JpaRepository<MatchdayPlanEntity, UUID> {

    List<MatchdayPlanEntity> findByUserIdOrderByUpdatedAtDesc(UUID userId);

    List<MatchdayPlanEntity> findByUserIdAndStadiumIdOrderByUpdatedAtDesc(UUID userId, UUID stadiumId);

    Optional<MatchdayPlanEntity> findByIdAndUserId(UUID id, UUID userId);

    Optional<MatchdayPlanEntity> findFirstByUserIdAndStadiumIdAndMatchId(UUID userId, UUID stadiumId, UUID matchId);
}
