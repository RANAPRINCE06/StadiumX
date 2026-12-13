package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingReviewEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StadiumOnboardingReviewRepository
        extends JpaRepository<StadiumOnboardingReviewEntity, UUID> {

    List<StadiumOnboardingReviewEntity> findByPackageIdOrderByCreatedAtAsc(UUID packageId);
}
