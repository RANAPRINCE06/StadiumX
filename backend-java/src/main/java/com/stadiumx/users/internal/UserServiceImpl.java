package com.stadiumx.users.internal;

import com.stadiumx.common.exception.ResourceNotFoundException;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserServiceImpl implements UserPublicService {

    private static final Logger log = LoggerFactory.getLogger(UserServiceImpl.class);

    private final UserRepository userRepository;

    public UserServiceImpl(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    @Transactional
    public UserProfileDto getOrCreateUserFromFirebase(String firebaseUid, String email, String phoneNumber, String displayName) {
        Optional<UserEntity> existing = userRepository.findByFirebaseUid(firebaseUid);
        if (existing.isPresent()) {
            return toDto(existing.get());
        }

        String safeDisplayName = (displayName != null && !displayName.isBlank())
                ? displayName
                : (email != null && !email.isBlank()) ? email.split("@")[0] : "Cricket Fan";

        UserEntity newUser = new UserEntity(firebaseUid, email, phoneNumber, safeDisplayName, UserRole.FAN);

        try {
            UserEntity saved = userRepository.saveAndFlush(newUser);
            log.info("Provisioned new JIT user: id={}, firebaseUid={}, role={}", saved.getId(), firebaseUid, saved.getRole());
            return toDto(saved);
        } catch (DataIntegrityViolationException e) {
            // Concurrent race condition handled gracefully
            log.warn("Concurrent provisioning detected for firebaseUid={}. Retrying fetch.", firebaseUid);
            return userRepository.findByFirebaseUid(firebaseUid)
                    .map(this::toDto)
                    .orElseThrow(() -> new IllegalStateException("Failed to resolve user following concurrent creation", e));
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<UserProfileDto> findByFirebaseUid(String firebaseUid) {
        return userRepository.findByFirebaseUid(firebaseUid).map(this::toDto);
    }

    @Override
    @Transactional(readOnly = true)
    public UserProfileDto getById(UUID userId) {
        return userRepository.findById(userId)
                .map(this::toDto)
                .orElseThrow(() -> new ResourceNotFoundException("User", userId));
    }

    private UserProfileDto toDto(UserEntity entity) {
        return new UserProfileDto(
                entity.getId(),
                entity.getFirebaseUid(),
                entity.getEmail(),
                entity.getPhoneNumber(),
                entity.getDisplayName(),
                entity.getRole(),
                entity.getStatus(),
                entity.getCreatedAt()
        );
    }
}
