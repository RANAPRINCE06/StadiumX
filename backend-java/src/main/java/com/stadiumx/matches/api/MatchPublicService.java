package com.stadiumx.matches.api;

import com.stadiumx.matches.api.dto.CreateMatchAnnouncementCommand;
import com.stadiumx.matches.api.dto.CreateMatchCommand;
import com.stadiumx.matches.api.dto.MatchAnnouncementDto;
import com.stadiumx.matches.api.dto.MatchDetailDto;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.matches.api.dto.UpdateMatchStatusCommand;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MatchPublicService {

    List<MatchSummaryDto> searchPublicMatches(
            String query,
            String team,
            UUID stadiumId,
            String status,
            Instant dateFrom,
            Instant dateTo
    );

    MatchDetailDto getPublicMatchDetail(UUID matchId);

    Optional<MatchSummaryDto> findPublicMatchSummary(UUID matchId);

    List<MatchAnnouncementDto> getActiveAnnouncementsForMatch(UUID matchId);

    MatchSummaryDto createMatch(CreateMatchCommand command, String actor);

    MatchSummaryDto updateMatchStatus(UUID matchId, UpdateMatchStatusCommand command, String actor);

    MatchAnnouncementDto publishAnnouncement(UUID matchId, CreateMatchAnnouncementCommand command, String actor);
}
