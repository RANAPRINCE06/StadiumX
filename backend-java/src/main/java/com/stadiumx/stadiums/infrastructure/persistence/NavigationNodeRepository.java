package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.NavigationNodeEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface NavigationNodeRepository extends JpaRepository<NavigationNodeEntity, UUID> {

    List<NavigationNodeEntity> findByStadiumId(UUID stadiumId);

    List<NavigationNodeEntity> findByStadiumIdAndLevelId(UUID stadiumId, UUID levelId);

    List<NavigationNodeEntity> findByStadiumIdAndNodeType(UUID stadiumId, String nodeType);

    Optional<NavigationNodeEntity> findByStadiumIdAndNodeCode(UUID stadiumId, String nodeCode);

    boolean existsByStadiumIdAndNodeCode(UUID stadiumId, String nodeCode);

    @Query(value = """
            SELECT * FROM navigation_nodes n
            WHERE n.stadium_id = :stadiumId
              AND n.level_id = :levelId
            ORDER BY ST_Distance(n.local_position, ST_SetSRID(ST_MakePoint(:x, :y), 0)) ASC
            LIMIT 1
            """, nativeQuery = true)
    Optional<NavigationNodeEntity> findNearestNode(
            @Param("stadiumId") UUID stadiumId,
            @Param("levelId") UUID levelId,
            @Param("x") double x,
            @Param("y") double y
    );
}
