package com.stadiumx.groups.infrastructure.persistence;

import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupInvitationEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchdayGroupInvitationRepository extends JpaRepository<MatchdayGroupInvitationEntity, UUID> {

    Optional<MatchdayGroupInvitationEntity> findByTokenHash(String tokenHash);

    Optional<MatchdayGroupInvitationEntity> findByIdAndGroupId(UUID id, UUID groupId);

    List<MatchdayGroupInvitationEntity> findByGroupIdOrderByCreatedAtDesc(UUID groupId);
}
