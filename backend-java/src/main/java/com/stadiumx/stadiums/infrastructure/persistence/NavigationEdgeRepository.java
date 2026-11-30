package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.NavigationEdgeEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface NavigationEdgeRepository extends JpaRepository<NavigationEdgeEntity, UUID> {

    List<NavigationEdgeEntity> findByStadiumId(UUID stadiumId);

    List<NavigationEdgeEntity> findByStadiumIdAndTraversalStatus(UUID stadiumId, String traversalStatus);

    List<NavigationEdgeEntity> findBySourceNodeIdOrTargetNodeId(UUID sourceNodeId, UUID targetNodeId);
}
