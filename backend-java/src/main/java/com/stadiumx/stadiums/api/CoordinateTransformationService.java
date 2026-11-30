package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import java.util.UUID;

public interface CoordinateTransformationService {

    SpatialPointDto globalToProjected(double longitude, double latitude, int projectedSrid);

    SpatialPointDto projectedToGlobal(double easting, double northing, int projectedSrid);

    SpatialPointDto globalToLocal(UUID stadiumId, double longitude, double latitude);

    SpatialPointDto globalToLocal(SpatialCoordinateReferenceDto reference, double longitude, double latitude);

    SpatialPointDto localToGlobal(UUID stadiumId, double localX, double localY);

    SpatialPointDto localToGlobal(SpatialCoordinateReferenceDto reference, double localX, double localY);

    SpatialPointDto projectedToLocal(SpatialCoordinateReferenceDto reference, double easting, double northing, double elevation);

    SpatialPointDto localToProjected(SpatialCoordinateReferenceDto reference, double localX, double localY, double localZ);

    SpatialPointDto localToThreeJs(double localX, double localY, double localZ);

    SpatialPointDto threeJsToLocal(double xThree, double yThree, double zThree);
}
