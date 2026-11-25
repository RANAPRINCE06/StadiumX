package com.stadiumx.users;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.stadiumx.users.api.dto.UserProfileDto;
import com.stadiumx.users.api.dto.UserRole;
import com.stadiumx.users.infrastructure.persistence.UserRepository;
import com.stadiumx.users.infrastructure.persistence.entity.UserEntity;
import com.stadiumx.users.internal.UserServiceImpl;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class UserServiceImplTest {

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private UserServiceImpl userService;

    @Test
    void shouldReturnExistingUserWhenPresent() {
        String uid = "fb_fan_001";
        UserEntity existing = new UserEntity(uid, "fan@test.com", null, "Existing Fan", UserRole.FAN);
        existing.setId(UUID.randomUUID());

        when(userRepository.findByFirebaseUid(uid)).thenReturn(Optional.of(existing));

        UserProfileDto result = userService.getOrCreateUserFromFirebase(uid, "fan@test.com", null, "Existing Fan");

        assertNotNull(result);
        assertEquals(uid, result.firebaseUid());
        assertEquals(UserRole.FAN, result.role());
    }

    @Test
    void shouldProvisionNewFanWhenUserNotFound() {
        String uid = "fb_fan_new";
        when(userRepository.findByFirebaseUid(uid)).thenReturn(Optional.empty());

        UserEntity saved = new UserEntity(uid, "new@test.com", "+919999999999", "New Fan", UserRole.FAN);
        saved.setId(UUID.randomUUID());

        when(userRepository.saveAndFlush(any(UserEntity.class))).thenReturn(saved);

        UserProfileDto result = userService.getOrCreateUserFromFirebase(uid, "new@test.com", "+919999999999", "New Fan");

        assertNotNull(result);
        assertEquals(uid, result.firebaseUid());
        assertEquals(UserRole.FAN, result.role());
        verify(userRepository).saveAndFlush(any(UserEntity.class));
    }
}
