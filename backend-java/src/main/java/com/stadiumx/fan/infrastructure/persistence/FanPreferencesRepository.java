package com.stadiumx.fan.infrastructure.persistence;

import com.stadiumx.fan.infrastructure.persistence.entity.FanPreferencesEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FanPreferencesRepository extends JpaRepository<FanPreferencesEntity, UUID> {

    Optional<FanPreferencesEntity> findByUserId(UUID userId);
}
