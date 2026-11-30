package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;
import org.locationtech.jts.geom.Point;

@Entity
@Table(name = "navigation_nodes")
public class NavigationNodeEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "level_id", nullable = false)
    private UUID levelId;

    @Column(name = "node_code", nullable = false, length = 64)
    private String nodeCode;

    @Column(name = "node_type", nullable = false, length = 32)
    private String nodeType;

    @Column(name = "local_position", nullable = false, columnDefinition = "geometry(Point, 0)")
    private Point localPosition;

    @Column(name = "elevation_meters", nullable = false, precision = 6, scale = 2)
    private BigDecimal elevationMeters = BigDecimal.ZERO;

    @Column(name = "accessibility_attributes", columnDefinition = "jsonb")
    private String accessibilityAttributes = "{}";

    @Column(name = "status", nullable = false, length = 32)
    private String status = "ACTIVE";

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "DRAFT";

    public NavigationNodeEntity() {
    }

    public NavigationNodeEntity(UUID stadiumId, UUID levelId, String nodeCode, String nodeType,
                                Point localPosition, BigDecimal elevationMeters, String accessibilityAttributes,
                                String status, String provenanceStatus) {
        this.stadiumId = stadiumId;
        this.levelId = levelId;
        this.nodeCode = nodeCode;
        this.nodeType = nodeType;
        this.localPosition = localPosition;
        this.elevationMeters = elevationMeters != null ? elevationMeters : BigDecimal.ZERO;
        this.accessibilityAttributes = accessibilityAttributes != null ? accessibilityAttributes : "{}";
        this.status = status != null ? status : "ACTIVE";
        this.provenanceStatus = provenanceStatus != null ? provenanceStatus : "DRAFT";
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public UUID getLevelId() {
        return levelId;
    }

    public void setLevelId(UUID levelId) {
        this.levelId = levelId;
    }

    public String getNodeCode() {
        return nodeCode;
    }

    public void setNodeCode(String nodeCode) {
        this.nodeCode = nodeCode;
    }

    public String getNodeType() {
        return nodeType;
    }

    public void setNodeType(String nodeType) {
        this.nodeType = nodeType;
    }

    public Point getLocalPosition() {
        return localPosition;
    }

    public void setLocalPosition(Point localPosition) {
        this.localPosition = localPosition;
    }

    public BigDecimal getElevationMeters() {
        return elevationMeters;
    }

    public void setElevationMeters(BigDecimal elevationMeters) {
        this.elevationMeters = elevationMeters;
    }

    public String getAccessibilityAttributes() {
        return accessibilityAttributes;
    }

    public void setAccessibilityAttributes(String accessibilityAttributes) {
        this.accessibilityAttributes = accessibilityAttributes;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus;
    }
}
