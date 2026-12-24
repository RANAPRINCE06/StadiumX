package com.stadiumx.groups.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.groups.api.GroupPublicService;
import com.stadiumx.groups.api.dto.GroupDtos.CreateGroupRequest;
import com.stadiumx.groups.api.dto.GroupDtos.CreateInviteRequest;
import com.stadiumx.groups.api.dto.GroupDtos.CreatedGroupInvitationDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupDetailDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupMemberDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupSummaryDto;
import com.stadiumx.groups.api.dto.GroupDtos.GroupUpdateDto;
import com.stadiumx.groups.api.dto.GroupDtos.JoinGroupByTokenRequest;
import com.stadiumx.groups.api.dto.GroupDtos.PostGroupUpdateRequest;
import com.stadiumx.groups.api.dto.GroupDtos.UpdateMeetingPointRequest;
import com.stadiumx.groups.api.dto.GroupDtos.UpdateSeatShareRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/fan/groups")
@Tag(name = "Matchday Groups", description = "Secure fan group coordination with hashed invitations, opt-in seat sharing, meeting points, and audit trails")
@SecurityRequirement(name = "FirebaseBearerAuth")
public class MatchdayGroupController {

    private final GroupPublicService groupService;

    public MatchdayGroupController(GroupPublicService groupService) {
        this.groupService = groupService;
    }

    @GetMapping
    @Operation(summary = "List active matchday groups belonging to the authenticated user")
    public ResponseEntity<ApiResponse<List<GroupSummaryDto>>> listGroups(
            Principal principal,
            @RequestParam(required = false) UUID stadiumId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                groupService.listGroupsForUser(principal.getName(), stadiumId)
        ));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<GroupDetailDto>> createGroup(
            Principal principal,
            @Valid @RequestBody CreateGroupRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(groupService.createGroup(principal.getName(), request)));
    }

    @GetMapping("/{groupId}")
    public ResponseEntity<ApiResponse<GroupDetailDto>> getGroupDetail(
            Principal principal,
            @PathVariable UUID groupId
    ) {
        return ResponseEntity.ok(ApiResponse.success(groupService.getGroupDetail(principal.getName(), groupId)));
    }

    @PostMapping("/{groupId}/invitations")
    public ResponseEntity<ApiResponse<CreatedGroupInvitationDto>> createInvitation(
            Principal principal,
            @PathVariable UUID groupId,
            @Valid @RequestBody(required = false) CreateInviteRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                groupService.createInvitation(principal.getName(), groupId, request)
        ));
    }

    @PostMapping("/{groupId}/invitations/{invitationId}/revoke")
    public ResponseEntity<ApiResponse<Void>> revokeInvitation(
            Principal principal,
            @PathVariable UUID groupId,
            @PathVariable UUID invitationId
    ) {
        groupService.revokeInvitation(principal.getName(), groupId, invitationId);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @PostMapping("/join")
    @Operation(summary = "Join a matchday group using a secure one-time invitation token")
    public ResponseEntity<ApiResponse<GroupDetailDto>> joinByToken(
            Principal principal,
            @Valid @RequestBody JoinGroupByTokenRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(groupService.joinByInvitationToken(principal.getName(), request)));
    }

    @PostMapping("/{groupId}/leave")
    public ResponseEntity<ApiResponse<Void>> leaveGroup(Principal principal, @PathVariable UUID groupId) {
        groupService.leaveGroup(principal.getName(), groupId);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @DeleteMapping("/{groupId}/members/{targetUserId}")
    public ResponseEntity<ApiResponse<Void>> removeMember(
            Principal principal,
            @PathVariable UUID groupId,
            @PathVariable UUID targetUserId
    ) {
        groupService.removeMember(principal.getName(), groupId, targetUserId);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @PutMapping("/{groupId}/seat-sharing")
    public ResponseEntity<ApiResponse<GroupMemberDto>> updateMySeatSharing(
            Principal principal,
            @PathVariable UUID groupId,
            @Valid @RequestBody UpdateSeatShareRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                groupService.updateMySeatSharing(principal.getName(), groupId, request)
        ));
    }

    @PutMapping("/{groupId}/meeting-point")
    public ResponseEntity<ApiResponse<GroupDetailDto>> updateMeetingPoint(
            Principal principal,
            @PathVariable UUID groupId,
            @Valid @RequestBody UpdateMeetingPointRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                groupService.updateMeetingPoint(principal.getName(), groupId, request)
        ));
    }

    @PostMapping("/{groupId}/updates")
    public ResponseEntity<ApiResponse<GroupUpdateDto>> postUpdate(
            Principal principal,
            @PathVariable UUID groupId,
            @Valid @RequestBody PostGroupUpdateRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                groupService.postUpdate(principal.getName(), groupId, request)
        ));
    }
}
