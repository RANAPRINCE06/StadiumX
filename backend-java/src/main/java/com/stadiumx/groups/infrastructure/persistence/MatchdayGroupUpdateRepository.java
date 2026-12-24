package com.stadiumx.groups.infrastructure.persistence;

import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupUpdateEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchdayGroupUpdateRepository extends JpaRepository<MatchdayGroupUpdateEntity, UUID> {

    List<MatchdayGroupUpdateEntity> findTop50ByGroupIdOrderByCreatedAtDesc(UUID groupId);
}
