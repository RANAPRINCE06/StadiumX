package com.stadiumx.stadiums.infrastructure.persistence;

import com.stadiumx.stadiums.infrastructure.persistence.entity.StadiumOnboardingValidationIssueEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StadiumOnboardingValidationIssueRepository
        extends JpaRepository<StadiumOnboardingValidationIssueEntity, UUID> {

    List<StadiumOnboardingValidationIssueEntity> findByPackageIdOrderByIssueIndexAsc(UUID packageId);
}
