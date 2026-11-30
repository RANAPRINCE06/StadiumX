package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.CreateCoordinateReferenceCommand;
import com.stadiumx.stadiums.api.dto.CreateNavigationEdgeCommand;
import com.stadiumx.stadiums.api.dto.CreateNavigationNodeCommand;
import com.stadiumx.stadiums.api.dto.CreateSeatingSectionCommand;
import com.stadiumx.stadiums.api.dto.CreateStadiumCommand;
import com.stadiumx.stadiums.api.dto.CreateStadiumFacilityCommand;
import com.stadiumx.stadiums.api.dto.CreateStadiumLevelCommand;
import com.stadiumx.stadiums.api.dto.CreateVenueGateCommand;
import com.stadiumx.stadiums.api.dto.NavigationEdgeDto;
import com.stadiumx.stadiums.api.dto.NavigationNodeDto;
import com.stadiumx.stadiums.api.dto.SeatingSectionDto;
import com.stadiumx.stadiums.api.dto.SpatialCoordinateReferenceDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import com.stadiumx.stadiums.api.dto.VenueGateDto;
import java.util.List;
import java.util.UUID;

public interface StadiumPublicService {

    StadiumDto getStadiumById(UUID id);

    StadiumDto getStadiumByCode(String code);

    List<StadiumDto> getAllStadiums();

    StadiumDto createStadium(CreateStadiumCommand cmd);

    List<StadiumLevelDto> getLevelsByStadiumId(UUID stadiumId);

    StadiumLevelDto createStadiumLevel(CreateStadiumLevelCommand cmd);

    SpatialCoordinateReferenceDto getActiveCoordinateReference(UUID stadiumId);

    SpatialCoordinateReferenceDto createCoordinateReference(CreateCoordinateReferenceCommand cmd);

    List<VenueGateDto> getGatesByStadiumId(UUID stadiumId);

    VenueGateDto createVenueGate(CreateVenueGateCommand cmd);

    List<SeatingSectionDto> getSectionsByStadiumId(UUID stadiumId);

    SeatingSectionDto createSeatingSection(CreateSeatingSectionCommand cmd);

    List<StadiumFacilityDto> getFacilitiesByStadiumId(UUID stadiumId, String facilityType);

    StadiumFacilityDto createStadiumFacility(CreateStadiumFacilityCommand cmd);

    List<NavigationNodeDto> getNavigationNodesByStadiumId(UUID stadiumId, UUID levelId);

    List<NavigationNodeDto> getNavigationNodesByStadiumId(UUID stadiumId, UUID levelId, boolean includeUnverified);

    NavigationNodeDto createNavigationNode(CreateNavigationNodeCommand cmd);

    List<NavigationEdgeDto> getNavigationEdgesByStadiumId(UUID stadiumId);

    List<NavigationEdgeDto> getNavigationEdgesByStadiumId(UUID stadiumId, boolean includeUnverified);

    NavigationEdgeDto createNavigationEdge(CreateNavigationEdgeCommand cmd);
}
