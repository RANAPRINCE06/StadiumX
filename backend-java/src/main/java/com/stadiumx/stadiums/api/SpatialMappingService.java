package com.stadiumx.stadiums.api;

import com.stadiumx.stadiums.api.dto.SpatialGateMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialMappingDecisionCommand;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportCommand;
import com.stadiumx.stadiums.api.dto.SpatialMappingImportResultDto;
import com.stadiumx.stadiums.api.dto.SpatialSeatMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialSectionMappingDto;
import com.stadiumx.stadiums.api.dto.StadiumSpatialMappingBundleDto;
import java.util.List;
import java.util.UUID;

public interface SpatialMappingService {

    StadiumSpatialMappingBundleDto getPublicSpatialMappings(UUID stadiumId, String sectionCode);

    List<SpatialSeatMappingDto> getPublicVerifiedSeatsForSection(UUID stadiumId, String sectionCode);

    StadiumSpatialMappingBundleDto getOperatorSpatialMappings(UUID stadiumId, String sectionCode);

    SpatialMappingImportResultDto previewImport(UUID stadiumId, SpatialMappingImportCommand command, String actor);

    SpatialMappingImportResultDto commitImport(UUID stadiumId, SpatialMappingImportCommand command, String actor);

    SpatialSectionMappingDto governSection(UUID stadiumId, UUID sectionId, SpatialMappingDecisionCommand command, String actor);

    SpatialGateMappingDto governGate(UUID stadiumId, UUID gateId, SpatialMappingDecisionCommand command, String actor);

    SpatialSeatMappingDto governSeat(UUID stadiumId, UUID seatId, SpatialMappingDecisionCommand command, String actor);
}
