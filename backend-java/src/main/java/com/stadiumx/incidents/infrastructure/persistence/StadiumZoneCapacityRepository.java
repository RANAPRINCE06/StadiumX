package com.stadiumx.incidents.infrastructure.persistence;

import com.stadiumx.incidents.infrastructure.persistence.entity.StadiumZoneCapacityEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StadiumZoneCapacityRepository extends JpaRepository<StadiumZoneCapacityEntity, UUID> {
    List<StadiumZoneCapacityEntity> findByStadiumIdOrderByZoneCodeAsc(UUID stadiumId);
    Optional<StadiumZoneCapacityEntity> findByStadiumIdAndZoneCodeIgnoreCase(UUID stadiumId, String zoneCode);
}
