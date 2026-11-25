package com.stadiumx.users.api.dto;

import java.time.Instant;
import java.util.UUID;

public record UserProfileDto(
        UUID id,
        String firebaseUid,
        String email,
        String phoneNumber,
        String displayName,
        UserRole role,
        UserStatus status,
        Instant createdAt
) {
}
