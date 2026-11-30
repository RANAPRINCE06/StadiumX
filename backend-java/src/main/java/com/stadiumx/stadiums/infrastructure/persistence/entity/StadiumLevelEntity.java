package com.stadiumx.stadiums.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "stadium_levels")
public class StadiumLevelEntity extends BaseEntity {

    @Column(name = "stadium_id", nullable = false)
    private UUID stadiumId;

    @Column(name = "level_index", nullable = false)
    private int levelIndex;

    @Column(name = "name", nullable = false, length = 64)
    private String name;

    @Column(name = "elevation_meters", nullable = false, precision = 6, scale = 2)
    private BigDecimal elevationMeters = BigDecimal.ZERO;

    @Column(name = "level_type", length = 32)
    private String levelType = "CONCOURSE";

    @Column(name = "local_origin_metadata", columnDefinition = "jsonb")
    private String localOriginMetadata = "{}";

    @Column(name = "status", length = 32)
    private String status = "ACTIVE";

    public StadiumLevelEntity() {
    }

    public StadiumLevelEntity(UUID stadiumId, int levelIndex, String name, BigDecimal elevationMeters) {
        this.stadiumId = stadiumId;
        this.levelIndex = levelIndex;
        this.name = name;
        this.elevationMeters = elevationMeters;
    }

    public StadiumLevelEntity(UUID stadiumId, int levelIndex, String name, BigDecimal elevationMeters,
                              String levelType, String localOriginMetadata, String status) {
        this.stadiumId = stadiumId;
        this.levelIndex = levelIndex;
        this.name = name;
        this.elevationMeters = elevationMeters;
        this.levelType = levelType != null ? levelType : "CONCOURSE";
        this.localOriginMetadata = localOriginMetadata != null ? localOriginMetadata : "{}";
        this.status = status != null ? status : "ACTIVE";
    }

    public UUID getStadiumId() {
        return stadiumId;
    }

    public void setStadiumId(UUID stadiumId) {
        this.stadiumId = stadiumId;
    }

    public int getLevelIndex() {
        return levelIndex;
    }

    public void setLevelIndex(int levelIndex) {
        this.levelIndex = levelIndex;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public BigDecimal getElevationMeters() {
        return elevationMeters;
    }

    public void setElevationMeters(BigDecimal elevationMeters) {
        this.elevationMeters = elevationMeters;
    }

    public String getLevelType() {
        return levelType;
    }

    public void setLevelType(String levelType) {
        this.levelType = levelType;
    }

    public String getLocalOriginMetadata() {
        return localOriginMetadata;
    }

    public void setLocalOriginMetadata(String localOriginMetadata) {
        this.localOriginMetadata = localOriginMetadata;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }
}
