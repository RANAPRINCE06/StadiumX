package com.stadiumx.fan.infrastructure.persistence;

import com.stadiumx.fan.infrastructure.persistence.entity.MatchdayPlanChecklistItemEntity;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchdayPlanChecklistItemRepository extends JpaRepository<MatchdayPlanChecklistItemEntity, UUID> {

    List<MatchdayPlanChecklistItemEntity> findByPlanIdOrderBySortOrderAsc(UUID planId);

    List<MatchdayPlanChecklistItemEntity> findByPlanIdInOrderBySortOrderAsc(Collection<UUID> planIds);

    Optional<MatchdayPlanChecklistItemEntity> findByIdAndPlanId(UUID id, UUID planId);

    Optional<MatchdayPlanChecklistItemEntity> findByPlanIdAndItemKey(UUID planId, String itemKey);
}
