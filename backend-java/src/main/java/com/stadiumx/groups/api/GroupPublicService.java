package com.stadiumx.groups.api;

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
import java.util.List;
import java.util.UUID;

public interface GroupPublicService {

    List<GroupSummaryDto> listGroupsForUser(String firebaseUid, UUID stadiumId);

    GroupDetailDto createGroup(String firebaseUid, CreateGroupRequest request);

    GroupDetailDto getGroupDetail(String firebaseUid, UUID groupId);

    CreatedGroupInvitationDto createInvitation(String firebaseUid, UUID groupId, CreateInviteRequest request);

    void revokeInvitation(String firebaseUid, UUID groupId, UUID invitationId);

    GroupDetailDto joinByInvitationToken(String firebaseUid, JoinGroupByTokenRequest request);

    void leaveGroup(String firebaseUid, UUID groupId);

    void removeMember(String firebaseUid, UUID groupId, UUID targetUserId);

    GroupMemberDto updateMySeatSharing(String firebaseUid, UUID groupId, UpdateSeatShareRequest request);

    GroupDetailDto updateMeetingPoint(String firebaseUid, UUID groupId, UpdateMeetingPointRequest request);

    GroupUpdateDto postUpdate(String firebaseUid, UUID groupId, PostGroupUpdateRequest request);
}
