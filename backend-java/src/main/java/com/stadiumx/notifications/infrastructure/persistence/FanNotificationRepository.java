package com.stadiumx.notifications.infrastructure.persistence;

import com.stadiumx.notifications.infrastructure.persistence.entity.FanNotificationEntity;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface FanNotificationRepository extends JpaRepository<FanNotificationEntity, UUID> {

    Optional<FanNotificationEntity> findByIdempotencyKey(String idempotencyKey);

    Optional<FanNotificationEntity> findByIdAndUserId(UUID id, UUID userId);

    Page<FanNotificationEntity> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);

    Page<FanNotificationEntity> findByUserIdAndReadAtIsNullOrderByCreatedAtDesc(UUID userId, Pageable pageable);

    long countByUserIdAndReadAtIsNull(UUID userId);

    @Modifying
    @Query("update FanNotificationEntity n set n.readAt = :now where n.userId = :userId and n.readAt is null")
    int markAllReadByUserId(@Param("userId") UUID userId, @Param("now") Instant now);
}
