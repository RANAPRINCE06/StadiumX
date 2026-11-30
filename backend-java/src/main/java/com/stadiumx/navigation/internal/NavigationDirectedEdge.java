package com.stadiumx.navigation.internal;

import java.util.Objects;
import java.util.UUID;
import org.jgrapht.graph.DefaultWeightedEdge;

public class NavigationDirectedEdge extends DefaultWeightedEdge {

    private final UUID edgeId;
    private final UUID sourceNodeId;
    private final UUID targetNodeId;
    private final double baseDistanceMeters;
    private final String travelMode;
    private final boolean isBidirectional;
    private final String traversalStatus;
    private final String provenanceStatus;
    private final String accessibilityAttributes;
    private final String edgeType;

    public NavigationDirectedEdge(
            UUID edgeId,
            UUID sourceNodeId,
            UUID targetNodeId,
            double baseDistanceMeters,
            String travelMode,
            boolean isBidirectional,
            String traversalStatus,
            String provenanceStatus,
            String accessibilityAttributes,
            String edgeType
    ) {
        this.edgeId = edgeId != null ? edgeId : UUID.randomUUID();
        this.sourceNodeId = sourceNodeId;
        this.targetNodeId = targetNodeId;
        this.baseDistanceMeters = baseDistanceMeters;
        this.travelMode = travelMode != null ? travelMode : "WALKING";
        this.isBidirectional = isBidirectional;
        this.traversalStatus = traversalStatus != null ? traversalStatus : "OPEN";
        this.provenanceStatus = provenanceStatus != null ? provenanceStatus : "DRAFT";
        this.accessibilityAttributes = accessibilityAttributes != null ? accessibilityAttributes : "{}";
        this.edgeType = edgeType != null ? edgeType : "WALKWAY";
    }

    public UUID getEdgeId() {
        return edgeId;
    }

    public UUID getSourceNodeId() {
        return sourceNodeId;
    }

    public UUID getTargetNodeId() {
        return targetNodeId;
    }

    public double getBaseDistanceMeters() {
        return baseDistanceMeters;
    }

    public String getTravelMode() {
        return travelMode;
    }

    public boolean isBidirectional() {
        return isBidirectional;
    }

    public String getTraversalStatus() {
        return traversalStatus;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public String getAccessibilityAttributes() {
        return accessibilityAttributes;
    }

    public String getEdgeType() {
        return edgeType;
    }

    @Override
    public Object getSource() {
        return sourceNodeId;
    }

    @Override
    public Object getTarget() {
        return targetNodeId;
    }

    @Override
    public double getWeight() {
        return super.getWeight();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        NavigationDirectedEdge that = (NavigationDirectedEdge) o;
        return Objects.equals(edgeId, that.edgeId) &&
                Objects.equals(sourceNodeId, that.sourceNodeId) &&
                Objects.equals(targetNodeId, that.targetNodeId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(edgeId, sourceNodeId, targetNodeId);
    }

    @Override
    public String toString() {
        return "NavigationDirectedEdge{" +
                "edgeId=" + edgeId +
                ", " + sourceNodeId + " -> " + targetNodeId +
                ", baseDistanceMeters=" + baseDistanceMeters +
                ", edgeType='" + edgeType + '\'' +
                ", weight=" + getWeight() +
                '}';
    }
}
