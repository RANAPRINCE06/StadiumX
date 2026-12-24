package com.stadiumx.groups.infrastructure.persistence.entity;

import com.stadiumx.common.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "matchday_group_members")
public class MatchdayGroupMemberEntity extends BaseEntity {

    @Column(name = "group_id", nullable = false)
    private UUID groupId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "display_name", length = 120)
    private String displayName;

    @Column(name = "member_role", nullable = false, length = 24)
    private String memberRole = "MEMBER";

    @Column(name = "membership_status", nullable = false, length = 24)
    private String membershipStatus = "ACTIVE";

    @Column(name = "share_seat_location", nullable = false)
    private boolean shareSeatLocation = false;

    @Column(name = "shared_ticket_id")
    private UUID sharedTicketId;

    @Column(name = "shared_section_code", length = 64)
    private String sharedSectionCode;

    @Column(name = "shared_row_label", length = 32)
    private String sharedRowLabel;

    @Column(name = "shared_seat_label", length = 64)
    private String sharedSeatLabel;

    @Column(name = "seat_provenance", nullable = false, length = 32)
    private String seatProvenance = "UNAVAILABLE_DATA";

    @Column(name = "joined_at", nullable = false)
    private Instant joinedAt = Instant.now();

    @Column(name = "left_at")
    private Instant leftAt;

    public UUID getGroupId() { return groupId; }
    public void setGroupId(UUID groupId) { this.groupId = groupId; }
    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }
    public String getDisplayName() { return displayName; }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getMemberRole() { return memberRole; }
    public void setMemberRole(String memberRole) { this.memberRole = memberRole; }
    public String getMembershipStatus() { return membershipStatus; }
    public void setMembershipStatus(String membershipStatus) { this.membershipStatus = membershipStatus; }
    public boolean isShareSeatLocation() { return shareSeatLocation; }
    public void setShareSeatLocation(boolean shareSeatLocation) { this.shareSeatLocation = shareSeatLocation; }
    public UUID getSharedTicketId() { return sharedTicketId; }
    public void setSharedTicketId(UUID sharedTicketId) { this.sharedTicketId = sharedTicketId; }
    public String getSharedSectionCode() { return sharedSectionCode; }
    public void setSharedSectionCode(String sharedSectionCode) { this.sharedSectionCode = sharedSectionCode; }
    public String getSharedRowLabel() { return sharedRowLabel; }
    public void setSharedRowLabel(String sharedRowLabel) { this.sharedRowLabel = sharedRowLabel; }
    public String getSharedSeatLabel() { return sharedSeatLabel; }
    public void setSharedSeatLabel(String sharedSeatLabel) { this.sharedSeatLabel = sharedSeatLabel; }
    public String getSeatProvenance() { return seatProvenance; }
    public void setSeatProvenance(String seatProvenance) { this.seatProvenance = seatProvenance; }
    public Instant getJoinedAt() { return joinedAt; }
    public void setJoinedAt(Instant joinedAt) { this.joinedAt = joinedAt; }
    public Instant getLeftAt() { return leftAt; }
    public void setLeftAt(Instant leftAt) { this.leftAt = leftAt; }
}
