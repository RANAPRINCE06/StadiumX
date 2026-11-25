package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumLevelEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StadiumLevelRepository extends JpaRepository<StadiumLevelEntity, UUID> {

    List<StadiumLevelEntity> findByStadiumIdOrderByLevelIndexAsc(UUID stadiumId);
}
