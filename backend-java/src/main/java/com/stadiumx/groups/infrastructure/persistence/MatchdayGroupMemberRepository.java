package com.stadiumx.groups.infrastructure.persistence;

import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupMemberEntity;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchdayGroupMemberRepository extends JpaRepository<MatchdayGroupMemberEntity, UUID> {

    List<MatchdayGroupMemberEntity> findByUserIdAndMembershipStatus(UUID userId, String membershipStatus);

    List<MatchdayGroupMemberEntity> findByGroupIdOrderByJoinedAtAsc(UUID groupId);

    List<MatchdayGroupMemberEntity> findByGroupIdAndMembershipStatus(UUID groupId, String membershipStatus);

    List<MatchdayGroupMemberEntity> findByGroupIdInAndMembershipStatus(Collection<UUID> groupIds, String membershipStatus);

    Optional<MatchdayGroupMemberEntity> findByGroupIdAndUserId(UUID groupId, UUID userId);

    long countByGroupIdAndMembershipStatus(UUID groupId, String membershipStatus);
}
