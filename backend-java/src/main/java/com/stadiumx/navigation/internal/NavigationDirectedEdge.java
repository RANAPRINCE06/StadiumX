package com.stadiumx.navigation.internal;

import java.util.Objects;
import java.util.UUID;
import org.jgrapht.graph.DefaultWeightedEdge;

/**
 * Immutable directed edge representation in the in-memory stadium navigation multigraph.
 * Preserves the authoritative database edge ID across both forward and reverse directions
 * of bidirectional edges.
 */
public class NavigationDirectedEdge extends DefaultWeightedEdge {

    private final UUID edgeId;
    private final UUID sourceNodeId;
    private final UUID targetNodeId;
    private final double baseDistanceMeters;
    private final String travelMode;
    private final boolean isBidirectional;
    private final boolean reverseTraversal;
    private final String traversalStatus;
    private final String provenanceStatus;
    private final String accessibilityAttributes;
    private final NavigationEdgeAttributes parsedAttributes;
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
        this(edgeId, sourceNodeId, targetNodeId, baseDistanceMeters, travelMode, isBidirectional,
                false, traversalStatus, provenanceStatus, accessibilityAttributes, edgeType);
    }

    public NavigationDirectedEdge(
            UUID edgeId,
            UUID sourceNodeId,
            UUID targetNodeId,
            double baseDistanceMeters,
            String travelMode,
            boolean isBidirectional,
            boolean reverseTraversal,
            String traversalStatus,
            String provenanceStatus,
            String accessibilityAttributes,
            String edgeType
    ) {
        this.edgeId = Objects.requireNonNull(edgeId, "edgeId must not be null");
        this.sourceNodeId = Objects.requireNonNull(sourceNodeId, "sourceNodeId must not be null");
        this.targetNodeId = Objects.requireNonNull(targetNodeId, "targetNodeId must not be null");
        this.baseDistanceMeters = baseDistanceMeters;
        this.travelMode = travelMode != null ? travelMode.toUpperCase() : "WALKING";
        this.isBidirectional = isBidirectional;
        this.reverseTraversal = reverseTraversal;
        this.traversalStatus = traversalStatus != null ? traversalStatus.toUpperCase() : "OPEN";
        this.provenanceStatus = provenanceStatus != null ? provenanceStatus.toUpperCase() : "DRAFT";
        this.accessibilityAttributes = accessibilityAttributes != null ? accessibilityAttributes : "{}";
        this.parsedAttributes = NavigationEdgeAttributes.parse(this.accessibilityAttributes);
        this.edgeType = edgeType != null ? edgeType.toUpperCase() : "WALKWAY";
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

    public boolean isReverseTraversal() {
        return reverseTraversal;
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

    public NavigationEdgeAttributes getParsedAttributes() {
        return parsedAttributes;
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
        return reverseTraversal == that.reverseTraversal &&
                Objects.equals(edgeId, that.edgeId) &&
                Objects.equals(sourceNodeId, that.sourceNodeId) &&
                Objects.equals(targetNodeId, that.targetNodeId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(edgeId, sourceNodeId, targetNodeId, reverseTraversal);
    }

    @Override
    public String toString() {
        return "NavigationDirectedEdge{" +
                "edgeId=" + edgeId +
                ", " + sourceNodeId + " -> " + targetNodeId +
                ", baseDistanceMeters=" + baseDistanceMeters +
                ", travelMode='" + travelMode + '\'' +
                ", edgeType='" + edgeType + '\'' +
                ", reverse=" + reverseTraversal +
                '}';
    }
}
