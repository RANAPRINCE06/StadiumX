package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.ExternalImportPreviewDto;
import com.stadiumx.stadiums.api.dto.ExternalImportRequest;
import com.stadiumx.stadiums.api.dto.OnboardingPackageDto;

public interface ExternalSpatialImportService {

    ExternalImportPreviewDto previewExternalImport(ExternalImportRequest request, String actor);

    OnboardingPackageDto submitExternalImport(ExternalImportRequest request, String actor);
}
