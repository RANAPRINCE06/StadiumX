package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingPackageEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StadiumOnboardingPackageRepository extends JpaRepository<StadiumOnboardingPackageEntity, UUID> {

    List<StadiumOnboardingPackageEntity> findByStadiumIdOrderByCreatedAtDesc(UUID stadiumId);
}
