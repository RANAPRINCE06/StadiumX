package com.stadiumx.groups.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class GroupDtos {

    private GroupDtos() {}

    public record CreateGroupRequest(
            @NotNull UUID stadiumId,
            UUID matchId,
            @NotBlank @Size(max = 120) String name,
            @Size(max = 600) String description,
            @Size(max = 160) String meetingPointLabel,
            @Size(max = 64) String meetingPointZone,
            Double meetingPointLocalX,
            Double meetingPointLocalY,
            Double meetingPointLocalZ,
            String meetingPointProvenance,
            Instant meetingTime
    ) {}

    public record UpdateMeetingPointRequest(
            @NotBlank @Size(max = 160) String meetingPointLabel,
            @Size(max = 64) String meetingPointZone,
            Double meetingPointLocalX,
            Double meetingPointLocalY,
            Double meetingPointLocalZ,
            String meetingPointProvenance,
            Instant meetingTime
    ) {}

    public record CreateInviteRequest(
            @Min(1) @Max(168) Integer expiresInHours,
            @Min(1) @Max(100) Integer maxUses
    ) {}

    public record JoinGroupByTokenRequest(
            @NotBlank @Size(min = 16, max = 128) String inviteToken
    ) {}

    public record UpdateSeatShareRequest(
            @NotNull Boolean shareSeatLocation,
            UUID ticketId
    ) {}

    public record PostGroupUpdateRequest(
            String updateType,
            @NotBlank @Size(max = 600) String message
    ) {}

    public record GroupMeetingPointDto(
            String label,
            String zone,
            Double localX,
            Double localY,
            Double localZ,
            String provenanceStatus,
            Instant meetingTime
    ) {}

    public record GroupMemberDto(
            UUID id,
            UUID userId,
            String displayName,
            String memberRole,
            String membershipStatus,
            boolean shareSeatLocation,
            // Only populated when member explicitly opted in AND viewer is an authorized group member
            String sharedSectionCode,
            String sharedRowLabel,
            String sharedSeatLabel,
            String seatProvenance,
            Instant joinedAt
    ) {}

    public record GroupInvitationSummaryDto(
            UUID id,
            String tokenPrefix,
            String status,
            int maxUses,
            int useCount,
            Instant expiresAt,
            Instant revokedAt,
            Instant createdAt
    ) {}

    public record CreatedGroupInvitationDto(
            UUID id,
            String tokenPrefix,
            // Raw token returned EXACTLY ONCE upon creation; only SHA-256 hash stored server-side
            String rawInviteToken,
            String status,
            int maxUses,
            Instant expiresAt
    ) {}

    public record GroupUpdateDto(
            UUID id,
            UUID authorUserId,
            String authorDisplayName,
            String updateType,
            String message,
            Instant createdAt
    ) {}

    public record GroupAuditDto(
            UUID id,
            UUID actorUserId,
            String actionType,
            UUID targetUserId,
            String summary,
            Instant createdAt
    ) {}

    public record GroupSummaryDto(
            UUID id,
            UUID ownerUserId,
            UUID stadiumId,
            UUID matchId,
            String name,
            String description,
            String status,
            int activeMemberCount,
            GroupMeetingPointDto meetingPoint,
            boolean currentUserIsOwner,
            boolean currentUserSharingSeat,
            Instant createdAt
    ) {}

    public record GroupDetailDto(
            GroupSummaryDto summary,
            List<GroupMemberDto> members,
            List<GroupInvitationSummaryDto> invitations,
            List<GroupUpdateDto> updates,
            List<GroupAuditDto> recentAuditLogs
    ) {}
}
