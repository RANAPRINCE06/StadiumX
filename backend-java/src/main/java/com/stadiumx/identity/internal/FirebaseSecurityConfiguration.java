package com.stadiumx.identity.internal;

import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class FirebaseSecurityConfiguration {

    private final FirebaseAuthenticationFilter firebaseAuthenticationFilter;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;
    private final RestAccessDeniedHandler accessDeniedHandler;

    @Value("${stadiumx.security.cors.allowed-origins:http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,https://stadium-x-phi.vercel.app}")
    private String allowedOrigins;

    public FirebaseSecurityConfiguration(FirebaseAuthenticationFilter firebaseAuthenticationFilter,
                                         RestAuthenticationEntryPoint authenticationEntryPoint,
                                         RestAccessDeniedHandler accessDeniedHandler) {
        this.firebaseAuthenticationFilter = firebaseAuthenticationFilter;
        this.authenticationEntryPoint = authenticationEntryPoint;
        this.accessDeniedHandler = accessDeniedHandler;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler)
                )
                .authorizeHttpRequests(auth -> auth
                        // Public OpenAPI & Documentation
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        // Public Actuator Health
                        .requestMatchers("/actuator/health/**", "/actuator/info").permitAll()
                        // Cached route retrieval & privileged navigation routes must be authenticated BEFORE wildcard /stadiums/**
                        .requestMatchers(HttpMethod.GET, "/api/v1/stadiums/*/navigation/routes/**").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/v1/stadiums/*/navigation/routes/preview").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        // Public Production Route Calculation Endpoint (privileged modes & simulation guarded in service/controller)
                        .requestMatchers(HttpMethod.POST, "/api/v1/stadiums/*/navigation/routes").permitAll()
                        // 3D Digital Twin Model Manifest Discovery & Lifecycle Endpoints (must precede wildcard GET /api/v1/stadiums/**)
                        .requestMatchers(HttpMethod.GET, "/api/v1/stadiums/*/3d-models/published", "/api/v1/stadiums/*/3d-models/published/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/stadiums/*/3d-models/**").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/stadiums/*/3d-models/*/verify", "/api/v1/stadiums/*/3d-models/*/publish", "/api/v1/stadiums/*/3d-models/*/reject", "/api/v1/stadiums/*/3d-models/*/withdraw").hasRole("COMMAND_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/stadiums/*/3d-models", "/api/v1/stadiums/*/3d-models/**").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/stadiums/*/3d-models/**").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        // Public Stadium Catalog Endpoints
                        .requestMatchers(HttpMethod.GET, "/api/v1/stadiums/**").permitAll()
                        // Public Match Center Endpoints
                        .requestMatchers(HttpMethod.GET, "/api/v1/matches", "/api/v1/matches/**").permitAll()
                        // Public Ticketing Readiness & Published Official Seats
                        .requestMatchers(HttpMethod.GET, "/api/v1/ticketing/stadiums/*/readiness").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/ticketing/stadiums/*/seats").permitAll()
                        // Customer Ticket Wallet & Authenticated Checkout (strictly owner-authenticated)
                        .requestMatchers("/api/v1/ticketing/wallet/**").authenticated()
                        .requestMatchers("/api/v1/ticketing/checkouts/**").authenticated()
                        // Phase 10 Intelligent Fan Experience, Groups, Notifications & Preferences (owner/member-authenticated)
                        .requestMatchers("/api/v1/fan/**").authenticated()
                        // Signed Stripe Payment Webhooks & public client payment config
                        .requestMatchers(HttpMethod.GET, "/api/v1/ticketing/payments/config").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/ticketing/payments/webhook").permitAll()
                        // Public General API Endpoints
                        .requestMatchers("/api/v1/public/**").permitAll()
                        // Role-guarded paths
                        .requestMatchers("/api/v1/admin/**").hasRole("COMMAND_ADMIN")
                        .requestMatchers("/api/v1/analytics/**").hasAnyRole("STAFF", "INCIDENT_RESPONDER", "COMMAND_ADMIN")
                        .requestMatchers("/api/v1/operations/**").hasAnyRole("STAFF", "INCIDENT_RESPONDER", "COMMAND_ADMIN")
                        .requestMatchers("/api/v1/staff/**").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        .requestMatchers("/api/v1/onboarding/**").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        .requestMatchers("/api/v1/ticketing/gate/**").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        .requestMatchers("/api/v1/ticketing/providers/**").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        .requestMatchers("/api/v1/ticketing/stadiums/*/seats/all").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        .requestMatchers("/api/v1/ticketing/stadiums/*/readiness/operator").hasAnyRole("STAFF", "COMMAND_ADMIN")
                        // All other APIs require authentication
                        .anyRequest().authenticated()
                )
                .addFilterBefore(firebaseAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .toList();
        config.setAllowedOrigins(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Correlation-Id", "X-Requested-With"));
        config.setExposedHeaders(List.of("X-Correlation-Id"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
