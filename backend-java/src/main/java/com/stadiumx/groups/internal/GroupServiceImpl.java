package com.stadiumx.groups.internal;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.groups.api.GroupPublicService;
import com.stadiumx.groups.api.dto.GroupDtos.CreateGroupRequest;
import com.stadiumx.groups.api.dto.GroupDtos.CreateInviteRequest;
import com.stadiumx.groups.api.dto.GroupDtos.CreatedGroupInvitationDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupAuditDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupDetailDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupInvitationSummaryDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupMeetingPointDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupMemberDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupSummaryDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupUpdateDto;
import com.stadiumx.groups.api.dto.GroupDtos.JoinGroupByTokenRequest;
import com.stadiumx.groups.api.dto.GroupDtos.PostGroupUpdateRequest;
import com.stadiumx.groups.api.dto.GroupDtos.UpdateMeetingPointRequest;
import com.stadiumx.groups.api.dto.GroupDtos.UpdateSeatShareRequest;
import com.stadiumx.groups.infrastructure.persistence.MatchdayGroupAuditLogRepository;
import com.stadiumx.groups.infrastructure.persistence.MatchdayGroupInvitationRepository;
import com.stadiumx.groups.infrastructure.persistence.MatchdayGroupMemberRepository;
import com.stadiumx.groups.infrastructure.persistence.MatchdayGroupRepository;
import com.stadiumx.groups.infrastructure.persistence.MatchdayGroupUpdateRepository;
import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupAuditLogEntity;
import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupEntity;
import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupInvitationEntity;
import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupMemberEntity;
import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupUpdateEntity;
import com.stadiumx.notifications.api.NotificationPublicService;
import com.stadiumx.notifications.api.dto.NotificationDtos.CreateNotificationCommand;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationCategory;
import com.stadiumx.notifications.api.dto.NotificationDtos.NotificationSeverity;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.ticketing.api.CustomerTicketWalletService;
import com.stadiumx.ticketing.api.dto.CustomerTicketDto;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class GroupServiceImpl implements GroupPublicService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final Set<String> ALLOWED_PROVENANCE = Set.of(
            "VERIFIED_DATA", "ESTIMATED_DATA", "SIMULATED_DATA", "UNAVAILABLE_DATA"
    );
    private static final Set<String> ALLOWED_UPDATE_TYPES = Set.of(
            "MESSAGE", "MEETING_POINT", "ARRIVAL", "GATE_CHANGE", "SYSTEM"
    );

    private final MatchdayGroupRepository groupRepo;
    private final MatchdayGroupMemberRepository memberRepo;
    private final MatchdayGroupInvitationRepository inviteRepo;
    private final MatchdayGroupUpdateRepository updateRepo;
    private final MatchdayGroupAuditLogRepository auditRepo;
    private final UserPublicService userPublicService;
    private final StadiumPublicService stadiumPublicService;
    private final CustomerTicketWalletService ticketWalletService;
    private final NotificationPublicService notificationService;

    public GroupServiceImpl(
            MatchdayGroupRepository groupRepo,
            MatchdayGroupMemberRepository memberRepo,
            MatchdayGroupInvitationRepository inviteRepo,
            MatchdayGroupUpdateRepository updateRepo,
            MatchdayGroupAuditLogRepository auditRepo,
            UserPublicService userPublicService,
            StadiumPublicService stadiumPublicService,
            CustomerTicketWalletService ticketWalletService,
            NotificationPublicService notificationService
    ) {
        this.groupRepo = groupRepo;
        this.memberRepo = memberRepo;
        this.inviteRepo = inviteRepo;
        this.updateRepo = updateRepo;
        this.auditRepo = auditRepo;
        this.userPublicService = userPublicService;
        this.stadiumPublicService = stadiumPublicService;
        this.ticketWalletService = ticketWalletService;
        this.notificationService = notificationService;
    }

    @Override
    @Transactional(readOnly = true)
    public List<GroupSummaryDto> listGroupsForUser(String firebaseUid, UUID stadiumId) {
        UserProfileDto user = requireUser(firebaseUid);
        List<MatchdayGroupMemberEntity> memberships =
                memberRepo.findByUserIdAndMembershipStatus(user.id(), "ACTIVE");
        if (memberships.isEmpty()) {
            return List.of();
        }
        Set<UUID> groupIds = memberships.stream()
                .map(MatchdayGroupMemberEntity::getGroupId)
                .collect(Collectors.toSet());
        Map<UUID, MatchdayGroupMemberEntity> myMemberByGroup = memberships.stream()
                .collect(Collectors.toMap(MatchdayGroupMemberEntity::getGroupId, m -> m, (a, b) -> a));

        List<MatchdayGroupEntity> groups = stadiumId != null
                ? groupRepo.findByIdInAndStadiumIdOrderByCreatedAtDesc(groupIds, stadiumId)
                : groupRepo.findByIdInOrderByCreatedAtDesc(groupIds);

        // Single batched membership query avoids N+1 counting
        Map<UUID, Long> activeCounts = memberRepo.findByGroupIdInAndMembershipStatus(groupIds, "ACTIVE")
                .stream()
                .collect(Collectors.groupingBy(MatchdayGroupMemberEntity::getGroupId, Collectors.counting()));

        return groups.stream()
                .map(g -> {
                    MatchdayGroupMemberEntity me = myMemberByGroup.get(g.getId());
                    int count = activeCounts.getOrDefault(g.getId(), 0L).intValue();
                    return toSummaryDto(g, count, user.id().equals(g.getOwnerUserId()),
                            me != null && me.isShareSeatLocation());
                })
                .toList();
    }

    @Override
    @Transactional
    public GroupDetailDto createGroup(String firebaseUid, CreateGroupRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        stadiumPublicService.getStadiumById(request.stadiumId());

        MatchdayGroupEntity group = new MatchdayGroupEntity();
        group.setOwnerUserId(user.id());
        group.setStadiumId(request.stadiumId());
        group.setMatchId(request.matchId());
        group.setName(request.name().trim());
        group.setDescription(trimOrNull(request.description()));
        if (request.meetingPointLabel() != null && !request.meetingPointLabel().isBlank()) {
            group.setMeetingPointLabel(request.meetingPointLabel().trim());
            group.setMeetingPointZone(trimOrNull(request.meetingPointZone()));
            group.setMeetingPointLocalX(finiteOrNull(request.meetingPointLocalX()));
            group.setMeetingPointLocalY(finiteOrNull(request.meetingPointLocalY()));
            group.setMeetingPointLocalZ(finiteOrNull(request.meetingPointLocalZ()));
            group.setMeetingPointProvenance(resolveMeetingProvenance(
                    request.meetingPointProvenance(),
                    request.meetingPointLocalX(),
                    request.meetingPointLocalY(),
                    request.meetingPointLocalZ()
            ));
        }
        group.setMeetingTime(request.meetingTime());
        group = groupRepo.save(group);

        MatchdayGroupMemberEntity ownerMember = new MatchdayGroupMemberEntity();
        ownerMember.setGroupId(group.getId());
        ownerMember.setUserId(user.id());
        ownerMember.setDisplayName(safeDisplayName(user));
        ownerMember.setMemberRole("OWNER");
        ownerMember.setMembershipStatus("ACTIVE");
        ownerMember.setShareSeatLocation(false); // Opt-in only
        ownerMember.setJoinedAt(Instant.now());
        memberRepo.save(ownerMember);

        recordAudit(group.getId(), user.id(), "GROUP_CREATED", null,
                "Created matchday group '" + group.getName() + "'.");
        appendSystemUpdate(group.getId(), user, "SYSTEM",
                safeDisplayName(user) + " created the matchday group.");

        return buildDetailDto(group, user, true);
    }

    @Override
    @Transactional(readOnly = true)
    public GroupDetailDto getGroupDetail(String firebaseUid, UUID groupId) {
        UserProfileDto user = requireUser(firebaseUid);
        MatchdayGroupEntity group = requireGroup(groupId);
        requireActiveMembership(groupId, user.id());
        return buildDetailDto(group, user, user.id().equals(group.getOwnerUserId()));
    }

    @Override
    @Transactional
    public CreatedGroupInvitationDto createInvitation(String firebaseUid, UUID groupId, CreateInviteRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        MatchdayGroupEntity group = requireGroup(groupId);
        requireOwner(group, user.id());

        int expiresInHours = request != null && request.expiresInHours() != null ? request.expiresInHours() : 48;
        int maxUses = request != null && request.maxUses() != null ? request.maxUses() : 10;

        byte[] rawBytes = new byte[32];
        SECURE_RANDOM.nextBytes(rawBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(rawBytes);
        String tokenHash = sha256Hex(rawToken);
        String tokenPrefix = rawToken.substring(0, Math.min(8, rawToken.length()));

        MatchdayGroupInvitationEntity invite = new MatchdayGroupInvitationEntity();
        invite.setGroupId(groupId);
        invite.setCreatedByUserId(user.id());
        invite.setTokenHash(tokenHash);
        invite.setTokenPrefix(tokenPrefix);
        invite.setStatus("ACTIVE");
        invite.setMaxUses(maxUses);
        invite.setUseCount(0);
        invite.setExpiresAt(Instant.now().plus(Duration.ofHours(expiresInHours)));
        invite = inviteRepo.save(invite);

        recordAudit(groupId, user.id(), "INVITE_CREATED", null,
                "Generated secure invitation token (" + tokenPrefix + "..., maxUses=" + maxUses + ").");

        return new CreatedGroupInvitationDto(
                invite.getId(),
                tokenPrefix,
                rawToken,
                invite.getStatus(),
                invite.getMaxUses(),
                invite.getExpiresAt()
        );
    }

    @Override
    @Transactional
    public void revokeInvitation(String firebaseUid, UUID groupId, UUID invitationId) {
        UserProfileDto user = requireUser(firebaseUid);
        MatchdayGroupEntity group = requireGroup(groupId);
        requireOwner(group, user.id());

        MatchdayGroupInvitationEntity invite = inviteRepo.findByIdAndGroupId(invitationId, groupId)
                .orElseThrow(() -> new ResourceNotFoundException("MatchdayGroupInvitation", invitationId));
        if (!"REVOKED".equalsIgnoreCase(invite.getStatus())) {
            invite.setStatus("REVOKED");
            invite.setRevokedAt(Instant.now());
            invite.setRevokedByUserId(user.id());
            inviteRepo.save(invite);
            recordAudit(groupId, user.id(), "INVITE_REVOKED", null,
                    "Revoked invitation token (" + invite.getTokenPrefix() + "...).");
        }
    }

    @Override
    @Transactional
    public GroupDetailDto joinByInvitationToken(String firebaseUid, JoinGroupByTokenRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        String tokenHash = sha256Hex(request.inviteToken().trim());
        MatchdayGroupInvitationEntity invite = inviteRepo.findByTokenHash(tokenHash)
                .orElseThrow(() -> new AccessDeniedException("Invalid or unrecognized group invitation token."));

        Instant now = Instant.now();
        if ("REVOKED".equalsIgnoreCase(invite.getStatus()) || invite.getRevokedAt() != null) {
            throw new AccessDeniedException("This group invitation has been revoked.");
        }
        if (invite.getExpiresAt().isBefore(now)) {
            invite.setStatus("EXPIRED");
            inviteRepo.save(invite);
            throw new AccessDeniedException("This group invitation has expired.");
        }
        if (invite.getUseCount() >= invite.getMaxUses() || "EXHAUSTED".equalsIgnoreCase(invite.getStatus())) {
            invite.setStatus("EXHAUSTED");
            inviteRepo.save(invite);
            throw new AccessDeniedException("This group invitation has reached its maximum uses.");
        }

        MatchdayGroupEntity group = requireGroup(invite.getGroupId());
        MatchdayGroupMemberEntity member = memberRepo.findByGroupIdAndUserId(group.getId(), user.id())
                .orElseGet(() -> {
                    MatchdayGroupMemberEntity m = new MatchdayGroupMemberEntity();
                    m.setGroupId(group.getId());
                    m.setUserId(user.id());
                    m.setMemberRole("MEMBER");
                    return m;
                });

        boolean alreadyActive = member.getId() != null && "ACTIVE".equalsIgnoreCase(member.getMembershipStatus());
        if (member.getId() != null && "REMOVED".equalsIgnoreCase(member.getMembershipStatus())) {
            throw new AccessDeniedException("You were removed from this matchday group by the owner.");
        }
        if (!alreadyActive) {
            member.setDisplayName(safeDisplayName(user));
            member.setMembershipStatus("ACTIVE");
            member.setShareSeatLocation(false); // Never share seat automatically on join
            member.setJoinedAt(now);
            member.setLeftAt(null);
            memberRepo.save(member);

            invite.setUseCount(invite.getUseCount() + 1);
            if (invite.getUseCount() >= invite.getMaxUses()) {
                invite.setStatus("EXHAUSTED");
            }
            inviteRepo.save(invite);

            recordAudit(group.getId(), user.id(), "MEMBER_JOINED", user.id(),
                    safeDisplayName(user) + " joined using invite (" + invite.getTokenPrefix() + "...).");
            appendSystemUpdate(group.getId(), user, "SYSTEM",
                    safeDisplayName(user) + " joined the group.");
            notifyMembers(group, user.id(), NotificationCategory.GROUP_INVITE,
                    "New member joined " + group.getName(),
                    safeDisplayName(user) + " joined your matchday group.",
                    "grp-join:" + group.getId() + ":" + user.id() + ":" + now.getEpochSecond());
        }

        return buildDetailDto(group, user, user.id().equals(group.getOwnerUserId()));
    }

    @Override
    @Transactional
    public void leaveGroup(String firebaseUid, UUID groupId) {
        UserProfileDto user = requireUser(firebaseUid);
        MatchdayGroupEntity group = requireGroup(groupId);
        if (user.id().equals(group.getOwnerUserId())) {
            throw new BusinessValidationException("Group owners must transfer or archive the group before leaving.");
        }
        MatchdayGroupMemberEntity member = requireActiveMembership(groupId, user.id());
        clearSharedSeat(member);
        member.setMembershipStatus("LEFT");
        member.setLeftAt(Instant.now());
        memberRepo.save(member);

        recordAudit(groupId, user.id(), "MEMBER_LEFT", user.id(),
                safeDisplayName(user) + " left the group (seat sharing revoked).");
    }

    @Override
    @Transactional
    public void removeMember(String firebaseUid, UUID groupId, UUID targetUserId) {
        UserProfileDto actor = requireUser(firebaseUid);
        MatchdayGroupEntity group = requireGroup(groupId);
        requireOwner(group, actor.id());
        if (actor.id().equals(targetUserId)) {
            throw new BusinessValidationException("Owner cannot remove themselves from the group.");
        }
        MatchdayGroupMemberEntity member = memberRepo.findByGroupIdAndUserId(groupId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("MatchdayGroupMember", targetUserId));
        clearSharedSeat(member);
        member.setMembershipStatus("REMOVED");
        member.setLeftAt(Instant.now());
        memberRepo.save(member);

        recordAudit(groupId, actor.id(), "MEMBER_REMOVED", targetUserId,
                "Owner removed member from group and cleared shared seat data.");
    }

    @Override
    @Transactional
    public GroupMemberDto updateMySeatSharing(String firebaseUid, UUID groupId, UpdateSeatShareRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        MatchdayGroupEntity group = requireGroup(groupId);
        MatchdayGroupMemberEntity member = requireActiveMembership(groupId, user.id());

        if (!Boolean.TRUE.equals(request.shareSeatLocation())) {
            clearSharedSeat(member);
            member = memberRepo.save(member);
            recordAudit(groupId, user.id(), "SEAT_SHARE_UPDATED", user.id(),
                    "Disabled seat-location sharing in group.");
            return toMemberDto(member);
        }

        if (request.ticketId() == null) {
            throw new BusinessValidationException("ticketId is required to share seat location.");
        }
        // Strictly verifies ticket ownership; NEVER copies QR credentials or payment secrets
        CustomerTicketDto ticket = ticketWalletService.getWalletTicketByIdForUser(firebaseUid, request.ticketId());
        if (!group.getStadiumId().equals(ticket.stadiumId())) {
            throw new BusinessValidationException("Selected ticket does not belong to this group's stadium.");
        }
        member.setShareSeatLocation(true);
        member.setSharedTicketId(ticket.id());
        member.setSharedSectionCode(ticket.sectionCode() != null ? ticket.sectionCode() : ticket.sectionLabel());
        member.setSharedRowLabel(ticket.rowCode());
        member.setSharedSeatLabel(ticket.seatLabel());
        member.setSeatProvenance(normalizeProvenance(ticket.spatialProvenanceStatus() != null
                ? ticket.spatialProvenanceStatus()
                : ticket.provenanceStatus()));
        member = memberRepo.save(member);

        recordAudit(groupId, user.id(), "SEAT_SHARE_UPDATED", user.id(),
                "Enabled opt-in seat-location sharing (section/seat label only; no QR secrets exposed).");
        return toMemberDto(member);
    }

    @Override
    @Transactional
    public GroupDetailDto updateMeetingPoint(String firebaseUid, UUID groupId, UpdateMeetingPointRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        MatchdayGroupEntity group = requireGroup(groupId);
        requireOwner(group, user.id());

        group.setMeetingPointLabel(request.meetingPointLabel().trim());
        group.setMeetingPointZone(trimOrNull(request.meetingPointZone()));
        group.setMeetingPointLocalX(finiteOrNull(request.meetingPointLocalX()));
        group.setMeetingPointLocalY(finiteOrNull(request.meetingPointLocalY()));
        group.setMeetingPointLocalZ(finiteOrNull(request.meetingPointLocalZ()));
        group.setMeetingPointProvenance(resolveMeetingProvenance(
                request.meetingPointProvenance(),
                request.meetingPointLocalX(),
                request.meetingPointLocalY(),
                request.meetingPointLocalZ()
        ));
        group.setMeetingTime(request.meetingTime());
        group = groupRepo.save(group);

        String summary = "Meeting point updated to " + group.getMeetingPointLabel()
                + (group.getMeetingPointZone() != null ? " (" + group.getMeetingPointZone() + ")" : "") + ".";
        recordAudit(groupId, user.id(), "MEETING_POINT_UPDATED", null, summary);
        appendSystemUpdate(groupId, user, "MEETING_POINT", summary);
        notifyMembers(group, user.id(), NotificationCategory.MEETING_POINT,
                "Meeting point updated — " + group.getName(),
                summary,
                "grp-mp:" + groupId + ":" + Instant.now().toEpochMilli());

        return buildDetailDto(group, user, true);
    }

    @Override
    @Transactional
    public GroupUpdateDto postUpdate(String firebaseUid, UUID groupId, PostGroupUpdateRequest request) {
        UserProfileDto user = requireUser(firebaseUid);
        MatchdayGroupEntity group = requireGroup(groupId);
        requireActiveMembership(groupId, user.id());

        String type = request.updateType() != null
                ? request.updateType().trim().toUpperCase(Locale.ROOT)
                : "MESSAGE";
        if (!ALLOWED_UPDATE_TYPES.contains(type)) {
            type = "MESSAGE";
        }
        MatchdayGroupUpdateEntity update = new MatchdayGroupUpdateEntity();
        update.setGroupId(groupId);
        update.setAuthorUserId(user.id());
        update.setAuthorDisplayName(safeDisplayName(user));
        update.setUpdateType(type);
        update.setMessage(request.message().trim());
        update = updateRepo.save(update);

        recordAudit(groupId, user.id(), "UPDATE_POSTED", null,
                "Posted " + type + " update to group.");
        notifyMembers(group, user.id(), NotificationCategory.GROUP_UPDATE,
                "Group update — " + group.getName(),
                safeDisplayName(user) + ": " + update.getMessage(),
                "grp-upd:" + update.getId());

        return toUpdateDto(update);
    }

    private GroupDetailDto buildDetailDto(MatchdayGroupEntity group, UserProfileDto viewer, boolean isOwner) {
        List<MatchdayGroupMemberEntity> activeMembers =
                memberRepo.findByGroupIdAndMembershipStatus(group.getId(), "ACTIVE");
        boolean viewerSharing = activeMembers.stream()
                .anyMatch(m -> m.getUserId().equals(viewer.id()) && m.isShareSeatLocation());
        List<GroupInvitationSummaryDto> invitations = isOwner
                ? inviteRepo.findByGroupIdOrderByCreatedAtDesc(group.getId()).stream()
                        .map(GroupServiceImpl::toInviteSummary)
                        .toList()
                : List.of();
        List<GroupUpdateDto> updates = updateRepo.findTop50ByGroupIdOrderByCreatedAtDesc(group.getId()).stream()
                .map(GroupServiceImpl::toUpdateDto)
                .toList();
        List<GroupAuditDto> audits = isOwner
                ? auditRepo.findTop50ByGroupIdOrderByCreatedAtDesc(group.getId()).stream()
                        .map(GroupServiceImpl::toAuditDto)
                        .toList()
                : List.of();

        return new GroupDetailDto(
                toSummaryDto(group, activeMembers.size(), isOwner, viewerSharing),
                activeMembers.stream().map(GroupServiceImpl::toMemberDto).toList(),
                invitations,
                updates,
                audits
        );
    }

    private void notifyMembers(
            MatchdayGroupEntity group, UUID excludeUserId,
            NotificationCategory category, String title, String message, String baseKey
    ) {
        List<MatchdayGroupMemberEntity> active =
                memberRepo.findByGroupIdAndMembershipStatus(group.getId(), "ACTIVE");
        for (MatchdayGroupMemberEntity m : active) {
            if (m.getUserId().equals(excludeUserId)) continue;
            notificationService.publishInApp(new CreateNotificationCommand(
                    m.getUserId(),
                    group.getStadiumId(),
                    group.getMatchId(),
                    group.getId(),
                    category,
                    NotificationSeverity.INFO,
                    title,
                    message,
                    baseKey + ":" + m.getUserId(),
                    "VERIFIED_DATA"
            ));
        }
    }

    private void recordAudit(UUID groupId, UUID actorUserId, String actionType, UUID targetUserId, String summary) {
        MatchdayGroupAuditLogEntity log = new MatchdayGroupAuditLogEntity();
        log.setGroupId(groupId);
        log.setActorUserId(actorUserId);
        log.setActionType(actionType);
        log.setTargetUserId(targetUserId);
        log.setSummary(summary.length() > 400 ? summary.substring(0, 400) : summary);
        auditRepo.save(log);
    }

    private void appendSystemUpdate(UUID groupId, UserProfileDto author, String type, String message) {
        MatchdayGroupUpdateEntity upd = new MatchdayGroupUpdateEntity();
        upd.setGroupId(groupId);
        upd.setAuthorUserId(author.id());
        upd.setAuthorDisplayName(safeDisplayName(author));
        upd.setUpdateType(type);
        upd.setMessage(message);
        updateRepo.save(upd);
    }

    private UserProfileDto requireUser(String firebaseUid) {
        if (firebaseUid == null || firebaseUid.isBlank()) {
            throw new UnauthorizedException("Authentication required.");
        }
        return userPublicService.findByFirebaseUid(firebaseUid.trim())
                .orElseThrow(() -> new UnauthorizedException("Authenticated user profile not found."));
    }

    private MatchdayGroupEntity requireGroup(UUID groupId) {
        return groupRepo.findById(groupId)
                .orElseThrow(() -> new ResourceNotFoundException("MatchdayGroup", groupId));
    }

    private MatchdayGroupMemberEntity requireActiveMembership(UUID groupId, UUID userId) {
        MatchdayGroupMemberEntity member = memberRepo.findByGroupIdAndUserId(groupId, userId)
                .orElseThrow(() -> new AccessDeniedException("You are not an authorized member of this matchday group."));
        if (!"ACTIVE".equalsIgnoreCase(member.getMembershipStatus())) {
            throw new AccessDeniedException("Your membership in this matchday group is no longer active.");
        }
        return member;
    }

    private static void requireOwner(MatchdayGroupEntity group, UUID userId) {
        if (!group.getOwnerUserId().equals(userId)) {
            throw new AccessDeniedException("Only the group owner can perform this action.");
        }
    }

    private static void clearSharedSeat(MatchdayGroupMemberEntity member) {
        member.setShareSeatLocation(false);
        member.setSharedTicketId(null);
        member.setSharedSectionCode(null);
        member.setSharedRowLabel(null);
        member.setSharedSeatLabel(null);
        member.setSeatProvenance("UNAVAILABLE_DATA");
    }

    private static String safeDisplayName(UserProfileDto user) {
        if (user.displayName() != null && !user.displayName().isBlank()) {
            return user.displayName().trim();
        }
        return "StadiumX Fan";
    }

    private static String trimOrNull(String v) {
        return (v == null || v.isBlank()) ? null : v.trim();
    }

    private static Double finiteOrNull(Double v) {
        return (v != null && Double.isFinite(v)) ? v : null;
    }

    private static String normalizeProvenance(String raw) {
        if (raw == null) return "UNAVAILABLE_DATA";
        String u = raw.trim().toUpperCase(Locale.ROOT);
        if (ALLOWED_PROVENANCE.contains(u)) return u;
        if (u.contains("VERIFIED") || u.contains("PUBLISHED")) return "VERIFIED_DATA";
        if (u.contains("ESTIMATED")) return "ESTIMATED_DATA";
        if (u.contains("SIMULATED")) return "SIMULATED_DATA";
        return "UNAVAILABLE_DATA";
    }

    private static String resolveMeetingProvenance(String raw, Double x, Double y, Double z) {
        if (x == null || y == null || z == null) {
            return "UNAVAILABLE_DATA";
        }
        return normalizeProvenance(raw != null ? raw : "ESTIMATED_DATA");
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static GroupSummaryDto toSummaryDto(
            MatchdayGroupEntity g, int activeCount, boolean isOwner, boolean sharingSeat
    ) {
        GroupMeetingPointDto mp = g.getMeetingPointLabel() != null
                ? new GroupMeetingPointDto(
                        g.getMeetingPointLabel(),
                        g.getMeetingPointZone(),
                        g.getMeetingPointLocalX(),
                        g.getMeetingPointLocalY(),
                        g.getMeetingPointLocalZ(),
                        g.getMeetingPointProvenance(),
                        g.getMeetingTime()
                )
                : null;
        return new GroupSummaryDto(
                g.getId(), g.getOwnerUserId(), g.getStadiumId(), g.getMatchId(),
                g.getName(), g.getDescription(), g.getStatus(), activeCount,
                mp, isOwner, sharingSeat, g.getCreatedAt()
        );
    }

    private static GroupMemberDto toMemberDto(MatchdayGroupMemberEntity m) {
        boolean shared = m.isShareSeatLocation();
        return new GroupMemberDto(
                m.getId(),
                m.getUserId(),
                m.getDisplayName() != null ? m.getDisplayName() : "StadiumX Fan",
                m.getMemberRole(),
                m.getMembershipStatus(),
                shared,
                shared ? m.getSharedSectionCode() : null,
                shared ? m.getSharedRowLabel() : null,
                shared ? m.getSharedSeatLabel() : null,
                shared ? m.getSeatProvenance() : "UNAVAILABLE_DATA",
                m.getJoinedAt()
        );
    }

    private static GroupInvitationSummaryDto toInviteSummary(MatchdayGroupInvitationEntity i) {
        return new GroupInvitationSummaryDto(
                i.getId(), i.getTokenPrefix(), i.getStatus(),
                i.getMaxUses(), i.getUseCount(), i.getExpiresAt(),
                i.getRevokedAt(), i.getCreatedAt()
        );
    }

    private static GroupUpdateDto toUpdateDto(MatchdayGroupUpdateEntity u) {
        return new GroupUpdateDto(
                u.getId(), u.getAuthorUserId(),
                u.getAuthorDisplayName() != null ? u.getAuthorDisplayName() : "StadiumX Fan",
                u.getUpdateType(), u.getMessage(), u.getCreatedAt()
        );
    }

    private static GroupAuditDto toAuditDto(MatchdayGroupAuditLogEntity a) {
        return new GroupAuditDto(
                a.getId(), a.getActorUserId(), a.getActionType(),
                a.getTargetUserId(), a.getSummary(), a.getCreatedAt()
        );
    }
}
