package com.stadiumx.fan.infrastructure.persistence;

import com.stadiumx.fan.infrastructure.persistence.entity.MatchdayNavigationActivityEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchdayNavigationActivityRepository extends JpaRepository<MatchdayNavigationActivityEntity, UUID> {

    List<MatchdayNavigationActivityEntity> findTop20ByUserIdOrderByVisitedAtDesc(UUID userId);

    List<MatchdayNavigationActivityEntity> findTop20ByUserIdAndStadiumIdOrderByVisitedAtDesc(UUID userId, UUID stadiumId);
}
