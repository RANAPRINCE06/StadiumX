package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import org.locationtech.jts.geom.Geometry;

@Entity
@Table(name = "spatial_import_items")
public class SpatialImportItemEntity extends BaseEntity {

    @Column(name = "batch_id", nullable = false)
    private UUID batchId;

    @Column(name = "record_index", nullable = false)
    private int recordIndex;

    @Column(name = "identifier", length = 128)
    private String identifier;

    @Column(name = "raw_payload", nullable = false, columnDefinition = "jsonb")
    private String rawPayload;

    @Column(name = "parsed_geometry", columnDefinition = "geometry")
    private Geometry parsedGeometry;

    @Column(name = "status", nullable = false, length = 32)
    private String status = "PENDING";

    @Column(name = "validation_errors", columnDefinition = "jsonb")
    private String validationErrors = "[]";

    @Column(name = "target_entity_id")
    private UUID targetEntityId;

    public SpatialImportItemEntity() {
    }

    public SpatialImportItemEntity(UUID batchId, int recordIndex, String identifier,
                                   String rawPayload, Geometry parsedGeometry, String status) {
        this.batchId = batchId;
        this.recordIndex = recordIndex;
        this.identifier = identifier;
        this.rawPayload = rawPayload;
        this.parsedGeometry = parsedGeometry;
        this.status = status != null ? status : "PENDING";
    }

    public UUID getBatchId() {
        return batchId;
    }

    public void setBatchId(UUID batchId) {
        this.batchId = batchId;
    }

    public int getRecordIndex() {
        return recordIndex;
    }

    public void setRecordIndex(int recordIndex) {
        this.recordIndex = recordIndex;
    }

    public String getIdentifier() {
        return identifier;
    }

    public void setIdentifier(String identifier) {
        this.identifier = identifier;
    }

    public String getRawPayload() {
        return rawPayload;
    }

    public void setRawPayload(String rawPayload) {
        this.rawPayload = rawPayload;
    }

    public Geometry getParsedGeometry() {
        return parsedGeometry;
    }

    public void setParsedGeometry(Geometry parsedGeometry) {
        this.parsedGeometry = parsedGeometry;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getValidationErrors() {
        return validationErrors;
    }

    public void setValidationErrors(String validationErrors) {
        this.validationErrors = validationErrors;
    }

    public UUID getTargetEntityId() {
        return targetEntityId;
    }

    public void setTargetEntityId(UUID targetEntityId) {
        this.targetEntityId = targetEntityId;
    }
}
