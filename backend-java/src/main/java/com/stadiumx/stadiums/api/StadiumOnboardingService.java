package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand;
import com.stadiumx.stadiums.api.dto.OnboardingDecisionCommand;
import com.stadiumx.stadiums.api.dto.OnboardingPackageDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationReportDto;
import java.util.List;
import java.util.UUID;

public interface StadiumOnboardingService {

    OnboardingValidationReportDto previewPackage(CreateOnboardingPackageCommand command, String actor);

    OnboardingPackageDto submitPackage(CreateOnboardingPackageCommand command, String actor);

    List<OnboardingPackageDto> listPackagesForStadium(UUID stadiumId);

    OnboardingPackageDto getPackage(UUID packageId);

    OnboardingPackageDto verifyPackage(UUID packageId, OnboardingDecisionCommand command, String actor);

    OnboardingPackageDto publishPackage(UUID packageId, OnboardingDecisionCommand command, String actor);

    OnboardingPackageDto rejectPackage(UUID packageId, OnboardingDecisionCommand command, String actor);

    OnboardingPackageDto withdrawPackage(UUID packageId, OnboardingDecisionCommand command, String actor);
}
