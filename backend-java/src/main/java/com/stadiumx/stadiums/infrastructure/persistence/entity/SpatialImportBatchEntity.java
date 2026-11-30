package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "spatial_import_batches")
public class SpatialImportBatchEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "batch_name", nullable = false)
    private String batchName;

    @Column(name = "source_filename", nullable = false)
    private String sourceFilename;

    @Column(name = "file_format", nullable = false, length = 32)
    private String fileFormat;

    @Column(name = "target_entity_type", nullable = false, length = 64)
    private String targetEntityType;

    @Column(name = "dataset_version", nullable = false, length = 32)
    private String datasetVersion = "1.0.0";

    @Column(name = "coordinate_reference_system", nullable = false, length = 64)
    private String coordinateReferenceSystem = "EPSG:4326";

    @Column(name = "total_records", nullable = false)
    private int totalRecords = 0;

    @Column(name = "valid_records", nullable = false)
    private int validRecords = 0;

    @Column(name = "error_records", nullable = false)
    private int errorRecords = 0;

    @Column(name = "status", nullable = false, length = 32)
    private String status = "PENDING_VALIDATION";

    @Column(name = "is_dry_run", nullable = false)
    private boolean isDryRun = false;

    @Column(name = "validation_summary", columnDefinition = "jsonb")
    private String validationSummary = "{}";

    @Column(name = "uploaded_by", nullable = false, length = 128)
    private String uploadedBy;

    @Column(name = "verified_by", length = 128)
    private String verifiedBy;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "published_by", length = 128)
    private String publishedBy;

    @Column(name = "published_at")
    private Instant publishedAt;

    public SpatialImportBatchEntity() {
    }

    public SpatialImportBatchEntity(UUID stadiumId, String batchName, String sourceFilename,
                                    String fileFormat, String targetEntityType, String datasetVersion,
                                    String coordinateReferenceSystem, boolean isDryRun, String uploadedBy) {
        this.stadiumId = stadiumId;
        this.batchName = batchName;
        this.sourceFilename = sourceFilename;
        this.fileFormat = fileFormat;
        this.targetEntityType = targetEntityType;
        this.datasetVersion = datasetVersion != null ? datasetVersion : "1.0.0";
        this.coordinateReferenceSystem = coordinateReferenceSystem != null ? coordinateReferenceSystem : "EPSG:4326";
        this.isDryRun = isDryRun;
        this.uploadedBy = uploadedBy;
        this.status = "PENDING_VALIDATION";
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public String getBatchName() {
        return batchName;
    }

    public void setBatchName(String batchName) {
        this.batchName = batchName;
    }

    public String getSourceFilename() {
        return sourceFilename;
    }

    public void setSourceFilename(String sourceFilename) {
        this.sourceFilename = sourceFilename;
    }

    public String getFileFormat() {
        return fileFormat;
    }

    public void setFileFormat(String fileFormat) {
        this.fileFormat = fileFormat;
    }

    public String getTargetEntityType() {
        return targetEntityType;
    }

    public void setTargetEntityType(String targetEntityType) {
        this.targetEntityType = targetEntityType;
    }

    public String getDatasetVersion() {
        return datasetVersion;
    }

    public void setDatasetVersion(String datasetVersion) {
        this.datasetVersion = datasetVersion;
    }

    public String getCoordinateReferenceSystem() {
        return coordinateReferenceSystem;
    }

    public void setCoordinateReferenceSystem(String coordinateReferenceSystem) {
        this.coordinateReferenceSystem = coordinateReferenceSystem;
    }

    public int getTotalRecords() {
        return totalRecords;
    }

    public void setTotalRecords(int totalRecords) {
        this.totalRecords = totalRecords;
    }

    public int getValidRecords() {
        return validRecords;
    }

    public void setValidRecords(int validRecords) {
        this.validRecords = validRecords;
    }

    public int getErrorRecords() {
        return errorRecords;
    }

    public void setErrorRecords(int errorRecords) {
        this.errorRecords = errorRecords;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public boolean isDryRun() {
        return isDryRun;
    }

    public void setDryRun(boolean dryRun) {
        isDryRun = dryRun;
    }

    public String getValidationSummary() {
        return validationSummary;
    }

    public void setValidationSummary(String validationSummary) {
        this.validationSummary = validationSummary;
    }

    public String getUploadedBy() {
        return uploadedBy;
    }

    public void setUploadedBy(String uploadedBy) {
        this.uploadedBy = uploadedBy;
    }

    public String getVerifiedBy() {
        return verifiedBy;
    }

    public void setVerifiedBy(String verifiedBy) {
        this.verifiedBy = verifiedBy;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }

    public void setVerifiedAt(Instant verifiedAt) {
        this.verifiedAt = verifiedAt;
    }

    public String getPublishedBy() {
        return publishedBy;
    }

    public void setPublishedBy(String publishedBy) {
        this.publishedBy = publishedBy;
    }

    public Instant getPublishedAt() {
        return publishedAt;
    }

    public void setPublishedAt(Instant publishedAt) {
        this.publishedAt = publishedAt;
    }
}
