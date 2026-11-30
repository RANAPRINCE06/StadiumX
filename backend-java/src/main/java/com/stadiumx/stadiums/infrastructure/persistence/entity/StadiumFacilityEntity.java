package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import org.locationtech.jts.geom.Point;

@Entity
@Table(name = "stadium_facilities")
public class StadiumFacilityEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "level_id", nullable = false)
    private UUID levelId;

    @Column(name = "facility_type", nullable = false, length = 32)
    private String facilityType;

    @Column(name = "name", nullable = false, length = 128)
    private String name;

    @Column(name = "geographic_location", columnDefinition = "geometry(Point, 4326)")
    private Point geographicLocation;

    @Column(name = "local_location", columnDefinition = "geometry(Point, 0)")
    private Point localLocation;

    @Column(name = "accessibility_attributes", columnDefinition = "jsonb")
    private String accessibilityAttributes = "{}";

    @Column(name = "operating_status", nullable = false, length = 32)
    private String operatingStatus = "OPERATIONAL";

    @Column(name = "provenance_status", nullable = false, length = 32)
    private String provenanceStatus = "DRAFT";

    public StadiumFacilityEntity() {
    }

    public StadiumFacilityEntity(UUID stadiumId, UUID levelId, String facilityType, String name,
                                 Point geographicLocation, Point localLocation, String accessibilityAttributes,
                                 String operatingStatus, String provenanceStatus) {
        this.stadiumId = stadiumId;
        this.levelId = levelId;
        this.facilityType = facilityType;
        this.name = name;
        this.geographicLocation = geographicLocation;
        this.localLocation = localLocation;
        this.accessibilityAttributes = accessibilityAttributes != null ? accessibilityAttributes : "{}";
        this.operatingStatus = operatingStatus != null ? operatingStatus : "OPERATIONAL";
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

    public String getFacilityType() {
        return facilityType;
    }

    public void setFacilityType(String facilityType) {
        this.facilityType = facilityType;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Point getGeographicLocation() {
        return geographicLocation;
    }

    public void setGeographicLocation(Point geographicLocation) {
        this.geographicLocation = geographicLocation;
    }

    public Point getLocalLocation() {
        return localLocation;
    }

    public void setLocalLocation(Point localLocation) {
        this.localLocation = localLocation;
    }

    public String getAccessibilityAttributes() {
        return accessibilityAttributes;
    }

    public void setAccessibilityAttributes(String accessibilityAttributes) {
        this.accessibilityAttributes = accessibilityAttributes;
    }

    public String getOperatingStatus() {
        return operatingStatus;
    }

    public void setOperatingStatus(String operatingStatus) {
        this.operatingStatus = operatingStatus;
    }

    public String getProvenanceStatus() {
        return provenanceStatus;
    }

    public void setProvenanceStatus(String provenanceStatus) {
        this.provenanceStatus = provenanceStatus;
    }
}
