package com.stadiumx.matches.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.matches.api.MatchPublicService;
import com.stadiumx.matches.api.dto.CreateMatchAnnouncementCommand;
import com.stadiumx.matches.api.dto.CreateMatchCommand;
import com.stadiumx.matches.api.dto.MatchAnnouncementDto;
import com.stadiumx.matches.api.dto.MatchDetailDto;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.matches.api.dto.UpdateMatchStatusCommand;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Match Center", description = "Match discovery, stadium schedules, and matchday announcements")
public class MatchController {

    private final MatchPublicService matchService;

    public MatchController(MatchPublicService matchService) {
        this.matchService = matchService;
    }

    @GetMapping("/matches")
    @Operation(summary = "Search and filter public match fixtures by team, venue, status, and date window")
    public ResponseEntity<ApiResponse<List<MatchSummaryDto>>> searchMatches(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String team,
            @RequestParam(required = false) UUID stadiumId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Instant dateFrom,
            @RequestParam(required = false) Instant dateTo
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                matchService.searchPublicMatches(query, team, stadiumId, status, dateFrom, dateTo)
        ));
    }

    @GetMapping("/matches/{matchId}")
    @Operation(summary = "Retrieve match details, stadium spatial mapping summary, and active announcements")
    public ResponseEntity<ApiResponse<MatchDetailDto>> getMatchDetail(@PathVariable UUID matchId) {
        return ResponseEntity.ok(ApiResponse.success(matchService.getPublicMatchDetail(matchId)));
    }

    @GetMapping("/matches/{matchId}/announcements")
    @Operation(summary = "List active announcements for a match")
    public ResponseEntity<ApiResponse<List<MatchAnnouncementDto>>> getMatchAnnouncements(
            @PathVariable UUID matchId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                matchService.getActiveAnnouncementsForMatch(matchId)
        ));
    }

    @PostMapping("/staff/matches")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Create a persistent match fixture associated with a registered stadium")
    public ResponseEntity<ApiResponse<MatchSummaryDto>> createMatch(
            @Valid @RequestBody CreateMatchCommand command,
            Principal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(
                matchService.createMatch(command, resolveActor(principal))
        ));
    }

    @PatchMapping("/staff/matches/{matchId}/status")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Update match status, scoreboard availability, or operational notes")
    public ResponseEntity<ApiResponse<MatchSummaryDto>> updateMatchStatus(
            @PathVariable UUID matchId,
            @Valid @RequestBody UpdateMatchStatusCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                matchService.updateMatchStatus(matchId, command, resolveActor(principal))
        ));
    }

    @PostMapping("/staff/matches/{matchId}/announcements")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Publish an active matchday announcement for a match")
    public ResponseEntity<ApiResponse<MatchAnnouncementDto>> publishAnnouncement(
            @PathVariable UUID matchId,
            @Valid @RequestBody CreateMatchAnnouncementCommand command,
            Principal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(
                matchService.publishAnnouncement(matchId, command, resolveActor(principal))
        ));
    }

    private static String resolveActor(Principal principal) {
        return principal != null && principal.getName() != null && !principal.getName().isBlank()
                ? principal.getName()
                : "unknown-operator";
    }
}
