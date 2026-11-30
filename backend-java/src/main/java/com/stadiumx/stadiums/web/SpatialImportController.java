package com.stadiumx.stadiums.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.stadiums.api.SpatialImportService;
import com.stadiumx.stadiums.api.dto.CreateSpatialImportCommand;
import com.stadiumx.stadiums.api.dto.SpatialImportBatchDto;
import com.stadiumx.stadiums.api.dto.SpatialImportPreviewDto;
import com.stadiumx.stadiums.api.dto.SpatialImportReportDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@Tag(name = "Admin Spatial Data Import Pipeline", description = "Administrative endpoints for GeoJSON/CSV bulk import, topological validation, review, and publication")
@PreAuthorize("hasRole('COMMAND_ADMIN')")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class SpatialImportController {

    private final SpatialImportService spatialImportService;

    public SpatialImportController(SpatialImportService spatialImportService) {
        this.spatialImportService = spatialImportService;
    }

    @PostMapping("/stadiums/{stadiumId}/spatial-imports/preview")
    @Operation(summary = "Dry-run preview of spatial dataset (GeoJSON or CSV) without persisting entities")
    public ResponseEntity<ApiResponse<SpatialImportPreviewDto>> previewImport(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateSpatialImportCommand command,
            Principal principal
    ) {
        String uploader = principal != null ? principal.getName() : "ADMIN_SYSTEM";
        SpatialImportPreviewDto preview = spatialImportService.previewImport(stadiumId, command, uploader);
        return ResponseEntity.ok(ApiResponse.success(preview));
    }

    @PostMapping("/stadiums/{stadiumId}/spatial-imports/validate")
    @Operation(summary = "Validate spatial dataset and record errors without committing to venue domain")
    public ResponseEntity<ApiResponse<SpatialImportBatchDto>> validateImport(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateSpatialImportCommand command,
            Principal principal
    ) {
        String uploader = principal != null ? principal.getName() : "ADMIN_SYSTEM";
        SpatialImportBatchDto batch = spatialImportService.validateImport(stadiumId, command, uploader);
        return ResponseEntity.ok(ApiResponse.success(batch));
    }

    @PostMapping("/stadiums/{stadiumId}/spatial-imports/commit")
    @Operation(summary = "Commit validated spatial dataset to venue domain with PENDING_VERIFICATION status")
    public ResponseEntity<ApiResponse<SpatialImportBatchDto>> commitImport(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody CreateSpatialImportCommand command,
            Principal principal
    ) {
        String uploader = principal != null ? principal.getName() : "ADMIN_SYSTEM";
        SpatialImportBatchDto committed = spatialImportService.commitImport(stadiumId, command, uploader);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(committed));
    }

    @GetMapping("/stadiums/{stadiumId}/spatial-imports")
    @Operation(summary = "List all spatial import batches for a stadium with pagination")
    public ResponseEntity<ApiResponse<Page<SpatialImportBatchDto>>> getBatches(
            @PathVariable UUID stadiumId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(page, Math.min(size, 100));
        Page<SpatialImportBatchDto> batches = spatialImportService.getBatchesByStadium(stadiumId, pageable);
        return ResponseEntity.ok(ApiResponse.success(batches));
    }

    @GetMapping("/spatial-imports/{batchId}")
    @Operation(summary = "Get spatial import batch metadata and status")
    public ResponseEntity<ApiResponse<SpatialImportBatchDto>> getBatchById(@PathVariable UUID batchId) {
        SpatialImportBatchDto batch = spatialImportService.getBatchById(batchId);
        return ResponseEntity.ok(ApiResponse.success(batch));
    }

    @GetMapping("/spatial-imports/{batchId}/report")
    @Operation(summary = "Get detailed validation error report and summary for an import batch")
    public ResponseEntity<ApiResponse<SpatialImportReportDto>> getBatchReport(@PathVariable UUID batchId) {
        SpatialImportReportDto report = spatialImportService.getBatchReport(batchId);
        return ResponseEntity.ok(ApiResponse.success(report));
    }

    @PostMapping("/spatial-imports/{batchId}/verify")
    @Operation(summary = "Mark an import batch and its entities as VERIFIED by an authorized surveyor")
    public ResponseEntity<ApiResponse<SpatialImportBatchDto>> verifyBatch(
            @PathVariable UUID batchId,
            Principal principal
    ) {
        String verifier = principal != null ? principal.getName() : "SURVEYOR_ADMIN";
        SpatialImportBatchDto verified = spatialImportService.verifyBatch(batchId, verifier);
        return ResponseEntity.ok(ApiResponse.success(verified));
    }

    @PostMapping("/spatial-imports/{batchId}/publish")
    @Operation(summary = "Publish a verified import batch, activating its geometry for public navigation")
    public ResponseEntity<ApiResponse<SpatialImportBatchDto>> publishBatch(
            @PathVariable UUID batchId,
            Principal principal
    ) {
        String publisher = principal != null ? principal.getName() : "COMMAND_ADMIN";
        SpatialImportBatchDto published = spatialImportService.publishBatch(batchId, publisher);
        return ResponseEntity.ok(ApiResponse.success(published));
    }
}
