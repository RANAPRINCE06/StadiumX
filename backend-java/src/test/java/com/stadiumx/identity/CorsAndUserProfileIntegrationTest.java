package com.stadiumx.identity;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CorsAndUserProfileIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @ParameterizedTest
    @ValueSource(strings = {
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://localhost:5173",
            "https://stadium-x-phi.vercel.app"
    })
    @DisplayName("CORS preflight permits configured dev and production origins with approved headers")
    void corsAllowsConfiguredOrigins(String origin) throws Exception {
        mockMvc.perform(options("/api/v1/users/me")
                        .header("Origin", origin)
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Authorization, Content-Type, X-Correlation-Id"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", origin))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"))
                .andExpect(header().string("Access-Control-Allow-Headers", containsString("Authorization")));
    }

    @Test
    @DisplayName("CORS preflight rejects untrusted origins")
    void corsRejectsUntrustedOrigin() throws Exception {
        mockMvc.perform(options("/api/v1/users/me")
                        .header("Origin", "https://untrusted.example.com")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    @DisplayName("GET /api/v1/users/me returns authoritative database role and ignores spoofed headers")
    void currentUserProfileReturnsAuthoritativeRole() throws Exception {
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Origin", "http://127.0.0.1:3000")
                        .header("Authorization", "Bearer mock-token:uid-sync-test")
                        .header("X-User-Role", "COMMAND_ADMIN"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://127.0.0.1:3000"))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.firebaseUid").value("uid-sync-test"))
                .andExpect(jsonPath("$.data.role").value("FAN"));
    }
}
