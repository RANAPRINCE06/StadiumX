package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;

@Entity
@Table(name = "stadiums")
public class StadiumEntity extends BaseEntity {

    @Column(name = "code", nullable = false, unique = true, length = 32)
    private String code;

    @Column(name = "name", nullable = false, length = 255)
    private String name;

    @Column(name = "city", nullable = false, length = 128)
    private String city;

    @Column(name = "country", nullable = false, length = 64)
    private String country;

    @Column(name = "total_capacity", nullable = false)
    private int totalCapacity;

    @Column(name = "location", columnDefinition = "geometry(Point, 4326)")
    private Point location;

    @Column(name = "boundary", columnDefinition = "geometry(Polygon, 4326)")
    private Polygon boundary;

    @Column(name = "model_3d_manifest_url", length = 1024)
    private String model3dManifestUrl;

    @Column(name = "model_3d_draco_version", length = 32)
    private String model3dDracoVersion;

    public StadiumEntity() {
    }

    public StadiumEntity(String code, String name, String city, String country, int totalCapacity,
                         Point location, Polygon boundary, String model3dManifestUrl, String model3dDracoVersion) {
        this.code = code;
        this.name = name;
        this.city = city;
        this.country = country;
        this.totalCapacity = totalCapacity;
        this.location = location;
        this.boundary = boundary;
        this.model3dManifestUrl = model3dManifestUrl;
        this.model3dDracoVersion = model3dDracoVersion;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getCountry() {
        return country;
    }

    public void setCountry(String country) {
        this.country = country;
    }

    public int getTotalCapacity() {
        return totalCapacity;
    }

    public void setTotalCapacity(int totalCapacity) {
        this.totalCapacity = totalCapacity;
    }

    public Point getLocation() {
        return location;
    }

    public void setLocation(Point location) {
        this.location = location;
    }

    public Polygon getBoundary() {
        return boundary;
    }

    public void setBoundary(Polygon boundary) {
        this.boundary = boundary;
    }

    public String getModel3dManifestUrl() {
        return model3dManifestUrl;
    }

    public void setModel3dManifestUrl(String model3dManifestUrl) {
        this.model3dManifestUrl = model3dManifestUrl;
    }

    public String getModel3dDracoVersion() {
        return model3dDracoVersion;
    }

    public void setModel3dDracoVersion(String model3dDracoVersion) {
        this.model3dDracoVersion = model3dDracoVersion;
    }
}
