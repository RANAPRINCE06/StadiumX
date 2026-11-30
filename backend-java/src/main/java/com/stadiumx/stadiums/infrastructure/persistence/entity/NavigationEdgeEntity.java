package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;
import org.locationtech.jts.geom.LineString;

@Entity
@Table(name = "navigation_edges")
public class NavigationEdgeEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "source_node_id", nullable = false)
    private UUID sourceNodeId;

    @Column(name = "target_node_id", nullable = false)
    private UUID targetNodeId;

    @Column(name = "distance_meters", nullable = false, precision = 8, scale = 2)
    private BigDecimal distanceMeters;

    @Column(name = "travel_mode", nullable = false, length = 32)
    private String travelMode = "WALKING";

    @Column(name = "is_bidirectional", nullable = false)
    private boolean isBidirectional = true;

    @Column(name = "accessibility_attributes", columnDefinition = "jsonb")
    private String accessibilityAttributes = "{}";

    @Column(name = "traversal_status", nullable = false, length = 32)
    private String traversalStatus = "OPEN";

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "DRAFT";

    @Column(name = "geometry_line", columnDefinition = "geometry(LineString, 0)")
    private LineString geometryLine;

    public NavigationEdgeEntity() {
    }

    public NavigationEdgeEntity(UUID stadiumId, UUID sourceNodeId, UUID targetNodeId,
                                BigDecimal distanceMeters, String travelMode, boolean isBidirectional,
                                String accessibilityAttributes, String traversalStatus, LineString geometryLine) {
        this.stadiumId = stadiumId;
        this.sourceNodeId = sourceNodeId;
        this.targetNodeId = targetNodeId;
        this.distanceMeters = distanceMeters;
        this.travelMode = travelMode != null ? travelMode : "WALKING";
        this.isBidirectional = isBidirectional;
        this.accessibilityAttributes = accessibilityAttributes != null ? accessibilityAttributes : "{}";
        this.traversalStatus = traversalStatus != null ? traversalStatus : "OPEN";
        this.geometryLine = geometryLine;
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public UUID getSourceNodeId() {
        return sourceNodeId;
    }

    public void setSourceNodeId(UUID sourceNodeId) {
        this.sourceNodeId = sourceNodeId;
    }

    public UUID getTargetNodeId() {
        return targetNodeId;
    }

    public void setTargetNodeId(UUID targetNodeId) {
        this.targetNodeId = targetNodeId;
    }

    public BigDecimal getDistanceMeters() {
        return distanceMeters;
    }

    public void setDistanceMeters(BigDecimal distanceMeters) {
        this.distanceMeters = distanceMeters;
    }

    public String getTravelMode() {
        return travelMode;
    }

    public void setTravelMode(String travelMode) {
        this.travelMode = travelMode;
    }

    public boolean isBidirectional() {
        return isBidirectional;
    }

    public void setBidirectional(boolean bidirectional) {
        isBidirectional = bidirectional;
    }

    public String getAccessibilityAttributes() {
        return accessibilityAttributes;
    }

    public void setAccessibilityAttributes(String accessibilityAttributes) {
        this.accessibilityAttributes = accessibilityAttributes;
    }

    public String getTraversalStatus() {
        return traversalStatus;
    }

    public void setTraversalStatus(String traversalStatus) {
        this.traversalStatus = traversalStatus;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus != null ? provenanceStatus : "DRAFT";
    }

    public LineString getGeometryLine() {
        return geometryLine;
    }

    public void setGeometryLine(LineString geometryLine) {
        this.geometryLine = geometryLine;
    }
}
