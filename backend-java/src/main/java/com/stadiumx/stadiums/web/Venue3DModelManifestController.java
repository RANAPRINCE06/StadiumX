package com.stadiumx.stadiums.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.stadiums.api.Venue3DModelManifestService;
import com.stadiumx.stadiums.api.dto.ModelStatusTransitionCommand;
import com.stadiumx.stadiums.api.dto.RegisterVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.UpdateVenue3DModelCommand;
import com.stadiumx.stadiums.api.dto.Venue3DModelAssetDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelManifestDto;
import com.stadiumx.stadiums.api.dto.Venue3DModelValidationResultDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.core.io.AbstractResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRange;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/stadiums/{stadiumId}/3d-models")
@Tag(name = "3D Digital Twin Manifests", description = "Provenance-governed 3D Digital Twin asset manifest discovery and lifecycle management")
public class Venue3DModelManifestController {

    private final Venue3DModelManifestService manifestService;

    public Venue3DModelManifestController(Venue3DModelManifestService manifestService) {
        this.manifestService = manifestService;
    }

    @GetMapping("/published")
    @Operation(summary = "Discover the active VERIFIED/PUBLISHED 3D model manifest for a stadium")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> getPublishedModel(
            @PathVariable UUID stadiumId,
            @RequestParam(required = false) UUID levelId
    ) {
        Venue3DModelManifestDto manifest = manifestService.getPublishedModelForStadium(stadiumId, levelId);
        return ResponseEntity.ok(ApiResponse.success(manifest));
    }

    @GetMapping("/published/versions/{version}")
    @Operation(summary = "Retrieve a specific published/verified 3D model manifest version")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> getPublishedModelVersion(
            @PathVariable UUID stadiumId,
            @PathVariable String version
    ) {
        Venue3DModelManifestDto manifest = manifestService.getPublishedModelVersion(stadiumId, version);
        return ResponseEntity.ok(ApiResponse.success(manifest));
    }

    @GetMapping("/published/levels/{levelId}")
    @Operation(summary = "Retrieve the active published/verified 3D model manifest supporting a specific stadium level")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> getPublishedModelForLevel(
            @PathVariable UUID stadiumId,
            @PathVariable UUID levelId
    ) {
        Venue3DModelManifestDto manifest = manifestService.getPublishedModelForLevel(stadiumId, levelId);
        return ResponseEntity.ok(ApiResponse.success(manifest));
    }

    @GetMapping("/history")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Retrieve full 3D model manifest version history for authorized venue operators")
    public ResponseEntity<ApiResponse<List<Venue3DModelManifestDto>>> getModelHistory(
            @PathVariable UUID stadiumId
    ) {
        List<Venue3DModelManifestDto> history = manifestService.getModelHistory(stadiumId);
        return ResponseEntity.ok(ApiResponse.success(history));
    }

    @GetMapping("/{modelId}")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Retrieve a specific 3D model manifest record regardless of lifecycle status")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> getModelById(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId
    ) {
        Venue3DModelManifestDto manifest = manifestService.getModelById(stadiumId, modelId);
        return ResponseEntity.ok(ApiResponse.success(manifest));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Register a new draft/non-public 3D model asset reference")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> registerDraftModel(
            @PathVariable UUID stadiumId,
            @Valid @RequestBody RegisterVenue3DModelCommand command,
            Principal principal
    ) {
        String actor = principal != null ? principal.getName() : "OPERATOR_SYSTEM";
        Venue3DModelManifestDto created = manifestService.registerDraftModel(stadiumId, command, actor);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @PutMapping("/{modelId}")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Update draft 3D model manifest metadata")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> updateDraftModel(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId,
            @Valid @RequestBody UpdateVenue3DModelCommand command,
            Principal principal
    ) {
        String actor = principal != null ? principal.getName() : "OPERATOR_SYSTEM";
        Venue3DModelManifestDto updated = manifestService.updateDraftModel(stadiumId, modelId, command, actor);
        return ResponseEntity.ok(ApiResponse.success(updated));
    }

    @PostMapping("/{modelId}/validate")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Validate 3D model manifest technical metadata without promoting provenance")
    public ResponseEntity<ApiResponse<Venue3DModelValidationResultDto>> validateModelMetadata(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId,
            Principal principal
    ) {
        String actor = principal != null ? principal.getName() : "OPERATOR_SYSTEM";
        Venue3DModelValidationResultDto result = manifestService.validateModelMetadata(stadiumId, modelId, actor);
        return ResponseEntity.ok(ApiResponse.success(result));
    }

    @PostMapping("/{modelId}/verify")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Mark a validated 3D model manifest as VERIFIED (COMMAND_ADMIN only)")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> verifyModel(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId,
            @Valid @RequestBody(required = false) ModelStatusTransitionCommand command,
            Principal principal
    ) {
        String actor = principal != null ? principal.getName() : "ADMIN_SYSTEM";
        String notes = command != null ? command.reason() : null;
        Venue3DModelManifestDto verified = manifestService.verifyModel(stadiumId, modelId, notes, actor);
        return ResponseEntity.ok(ApiResponse.success(verified));
    }

    @PostMapping("/{modelId}/publish")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Publish a VERIFIED 3D model manifest as the active public venue asset (COMMAND_ADMIN only)")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> publishModel(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId,
            Principal principal
    ) {
        String actor = principal != null ? principal.getName() : "ADMIN_SYSTEM";
        Venue3DModelManifestDto published = manifestService.publishModel(stadiumId, modelId, actor);
        return ResponseEntity.ok(ApiResponse.success(published));
    }

    @PostMapping("/{modelId}/reject")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Reject a candidate 3D model manifest with an explicit audit reason (COMMAND_ADMIN only)")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> rejectModel(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId,
            @Valid @RequestBody ModelStatusTransitionCommand command,
            Principal principal
    ) {
        String actor = principal != null ? principal.getName() : "ADMIN_SYSTEM";
        Venue3DModelManifestDto rejected = manifestService.rejectModel(stadiumId, modelId, command.reason(), actor);
        return ResponseEntity.ok(ApiResponse.success(rejected));
    }

    @PostMapping("/{modelId}/withdraw")
    @PreAuthorize("hasRole('COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Withdraw a published/verified 3D model manifest from public visibility (COMMAND_ADMIN only)")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> withdrawModel(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId,
            @Valid @RequestBody ModelStatusTransitionCommand command,
            Principal principal
    ) {
        String actor = principal != null ? principal.getName() : "ADMIN_SYSTEM";
        Venue3DModelManifestDto withdrawn = manifestService.withdrawModel(stadiumId, modelId, command.reason(), actor);
        return ResponseEntity.ok(ApiResponse.success(withdrawn));
    }

    @PostMapping(value = "/{modelId}/asset", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Upload and attach a validated GLB/GLTF binary to an eligible DRAFT manifest")
    public ResponseEntity<ApiResponse<Venue3DModelManifestDto>> uploadDraftAsset(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(defaultValue = "false") boolean replace,
            Principal principal
    ) {
        String actor = principal != null ? principal.getName() : "OPERATOR_SYSTEM";
        Venue3DModelManifestDto updated = manifestService.uploadAssetForDraft(stadiumId, modelId, file, replace, actor);
        return ResponseEntity.ok(ApiResponse.success(updated));
    }

    @GetMapping("/{modelId}/asset-metadata")
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Inspect stored asset metadata attached to a 3D model manifest")
    public ResponseEntity<ApiResponse<Venue3DModelAssetDto>> getAssetMetadata(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId
    ) {
        Venue3DModelAssetDto metadata = manifestService.getAssetMetadataForModel(stadiumId, modelId);
        return ResponseEntity.ok(ApiResponse.success(metadata));
    }

    @GetMapping({"/published/asset", "/published/asset.glb", "/published/asset.gltf"})
    @Operation(summary = "Stream the active published/verified 3D Digital Twin asset binary (supports HTTP Range)")
    public ResponseEntity<?> streamPublishedActiveAsset(
            @PathVariable UUID stadiumId,
            @RequestHeader HttpHeaders headers
    ) {
        Venue3DModelManifestService.Venue3DAssetDeliveryResource delivery =
                manifestService.loadPublishedActiveAsset(stadiumId);
        return buildAssetStreamingResponse(delivery, headers);
    }

    @GetMapping({
            "/published/versions/{version}/asset",
            "/published/versions/{version}/asset.glb",
            "/published/versions/{version}/asset.gltf"
    })
    @Operation(summary = "Stream a specific published/verified 3D Digital Twin version binary (supports HTTP Range)")
    public ResponseEntity<?> streamPublishedVersionAsset(
            @PathVariable UUID stadiumId,
            @PathVariable String version,
            @RequestHeader HttpHeaders headers
    ) {
        Venue3DModelManifestService.Venue3DAssetDeliveryResource delivery =
                manifestService.loadPublishedVersionAsset(stadiumId, version);
        return buildAssetStreamingResponse(delivery, headers);
    }

    @GetMapping({"/{modelId}/asset", "/{modelId}/asset.glb", "/{modelId}/asset.gltf"})
    @PreAuthorize("hasAnyRole('STAFF', 'COMMAND_ADMIN')")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Stream a non-withdrawn manifest asset in authorized operator preview mode")
    public ResponseEntity<?> streamOperatorModelAsset(
            @PathVariable UUID stadiumId,
            @PathVariable UUID modelId,
            @RequestHeader HttpHeaders headers
    ) {
        Venue3DModelManifestService.Venue3DAssetDeliveryResource delivery =
                manifestService.loadOperatorModelAsset(stadiumId, modelId);
        return buildAssetStreamingResponse(delivery, headers);
    }

    private ResponseEntity<?> buildAssetStreamingResponse(
            Venue3DModelManifestService.Venue3DAssetDeliveryResource delivery,
            HttpHeaders requestHeaders
    ) {
        Venue3DModelAssetDto asset = delivery.asset();
        Resource resource = delivery.resource();
        MediaType mediaType = MediaType.parseMediaType(asset.contentType());
        CacheControl cacheControl = delivery.publicCacheable()
                ? CacheControl.maxAge(60, TimeUnit.SECONDS).cachePublic().mustRevalidate()
                : CacheControl.noStore().mustRevalidate();

        HttpHeaders responseHeaders = new HttpHeaders();
        responseHeaders.setContentType(mediaType);
        responseHeaders.setCacheControl(cacheControl);
        responseHeaders.setETag("\"" + asset.checksumSha256() + "\"");
        responseHeaders.set(HttpHeaders.ACCEPT_RANGES, "bytes");
        responseHeaders.set("X-Content-Type-Options", "nosniff");
        responseHeaders.setContentDispositionFormData("inline", asset.originalFilename());

        long contentLength;
        try {
            contentLength = resource.contentLength();
        } catch (IOException ex) {
            contentLength = asset.fileSizeBytes();
        }

        List<HttpRange> ranges;
        try {
            ranges = requestHeaders.getRange();
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .headers(responseHeaders)
                    .build();
        }

        if (ranges != null && !ranges.isEmpty()) {
            HttpRange firstRange = ranges.get(0);
            try {
                long rangeStart = firstRange.getRangeStart(contentLength);
                long rangeEnd = firstRange.getRangeEnd(contentLength);
                if (rangeStart >= contentLength || rangeStart > rangeEnd) {
                    return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                            .header(HttpHeaders.CONTENT_RANGE, "bytes */" + contentLength)
                            .build();
                }
                long sliceLength = rangeEnd - rangeStart + 1;
                responseHeaders.set(HttpHeaders.CONTENT_RANGE, "bytes " + rangeStart + "-" + rangeEnd + "/" + contentLength);
                responseHeaders.setContentLength(sliceLength);
                Resource partialResource = new RangeSliceResource(resource, rangeStart, sliceLength);
                return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                        .headers(responseHeaders)
                        .body(partialResource);
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                        .header(HttpHeaders.CONTENT_RANGE, "bytes */" + contentLength)
                        .build();
            }
        }

        responseHeaders.setContentLength(contentLength);
        return ResponseEntity.ok()
                .headers(responseHeaders)
                .body(resource);
    }

    private static final class RangeSliceResource extends AbstractResource {
        private final Resource delegate;
        private final long offset;
        private final long sliceLength;

        private RangeSliceResource(Resource delegate, long offset, long sliceLength) {
            this.delegate = delegate;
            this.offset = offset;
            this.sliceLength = sliceLength;
        }

        @Override
        public String getDescription() {
            return "Range slice [" + offset + ".." + (offset + sliceLength - 1) + "] of " + delegate.getDescription();
        }

        @Override
        public long contentLength() {
            return sliceLength;
        }

        @Override
        public InputStream getInputStream() throws IOException {
            InputStream raw = delegate.getInputStream();
            raw.skipNBytes(offset);
            return new FilterInputStream(raw) {
                private long remaining = sliceLength;

                @Override
                public int read() throws IOException {
                    if (remaining <= 0) {
                        return -1;
                    }
                    int b = super.read();
                    if (b != -1) {
                        remaining--;
                    }
                    return b;
                }

                @Override
                public int read(byte[] b, int off, int len) throws IOException {
                    if (remaining <= 0) {
                        return -1;
                    }
                    int toRead = (int) Math.min(len, remaining);
                    int n = super.read(b, off, toRead);
                    if (n > 0) {
                        remaining -= n;
                    }
                    return n;
                }
            };
        }
    }
}
