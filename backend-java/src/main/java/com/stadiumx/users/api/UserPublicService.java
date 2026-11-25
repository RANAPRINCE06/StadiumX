package com.stadiumx.users.api;

import com.stadiumx.users.api.dto.UserProfileDto;
import java.util.Optional;
import java.util.UUID;

/**
 * Public service interface for the Users module.
 * Other modules must exclusively use this interface to query or provision user profiles.
 */
public interface UserPublicService {

    UserProfileDto getOrCreateUserFromFirebase(String firebaseUid, String email, String phoneNumber, String displayName);

    Optional<UserProfileDto> findByFirebaseUid(String firebaseUid);

    UserProfileDto getById(UUID userId);
}
