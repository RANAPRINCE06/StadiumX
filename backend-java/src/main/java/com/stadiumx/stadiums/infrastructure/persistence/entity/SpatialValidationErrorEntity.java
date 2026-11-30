package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "spatial_validation_errors")
public class SpatialValidationErrorEntity extends BaseEntity {

    @Column(name = "batch_id", nullable = false)
    private UUID batchId;

    @Column(name = "item_index", nullable = false)
    private int itemIndex;

    @Column(name = "error_code", nullable = false, length = 64)
    private String errorCode;

    @Column(name = "field_name", length = 64)
    private String fieldName;

    @Column(name = "error_message", nullable = false, columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "severity", nullable = false, length = 16)
    private String severity = "ERROR";

    public SpatialValidationErrorEntity() {
    }

    public SpatialValidationErrorEntity(UUID batchId, int itemIndex, String errorCode,
                                        String fieldName, String errorMessage, String severity) {
        this.batchId = batchId;
        this.itemIndex = itemIndex;
        this.errorCode = errorCode;
        this.fieldName = fieldName;
        this.errorMessage = errorMessage;
        this.severity = severity != null ? severity : "ERROR";
    }

    public UUID getBatchId() {
        return batchId;
    }

    public void setBatchId(UUID batchId) {
        this.batchId = batchId;
    }

    public int getItemIndex() {
        return itemIndex;
    }

    public void setItemIndex(int itemIndex) {
        this.itemIndex = itemIndex;
    }

    public String getErrorCode() {
        return errorCode;
    }

    public void setErrorCode(String errorCode) {
        this.errorCode = errorCode;
    }

    public String getFieldName() {
        return fieldName;
    }

    public void setFieldName(String fieldName) {
        this.fieldName = fieldName;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public void setErrorMessage(String errorMessage) {
        this.errorMessage = errorMessage;
    }

    public String getSeverity() {
        return severity;
    }

    public void setSeverity(String severity) {
        this.severity = severity;
    }
}
