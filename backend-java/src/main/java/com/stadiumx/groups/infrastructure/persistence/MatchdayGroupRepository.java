package com.stadiumx.groups.infrastructure.persistence;

import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupEntity;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchdayGroupRepository extends JpaRepository<MatchdayGroupEntity, UUID> {

    List<MatchdayGroupEntity> findByIdInOrderByCreatedAtDesc(Collection<UUID> ids);

    List<MatchdayGroupEntity> findByIdInAndStadiumIdOrderByCreatedAtDesc(Collection<UUID> ids, UUID stadiumId);
}
