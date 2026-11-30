package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.SeatingSectionDto;
import com.stadiumx.stadiums.api.dto.SpatialPointDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StadiumSpatialService {

    List<VenueGateDto> findGatesNear(UUID stadiumId, double longitude, double latitude, double radiusMeters);

    List<StadiumFacilityDto> findFacilitiesNearGeographic(UUID stadiumId, double longitude, double latitude, double radiusMeters, String facilityType);

    List<StadiumFacilityDto> findFacilitiesNearLocal(UUID stadiumId, UUID levelId, double x, double y, double radiusMeters, String facilityType);

    Optional<SeatingSectionDto> findSectionContainingLocalPoint(UUID stadiumId, double x, double y);

    Optional<SeatingSectionDto> findSectionContainingGeographicPoint(UUID stadiumId, double longitude, double latitude);

    SpatialPointDto convertGlobalToLocal(UUID stadiumId, double longitude, double latitude);

    SpatialPointDto convertLocalToGlobal(UUID stadiumId, double localX, double localY);
}
