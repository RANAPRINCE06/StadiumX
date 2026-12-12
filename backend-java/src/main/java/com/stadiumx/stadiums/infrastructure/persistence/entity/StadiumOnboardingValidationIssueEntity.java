package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "stadium_onboarding_validation_issues")
public class StadiumOnboardingValidationIssueEntity extends BaseEntity {

    @Column(name = "package_id", nullable = false)
    private UUID packageId;

    @Column(name = "issue_index", nullable = false)
    private int issueIndex;

    @Column(name = "entity_scope", nullable = false, length = 64)
    private String entityScope;

    @Column(name = "identifier", length = 128)
    private String identifier;

    @Column(name = "error_code", nullable = false, length = 64)
    private String errorCode;

    @Column(name = "field_name", length = 128)
    private String fieldName;

    @Column(name = "message", nullable = false, columnDefinition = "TEXT")
    private String message;

    @Column(name = "severity", nullable = false, length = 16)
    private String severity = "ERROR";

    public StadiumOnboardingValidationIssueEntity() {
    }

    public UUID getPackageId() {
        return packageId;
    }

    public void setPackageId(UUID packageId) {
        this.packageId = packageId;
    }

    public int getIssueIndex() {
        return issueIndex;
    }

    public void setIssueIndex(int issueIndex) {
        this.issueIndex = issueIndex;
    }

    public String getEntityScope() {
        return entityScope;
    }

    public void setEntityScope(String entityScope) {
        this.entityScope = entityScope;
    }

    public String getIdentifier() {
        return identifier;
    }

    public void setIdentifier(String identifier) {
        this.identifier = identifier;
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

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public String getSeverity() {
        return severity;
    }

    public void setSeverity(String severity) {
        this.severity = severity;
    }
}
