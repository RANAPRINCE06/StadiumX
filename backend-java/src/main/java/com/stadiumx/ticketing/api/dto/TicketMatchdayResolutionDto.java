package com.stadiumx.ticketing.api.dto;

import com.stadiumx.matches.api.dto.MatchAnnouncementDto;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.stadiums.api.dto.SpatialGateMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialSeatMappingDto;
import com.stadiumx.stadiums.api.dto.SpatialSectionMappingDto;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumFacilityDto;
import java.util.List;

public record TicketMatchdayResolutionDto(
        CustomerTicketDto ticket,
        MatchSummaryDto match,
        StadiumDto stadium,
        List<MatchAnnouncementDto> announcements,
        SpatialSectionMappingDto matchedSection,
        SpatialGateMappingDto recommendedGate,
        SpatialSeatMappingDto matchedOfficialSeat,
        List<StadiumFacilityDto> verifiedFacilities,
        boolean authoritativeNavigationEligible,
        String spatialProvenanceStatus,
        String disclosureMessage,
        List<String> allowedTravelModes
) {
}
