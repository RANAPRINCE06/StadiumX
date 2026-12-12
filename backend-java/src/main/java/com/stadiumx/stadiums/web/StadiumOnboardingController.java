package com.stadiumx.stadiums.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.stadiums.api.StadiumOnboardingService;
import com.stadiumx.stadiums.api.dto.CreateOnboardingPackageCommand;
import com.stadiumx.stadiums.api.dto.OnboardingDecisionCommand;
import com.stadiumx.stadiums.api.dto.OnboardingPackageDto;
import com.stadiumx.stadiums.api.dto.OnboardingValidationReportDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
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
@RequestMapping("/api/v1/onboarding")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Stadium Data Onboarding", description = "Controlled multi-entity venue onboarding, dry-run validation, and provenance governance")
public class StadiumOnboardingController {

    private final StadiumOnboardingService onboardingService;

    public StadiumOnboardingController(StadiumOnboardingService onboardingService) {
        this.onboardingService = onboardingService;
    }

    @PostMapping("/packages/preview")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @Operation(summary = "Run non-persistent dry-run validation against an onboarding package")
    public ResponseEntity<ApiResponse<OnboardingValidationReportDto>> previewPackage(
            @Valid @RequestBody CreateOnboardingPackageCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                onboardingService.previewPackage(command, resolveActor(principal))
        ));
    }

    @PostMapping("/packages")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @Operation(summary = "Submit a structured stadium onboarding package into PENDING_VERIFICATION governance")
    public ResponseEntity<ApiResponse<OnboardingPackageDto>> submitPackage(
            @Valid @RequestBody CreateOnboardingPackageCommand command,
            Principal principal
    ) {
        OnboardingPackageDto created = onboardingService.submitPackage(command, resolveActor(principal));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @GetMapping("/stadiums/{stadiumId}/packages")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @Operation(summary = "List onboarding package audit history for a stadium")
    public ResponseEntity<ApiResponse<List<OnboardingPackageDto>>> listPackagesForStadium(
            @PathVariable UUID stadiumId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                onboardingService.listPackagesForStadium(stadiumId)
        ));
    }

    @GetMapping("/packages/{packageId}")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @Operation(summary = "Inspect an onboarding package and its validation issues")
    public ResponseEntity<ApiResponse<OnboardingPackageDto>> getPackage(@PathVariable UUID packageId) {
        return ResponseEntity.ok(ApiResponse.success(onboardingService.getPackage(packageId)));
    }

    @PostMapping("/packages/{packageId}/verify")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @Operation(summary = "Approve technical + real-world verification for a committed onboarding package")
    public ResponseEntity<ApiResponse<OnboardingPackageDto>> verifyPackage(
            @PathVariable UUID packageId,
            @RequestBody(required = false) OnboardingDecisionCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                onboardingService.verifyPackage(packageId, command, resolveActor(principal))
        ));
    }

    @PostMapping("/packages/{packageId}/publish")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @Operation(summary = "Publish a VERIFIED onboarding package to public spatial and official seat endpoints")
    public ResponseEntity<ApiResponse<OnboardingPackageDto>> publishPackage(
            @PathVariable UUID packageId,
            @RequestBody(required = false) OnboardingDecisionCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                onboardingService.publishPackage(packageId, command, resolveActor(principal))
        ));
    }

    @PostMapping("/packages/{packageId}/reject")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @Operation(summary = "Reject an onboarding package and keep its imported records unpublished")
    public ResponseEntity<ApiResponse<OnboardingPackageDto>> rejectPackage(
            @PathVariable UUID packageId,
            @RequestBody OnboardingDecisionCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                onboardingService.rejectPackage(packageId, command, resolveActor(principal))
        ));
    }

    @PostMapping("/packages/{packageId}/withdraw")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @Operation(summary = "Withdraw a verified or published onboarding package from public endpoints")
    public ResponseEntity<ApiResponse<OnboardingPackageDto>> withdrawPackage(
            @PathVariable UUID packageId,
            @RequestBody OnboardingDecisionCommand command,
            Principal principal
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                onboardingService.withdrawPackage(packageId, command, resolveActor(principal))
        ));
    }

    private static String resolveActor(Principal principal) {
        return principal != null && principal.getName() != null && !principal.getName().isBlank()
                ? principal.getName()
                : "unknown-operator";
    }
}
