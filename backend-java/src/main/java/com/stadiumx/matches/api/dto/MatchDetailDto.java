package com.stadiumx.matches.api.dto;

import java.util.List;

public record MatchDetailDto(
        MatchSummaryDto match,
        String city,
        String country,
        Integer stadiumCapacity,
        boolean hasVerifiedSpatialMappings,
        int verifiedSectionsCount,
        int verifiedGatesCount,
        int verifiedOfficialSeatsCount,
        String spatialNotice,
        List<MatchAnnouncementDto> announcements
) {
}
