package com.stadiumx.matches.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.matches.api.MatchPublicService;
import com.stadiumx.matches.api.dto.CreateMatchAnnouncementCommand;
import com.stadiumx.matches.api.dto.CreateMatchCommand;
import com.stadiumx.matches.api.dto.MatchAnnouncementDto;
import com.stadiumx.matches.api.dto.MatchDetailDto;
import com.stadiumx.matches.api.dto.MatchSummaryDto;
import com.stadiumx.matches.api.dto.UpdateMatchStatusCommand;
import com.stadiumx.matches.infrastructure.persistence.MatchAnnouncementRepository;
import com.stadiumx.matches.infrastructure.persistence.MatchRepository;
import com.stadiumx.matches.infrastructure.persistence.entity.MatchAnnouncementEntity;
import com.stadiumx.matches.infrastructure.persistence.entity.MatchEntity;
import com.stadiumx.stadiums.api.SpatialMappingService;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumSpatialMappingBundleDto;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MatchServiceImpl implements MatchPublicService {

    private static final Set<String> VALID_STATUSES = Set.of(
            "UPCOMING", "LIVE", "COMPLETED", "CANCELLED", "POSTPONED"
    );
    private static final Set<String> PUBLIC_VISIBLE_PROVENANCE = Set.of(
            "VERIFIED", "PUBLISHED", "ESTIMATED"
    );
    private static final Set<String> ALLOWED_PROVENANCE = Set.of(
            "DRAFT", "PENDING_VERIFICATION", "VERIFIED", "PUBLISHED", "ESTIMATED", "WITHDRAWN"
    );
    private static final Set<String> ALLOWED_SEVERITIES = Set.of(
            "INFO", "ADVISORY", "WARNING", "URGENT"
    );

    private final MatchRepository matchRepository;
    private final MatchAnnouncementRepository announcementRepository;
    private final StadiumPublicService stadiumPublicService;
    private final SpatialMappingService spatialMappingService;

    public MatchServiceImpl(
            MatchRepository matchRepository,
            MatchAnnouncementRepository announcementRepository,
            StadiumPublicService stadiumPublicService,
            SpatialMappingService spatialMappingService
    ) {
        this.matchRepository = matchRepository;
        this.announcementRepository = announcementRepository;
        this.stadiumPublicService = stadiumPublicService;
        this.spatialMappingService = spatialMappingService;
    }

    @Override
    @Transactional(readOnly = true)
    public List<MatchSummaryDto> searchPublicMatches(
            String query,
            String team,
            UUID stadiumId,
            String status,
            Instant dateFrom,
            Instant dateTo
    ) {
        String cleanQuery = normalizeLower(query);
        String cleanTeam = normalizeLower(team);
        String cleanStatus = status != null && !status.isBlank()
                ? status.trim().toUpperCase(Locale.ROOT)
                : null;

        return matchRepository.findAllByOrderByScheduledStartAtAsc().stream()
                .filter(m -> isPubliclyVisible(m.getProvenanceStatus()))
                .filter(m -> stadiumId == null || stadiumId.equals(m.getStadiumId()))
                .filter(m -> cleanStatus == null || cleanStatus.equalsIgnoreCase(m.getMatchStatus()))
                .filter(m -> dateFrom == null || !m.getScheduledStartAt().isBefore(dateFrom))
                .filter(m -> dateTo == null || !m.getScheduledStartAt().isAfter(dateTo))
                .filter(m -> cleanTeam == null
                        || containsIgnoreCase(m.getHomeTeam(), cleanTeam)
                        || containsIgnoreCase(m.getAwayTeam(), cleanTeam))
                .filter(m -> cleanQuery == null
                        || containsIgnoreCase(m.getTitle(), cleanQuery)
                        || containsIgnoreCase(m.getMatchCode(), cleanQuery)
                        || containsIgnoreCase(m.getHomeTeam(), cleanQuery)
                        || containsIgnoreCase(m.getAwayTeam(), cleanQuery)
                        || containsIgnoreCase(m.getVenueName(), cleanQuery)
                        || containsIgnoreCase(m.getStadiumCode(), cleanQuery)
                        || containsIgnoreCase(m.getCompetition(), cleanQuery))
                .map(this::toSummaryDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public MatchDetailDto getPublicMatchDetail(UUID matchId) {
        MatchEntity entity = matchRepository.findById(matchId)
                .filter(m -> isPubliclyVisible(m.getProvenanceStatus()))
                .orElseThrow(() -> new ResourceNotFoundException("Match", matchId));

        StadiumDto stadium = stadiumPublicService.getStadiumById(entity.getStadiumId());
        StadiumSpatialMappingBundleDto spatialBundle =
                spatialMappingService.getPublicSpatialMappings(entity.getStadiumId(), null);

        List<MatchAnnouncementDto> announcements = announcementRepository
                .findByMatchIdAndActiveTrueOrderByCreatedAtDesc(matchId)
                .stream()
                .map(this::toAnnouncementDto)
                .toList();

        return new MatchDetailDto(
                toSummaryDto(entity),
                stadium.city(),
                stadium.country(),
                stadium.totalCapacity(),
                spatialBundle.hasVerifiedMappings(),
                spatialBundle.sections().size(),
                spatialBundle.gates().size(),
                spatialBundle.seats().size(),
                spatialBundle.provenanceNotice(),
                announcements
        );
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<MatchSummaryDto> findPublicMatchSummary(UUID matchId) {
        if (matchId == null) {
            return Optional.empty();
        }
        return matchRepository.findById(matchId)
                .filter(m -> isPubliclyVisible(m.getProvenanceStatus()))
                .map(this::toSummaryDto);
    }

    @Override
    @Transactional(readOnly = true)
    public List<MatchAnnouncementDto> getActiveAnnouncementsForMatch(UUID matchId) {
        if (!matchRepository.existsById(matchId)) {
            throw new ResourceNotFoundException("Match", matchId);
        }
        return announcementRepository.findByMatchIdAndActiveTrueOrderByCreatedAtDesc(matchId)
                .stream()
                .map(this::toAnnouncementDto)
                .toList();
    }

    @Override
    @Transactional
    public MatchSummaryDto createMatch(CreateMatchCommand command, String actor) {
        if (command == null) {
            throw new BusinessValidationException("CreateMatchCommand is required");
        }
        String code = command.matchCode().trim().toUpperCase(Locale.ROOT);
        if (matchRepository.existsByMatchCodeIgnoreCase(code)) {
            throw new BusinessValidationException("Match with matchCode '" + code + "' already exists");
        }

        StadiumDto stadium = stadiumPublicService.getStadiumById(command.stadiumId());
        String status = normalizeEnum(command.matchStatus(), "UPCOMING", VALID_STATUSES, "matchStatus");
        String provenance = normalizeEnum(command.provenanceStatus(), "VERIFIED", ALLOWED_PROVENANCE, "provenanceStatus");

        MatchEntity entity = new MatchEntity();
        entity.setMatchCode(code);
        entity.setTitle(command.title().trim());
        entity.setCompetition(normalizeOptional(command.competition()));
        entity.setHomeTeam(command.homeTeam().trim());
        entity.setAwayTeam(command.awayTeam().trim());
        entity.setMatchStatus(status);
        entity.setScheduledStartAt(command.scheduledStartAt());
        entity.setGatesOpenAt(command.gatesOpenAt());
        entity.setScheduledEndAt(command.scheduledEndAt());
        entity.setStadiumId(stadium.id());
        entity.setStadiumCode(stadium.code());
        entity.setVenueName(stadium.name());
        entity.setProvenanceStatus(provenance);
        entity.setLiveDataAvailable(command.liveDataAvailable());
        entity.setScoreSummary(command.liveDataAvailable() ? normalizeOptional(command.scoreSummary()) : null);
        entity.setMatchdayNotes(normalizeOptional(command.matchdayNotes()));
        entity.setCreatedBy(normalizeOptional(actor));

        return toSummaryDto(matchRepository.save(entity));
    }

    @Override
    @Transactional
    public MatchSummaryDto updateMatchStatus(UUID matchId, UpdateMatchStatusCommand command, String actor) {
        MatchEntity entity = matchRepository.findById(matchId)
                .orElseThrow(() -> new ResourceNotFoundException("Match", matchId));

        String status = normalizeEnum(command.matchStatus(), entity.getMatchStatus(), VALID_STATUSES, "matchStatus");
        entity.setMatchStatus(status);
        if (command.liveDataAvailable() != null) {
            entity.setLiveDataAvailable(command.liveDataAvailable());
        }
        entity.setScoreSummary(
                entity.isLiveDataAvailable() ? normalizeOptional(command.scoreSummary()) : null
        );
        if (command.matchdayNotes() != null) {
            entity.setMatchdayNotes(normalizeOptional(command.matchdayNotes()));
        }
        return toSummaryDto(matchRepository.save(entity));
    }

    @Override
    @Transactional
    public MatchAnnouncementDto publishAnnouncement(
            UUID matchId,
            CreateMatchAnnouncementCommand command,
            String actor
    ) {
        MatchEntity match = matchRepository.findById(matchId)
                .orElseThrow(() -> new ResourceNotFoundException("Match", matchId));
        String severity = normalizeEnum(command.severity(), "INFO", ALLOWED_SEVERITIES, "severity");

        MatchAnnouncementEntity entity = new MatchAnnouncementEntity();
        entity.setMatchId(match.getId());
        entity.setStadiumId(match.getStadiumId());
        entity.setTitle(command.title().trim());
        entity.setMessage(command.message().trim());
        entity.setSeverity(severity);
        entity.setActive(true);
        entity.setPublishedBy(normalizeOptional(actor));

        return toAnnouncementDto(announcementRepository.save(entity));
    }

    private MatchSummaryDto toSummaryDto(MatchEntity entity) {
        return new MatchSummaryDto(
                entity.getId(),
                entity.getMatchCode(),
                entity.getTitle(),
                entity.getCompetition(),
                entity.getHomeTeam(),
                entity.getAwayTeam(),
                entity.getMatchStatus(),
                entity.getScheduledStartAt(),
                entity.getGatesOpenAt(),
                entity.getScheduledEndAt(),
                entity.getStadiumId(),
                entity.getStadiumCode(),
                entity.getVenueName(),
                entity.getProvenanceStatus(),
                entity.isLiveDataAvailable(),
                entity.isLiveDataAvailable() ? entity.getScoreSummary() : null,
                entity.getMatchdayNotes(),
                entity.getCreatedAt()
        );
    }

    private MatchAnnouncementDto toAnnouncementDto(MatchAnnouncementEntity entity) {
        return new MatchAnnouncementDto(
                entity.getId(),
                entity.getMatchId(),
                entity.getStadiumId(),
                entity.getTitle(),
                entity.getMessage(),
                entity.getSeverity(),
                entity.isActive(),
                entity.getPublishedBy(),
                entity.getCreatedAt()
        );
    }

    private static boolean isPubliclyVisible(String provenanceStatus) {
        return provenanceStatus != null && PUBLIC_VISIBLE_PROVENANCE.contains(provenanceStatus.trim().toUpperCase(Locale.ROOT));
    }

    private static String normalizeEnum(String raw, String fallback, Set<String> allowed, String fieldName) {
        String candidate = (raw == null || raw.isBlank()) ? fallback : raw.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(candidate)) {
            throw new BusinessValidationException("Invalid " + fieldName + ": " + raw);
        }
        return candidate;
    }

    private static boolean containsIgnoreCase(String value, String needleLower) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(needleLower);
    }

    private static String normalizeLower(String value) {
        return (value == null || value.isBlank()) ? null : value.trim().toLowerCase(Locale.ROOT);
    }

    private static String normalizeOptional(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
