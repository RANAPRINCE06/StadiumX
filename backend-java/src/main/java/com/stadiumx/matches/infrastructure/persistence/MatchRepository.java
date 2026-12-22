package com.stadiumx.matches.infrastructure.persistence;

import com.stadiumx.matches.infrastructure.persistence.entity.MatchEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MatchRepository extends JpaRepository<MatchEntity, UUID> {

    List<MatchEntity> findAllByOrderByScheduledStartAtAsc();

    Optional<MatchEntity> findByMatchCodeIgnoreCase(String matchCode);

    boolean existsByMatchCodeIgnoreCase(String matchCode);
}
