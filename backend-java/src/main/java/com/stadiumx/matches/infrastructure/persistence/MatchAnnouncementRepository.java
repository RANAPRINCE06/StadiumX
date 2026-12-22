package com.stadiumx.matches.infrastructure.persistence;

import com.stadiumx.matches.infrastructure.persistence.entity.MatchAnnouncementEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchAnnouncementRepository extends JpaRepository<MatchAnnouncementEntity, UUID> {

    List<MatchAnnouncementEntity> findByMatchIdAndActiveTrueOrderByCreatedAtDesc(UUID matchId);
}
