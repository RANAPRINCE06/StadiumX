package com.stadiumx.stadiums.internal.storage;

import com.stadiumx.common.exception.BusinessValidationException;
import com.stadiumx.common.exception.ResourceNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
        name = "stadiumx.assets.storage.provider",
        havingValue = "LOCAL_FS",
        matchIfMissing = true
)
public class LocalFilesystemVenue3DAssetStorage implements Venue3DAssetStorageProvider {

    public static final String PROVIDER_ID = "LOCAL_FS";
    private static final int BUFFER_SIZE = 8192;

    private final Path normalizedRoot;

    public LocalFilesystemVenue3DAssetStorage(Venue3DAssetStorageProperties properties) {
        String configuredRoot = properties.getLocalRootPath();
        if (configuredRoot == null || configuredRoot.isBlank()) {
            throw new IllegalStateException("stadiumx.assets.storage.local-root-path must be configured");
        }
        this.normalizedRoot = Paths.get(configuredRoot.trim()).toAbsolutePath().normalize();
    }

    @Override
    public String providerId() {
        return PROVIDER_ID;
    }

    @Override
    public StoredObjectMetadata store(String storageKey, InputStream data, long maxBytes) {
        if (data == null) {
            throw new BusinessValidationException("Asset upload stream cannot be empty.");
        }
        if (maxBytes <= 0) {
            throw new BusinessValidationException("Configured maximum asset upload size must be positive.");
        }

        Path targetFile = resolveSafePath(storageKey);
        Path parentDir = targetFile.getParent();
        if (parentDir == null) {
            throw new BusinessValidationException("Invalid storage key structure.");
        }

        Path tempFile = null;
        try {
            Files.createDirectories(parentDir);
            if (Files.exists(targetFile)) {
                throw new BusinessValidationException("Storage collision detected; refusing to overwrite existing stored object.");
            }
            tempFile = Files.createTempFile(parentDir, ".upload-", "-" + UUID.randomUUID() + ".tmp");

            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            long totalBytes = 0L;
            byte[] buffer = new byte[BUFFER_SIZE];

            try (DigestInputStream digestStream = new DigestInputStream(data, sha256);
                 OutputStream out = Files.newOutputStream(tempFile)) {
                int read;
                while ((read = digestStream.read(buffer)) != -1) {
                    totalBytes += read;
                    if (totalBytes > maxBytes) {
                        throw new BusinessValidationException(
                                "Uploaded 3D asset exceeds maximum allowed size of " + maxBytes + " bytes.");
                    }
                    out.write(buffer, 0, read);
                }
            }

            if (totalBytes <= 0L) {
                throw new BusinessValidationException("Uploaded 3D asset file is empty (0 bytes).");
            }

            Files.move(tempFile, targetFile, StandardCopyOption.ATOMIC_MOVE);
            tempFile = null;

            String hexDigest = HexFormat.of().formatHex(sha256.digest());
            return new StoredObjectMetadata(PROVIDER_ID, storageKey, totalBytes, hexDigest);
        } catch (BusinessValidationException ex) {
            throw ex;
        } catch (NoSuchAlgorithmException | IOException ex) {
            throw new IllegalStateException("Failed to persist 3D model asset to local filesystem storage", ex);
        } finally {
            if (tempFile != null) {
                try {
                    Files.deleteIfExists(tempFile);
                } catch (IOException ignored) {
                    // Best-effort cleanup of failed upload staging file
                }
            }
        }
    }

    @Override
    public boolean exists(String storageKey) {
        Path candidate = resolveSafePath(storageKey);
        return Files.isRegularFile(candidate) && Files.isReadable(candidate);
    }

    @Override
    public Resource loadAsResource(String storageKey) {
        Path target = resolveSafePath(storageKey);
        if (!Files.isRegularFile(target) || !Files.isReadable(target)) {
            throw new ResourceNotFoundException("Stored 3D model asset", storageKey);
        }
        return new FileSystemResource(target);
    }

    @Override
    public StoredObjectMetadata inspectStoredObject(String storageKey) {
        Path target = resolveSafePath(storageKey);
        if (!Files.isRegularFile(target) || !Files.isReadable(target)) {
            throw new ResourceNotFoundException("Stored 3D model asset", storageKey);
        }

        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            long totalBytes = 0L;
            byte[] buffer = new byte[BUFFER_SIZE];
            try (InputStream in = Files.newInputStream(target);
                 DigestInputStream digestStream = new DigestInputStream(in, sha256)) {
                int read;
                while ((read = digestStream.read(buffer)) != -1) {
                    totalBytes += read;
                }
            }
            return new StoredObjectMetadata(PROVIDER_ID, storageKey, totalBytes, HexFormat.of().formatHex(sha256.digest()));
        } catch (NoSuchAlgorithmException | IOException ex) {
            throw new IllegalStateException("Unable to inspect stored 3D asset integrity", ex);
        }
    }

    @Override
    public void deleteIfExists(String storageKey) {
        Path target = resolveSafePath(storageKey);
        try {
            Files.deleteIfExists(target);
        } catch (IOException ignored) {
            // Cleanup should not mask primary business validation errors
        }
    }

    /**
     * Resolves an opaque relative storage key strictly within `normalizedRoot`.
     * Rejects path traversal segments, Windows/UNC drive prefixes, leading slashes, and null bytes.
     */
    public Path resolveSafePath(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            throw new BusinessValidationException("Asset storage key cannot be blank.");
        }
        String trimmed = storageKey.trim();
        if (trimmed.indexOf('\0') >= 0
                || trimmed.startsWith("/")
                || trimmed.startsWith("\\")
                || trimmed.contains("..")
                || trimmed.contains(":")) {
            throw new BusinessValidationException("Invalid asset storage key: path traversal or absolute path syntax rejected.");
        }

        Path candidate = normalizedRoot.resolve(trimmed).normalize();
        if (!candidate.startsWith(normalizedRoot) || candidate.equals(normalizedRoot)) {
            throw new BusinessValidationException("Resolved asset storage path escapes configured storage root.");
        }
        return candidate;
    }
}
