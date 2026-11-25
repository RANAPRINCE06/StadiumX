package com.stadiumx.users.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.security.Principal;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users")
@Tag(name = "Users", description = "User profile and identity operations")
public class UserController {

    private final UserPublicService userPublicService;

    public UserController(UserPublicService userPublicService) {
        this.userPublicService = userPublicService;
    }

    @GetMapping("/me")
    @Operation(summary = "Get current authenticated user profile", security = @SecurityRequirement(name = "FirebaseBearerAuth"))
    public ResponseEntity<ApiResponse<UserProfileDto>> getCurrentUserProfile(Principal principal) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        String firebaseUid = principal.getName();
        UserProfileDto profile = userPublicService.findByFirebaseUid(firebaseUid)
                .orElseThrow(() -> new IllegalStateException("Authenticated user record missing from persistent store"));
        return ResponseEntity.ok(ApiResponse.success(profile));
    }
}
