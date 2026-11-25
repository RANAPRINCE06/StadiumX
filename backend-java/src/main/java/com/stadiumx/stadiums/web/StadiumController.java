package com.stadiumx.stadiums.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.stadiums.api.StadiumPublicService;
import com.stadiumx.stadiums.api.dto.CreateStadiumCommand;
import com.stadiumx.stadiums.api.dto.StadiumDto;
import com.stadiumx.stadiums.api.dto.StadiumLevelDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/stadiums")
@Tag(name = "Stadiums", description = "Stadium catalog and 3D digital twin structural levels")
public class StadiumController {

    private final StadiumPublicService stadiumPublicService;

    public StadiumController(StadiumPublicService stadiumPublicService) {
        this.stadiumPublicService = stadiumPublicService;
    }

    @GetMapping
    @Operation(summary = "List all registered cricket stadiums")
    public ResponseEntity<ApiResponse<List<StadiumDto>>> getAllStadiums() {
        List<StadiumDto> stadiums = stadiumPublicService.getAllStadiums();
        return ResponseEntity.ok(ApiResponse.success(stadiums));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get stadium by UUID")
    public ResponseEntity<ApiResponse<StadiumDto>> getStadiumById(@PathVariable UUID id) {
        StadiumDto stadium = stadiumPublicService.getStadiumById(id);
        return ResponseEntity.ok(ApiResponse.success(stadium));
    }

    @GetMapping("/code/{code}")
    @Operation(summary = "Get stadium by unique code")
    public ResponseEntity<ApiResponse<StadiumDto>> getStadiumByCode(@PathVariable String code) {
        StadiumDto stadium = stadiumPublicService.getStadiumByCode(code);
        return ResponseEntity.ok(ApiResponse.success(stadium));
    }

    @GetMapping("/{id}/levels")
    @Operation(summary = "Get structural vertical levels for a stadium")
    public ResponseEntity<ApiResponse<List<StadiumLevelDto>>> getStadiumLevels(@PathVariable UUID id) {
        List<StadiumLevelDto> levels = stadiumPublicService.getLevelsByStadiumId(id);
        return ResponseEntity.ok(ApiResponse.success(levels));
    }

    @PostMapping
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @Operation(summary = "Register a new stadium (Admin Only)", security = @SecurityRequirement(name = "FirebaseBearerAuth"))
    public ResponseEntity<ApiResponse<StadiumDto>> createStadium(@Valid @RequestBody CreateStadiumCommand command) {
        StadiumDto created = stadiumPublicService.createStadium(command);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }
}
