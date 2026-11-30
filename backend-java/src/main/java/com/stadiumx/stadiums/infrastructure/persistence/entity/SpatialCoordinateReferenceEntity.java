package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "spatial_coordinate_references")
public class SpatialCoordinateReferenceEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "geographic_srid", nullable = false)
    private int geographicSrid = 4326;

    @Column(name = "projected_srid")
    private Integer projectedSrid;

    @Column(name = "local_origin_longitude", nullable = false, precision = 11, scale = 8)
    private BigDecimal localOriginLongitude;

    @Column(name = "local_origin_latitude", nullable = false, precision = 11, scale = 8)
    private BigDecimal localOriginLatitude;

    @Column(name = "local_origin_elevation", nullable = false, precision = 6, scale = 2)
    private BigDecimal localOriginElevation = BigDecimal.ZERO;

    @Column(name = "true_north_bearing_degrees", nullable = false, precision = 6, scale = 2)
    private BigDecimal trueNorthBearingDegrees = BigDecimal.ZERO;

    @Column(name = "unit_of_measure", nullable = false, length = 16)
    private String unitOfMeasure = "METERS";

    @Column(name = "transformation_parameters", columnDefinition = "jsonb")
    private String transformationParameters = "{}";

    @Column(name = "coordinate_version", nullable = false, length = 32)
    private String coordinateVersion = "1.0.0";

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "VERIFIED";

    public SpatialCoordinateReferenceEntity() {
    }

    public SpatialCoordinateReferenceEntity(UUID stadiumId, int geographicSrid, Integer projectedSrid,
                                            BigDecimal localOriginLongitude, BigDecimal localOriginLatitude,
                                            BigDecimal localOriginElevation, BigDecimal trueNorthBearingDegrees,
                                            String unitOfMeasure, String transformationParameters,
                                            String coordinateVersion, String provenanceStatus) {
        this.stadiumId = stadiumId;
        this.geographicSrid = geographicSrid;
        this.projectedSrid = projectedSrid;
        this.localOriginLongitude = localOriginLongitude;
        this.localOriginLatitude = localOriginLatitude;
        this.localOriginElevation = localOriginElevation != null ? localOriginElevation : BigDecimal.ZERO;
        this.trueNorthBearingDegrees = trueNorthBearingDegrees != null ? trueNorthBearingDegrees : BigDecimal.ZERO;
        this.unitOfMeasure = unitOfMeasure != null ? unitOfMeasure : "METERS";
        this.transformationParameters = transformationParameters != null ? transformationParameters : "{}";
        this.coordinateVersion = coordinateVersion != null ? coordinateVersion : "1.0.0";
        this.provenanceStatus = provenanceStatus != null ? provenanceStatus : "VERIFIED";
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public int getGeographicSrid() {
        return geographicSrid;
    }

    public void setGeographicSrid(int geographicSrid) {
        this.geographicSrid = geographicSrid;
    }

    public Integer getProjectedSrid() {
        return projectedSrid;
    }

    public void setProjectedSrid(Integer projectedSrid) {
        this.projectedSrid = projectedSrid;
    }

    public BigDecimal getLocalOriginLongitude() {
        return localOriginLongitude;
    }

    public void setLocalOriginLongitude(BigDecimal localOriginLongitude) {
        this.localOriginLongitude = localOriginLongitude;
    }

    public BigDecimal getLocalOriginLatitude() {
        return localOriginLatitude;
    }

    public void setLocalOriginLatitude(BigDecimal localOriginLatitude) {
        this.localOriginLatitude = localOriginLatitude;
    }

    public BigDecimal getLocalOriginElevation() {
        return localOriginElevation;
    }

    public void setLocalOriginElevation(BigDecimal localOriginElevation) {
        this.localOriginElevation = localOriginElevation;
    }

    public BigDecimal getTrueNorthBearingDegrees() {
        return trueNorthBearingDegrees;
    }

    public void setTrueNorthBearingDegrees(BigDecimal trueNorthBearingDegrees) {
        this.trueNorthBearingDegrees = trueNorthBearingDegrees;
    }

    public String getUnitOfMeasure() {
        return unitOfMeasure;
    }

    public void setUnitOfMeasure(String unitOfMeasure) {
        this.unitOfMeasure = unitOfMeasure;
    }

    public String getTransformationParameters() {
        return transformationParameters;
    }

    public void setTransformationParameters(String transformationParameters) {
        this.transformationParameters = transformationParameters;
    }

    public String getCoordinateVersion() {
        return coordinateVersion;
    }

    public void setCoordinateVersion(String coordinateVersion) {
        this.coordinateVersion = coordinateVersion;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus;
    }
}
