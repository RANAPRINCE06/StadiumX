package com.stadiumx.identity.internal;

import com.stadiumx.users.api.dto.UserProfileDto;
import java.util.Collection;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;

/**
 * Authentication token representing an authenticated user verified via Firebase.
 */
public class FirebaseAuthenticationToken extends AbstractAuthenticationToken {

    private final String firebaseUid;
    private final UserProfileDto userProfile;

    public FirebaseAuthenticationToken(String firebaseUid,
                                       UserProfileDto userProfile,
                                       Collection<? extends GrantedAuthority> authorities) {
        super(authorities);
        this.firebaseUid = firebaseUid;
        this.userProfile = userProfile;
        setAuthenticated(true);
    }

    @Override
    public Object getCredentials() {
        return null;
    }

    @Override
    public Object getPrincipal() {
        return this.firebaseUid;
    }

    public UserProfileDto getUserProfile() {
        return userProfile;
    }
}
