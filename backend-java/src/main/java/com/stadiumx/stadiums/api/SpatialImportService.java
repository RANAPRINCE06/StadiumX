package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.CreateSpatialImportCommand;
import com.stadiumx.stadiums.api.dto.SpatialImportBatchDto;
import com.stadiumx.stadiums.api.dto.SpatialImportPreviewDto;
import com.stadiumx.stadiums.api.dto.SpatialImportReportDto;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface SpatialImportService {

    SpatialImportPreviewDto previewImport(UUID stadiumId, CreateSpatialImportCommand cmd, String uploadedBy);

    SpatialImportBatchDto validateImport(UUID stadiumId, CreateSpatialImportCommand cmd, String uploadedBy);

    SpatialImportBatchDto commitImport(UUID stadiumId, CreateSpatialImportCommand cmd, String uploadedBy);

    Page<SpatialImportBatchDto> getBatchesByStadium(UUID stadiumId, Pageable pageable);

    SpatialImportBatchDto getBatchById(UUID batchId);

    SpatialImportReportDto getBatchReport(UUID batchId);

    SpatialImportBatchDto verifyBatch(UUID batchId, String verifiedBy);

    SpatialImportBatchDto publishBatch(UUID batchId, String publishedBy);
}
