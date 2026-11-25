package com.stadiumx.identity.internal;

import com.stadiumx.common.exception.UnauthorizedException;
import com.stadiumx.identity.api.FirebaseTokenClaims;
import com.stadiumx.identity.api.FirebaseTokenVerifier;
import com.stadiumx.users.api.UserPublicService;
import com.stadiumx.users.api.dto.UserProfileDto;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class FirebaseAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(FirebaseAuthenticationFilter.class);
    private static final String BEARER_PREFIX = "Bearer ";

    private final FirebaseTokenVerifier tokenVerifier;
    private final UserPublicService userPublicService;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;

    public FirebaseAuthenticationFilter(FirebaseTokenVerifier tokenVerifier,
                                        UserPublicService userPublicService,
                                        RestAuthenticationEntryPoint authenticationEntryPoint) {
        this.tokenVerifier = tokenVerifier;
        this.userPublicService = userPublicService;
        this.authenticationEntryPoint = authenticationEntryPoint;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
            filterChain.doFilter(request, response);
            return;
        }

        String idToken = authHeader.substring(BEARER_PREFIX.length()).trim();

        try {
            FirebaseTokenClaims claims = tokenVerifier.verifyToken(idToken);

            // JIT provision or retrieve user profile and trusted application role from PostgreSQL
            UserProfileDto userProfile = userPublicService.getOrCreateUserFromFirebase(
                    claims.uid(),
                    claims.email(),
                    claims.phoneNumber(),
                    claims.displayName()
            );

            // Never trust role information supplied by the frontend! Roles come strictly from DB.
            SimpleGrantedAuthority authority = new SimpleGrantedAuthority(userProfile.role().toAuthority());

            FirebaseAuthenticationToken authentication = new FirebaseAuthenticationToken(
                    claims.uid(),
                    userProfile,
                    List.of(authority)
            );

            SecurityContextHolder.getContext().setAuthentication(authentication);
            filterChain.doFilter(request, response);
        } catch (UnauthorizedException ex) {
            log.warn("Authentication failed for request {}: {}", request.getRequestURI(), ex.getMessage());
            SecurityContextHolder.clearContext();
            authenticationEntryPoint.commence(request, response, new org.springframework.security.authentication.BadCredentialsException(ex.getMessage()));
        } catch (Exception ex) {
            log.error("Internal error processing authentication token: {}", ex.getMessage(), ex);
            SecurityContextHolder.clearContext();
            authenticationEntryPoint.commence(request, response, new org.springframework.security.authentication.AuthenticationServiceException("Token verification failed", ex));
        }
    }
}
