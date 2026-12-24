package com.stadiumx.groups.infrastructure.persistence;

import com.stadiumx.groups.infrastructure.persistence.entity.MatchdayGroupAuditLogEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchdayGroupAuditLogRepository extends JpaRepository<MatchdayGroupAuditLogEntity, UUID> {

    List<MatchdayGroupAuditLogEntity> findTop50ByGroupIdOrderByCreatedAtDesc(UUID groupId);
}
