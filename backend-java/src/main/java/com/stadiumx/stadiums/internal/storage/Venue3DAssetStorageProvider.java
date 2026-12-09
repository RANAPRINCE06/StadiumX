package com.stadiumx.stadiums.internal.storage;

import java.io.InputStream;
import org.springframework.core.io.Resource;

/**
 * Provider-agnostic binary storage contract for 3D Digital Twin assets.
 * Implementations must isolate generated storage keys beneath a private root
 * and avoid exposing physical filesystem paths.
 */
public interface Venue3DAssetStorageProvider {

    record StoredObjectMetadata(
            String providerId,
            String storageKey,
            long sizeBytes,
            String checksumSha256
    ) {
    }

    String providerId();

    StoredObjectMetadata store(String storageKey, InputStream data, long maxBytes);

    boolean exists(String storageKey);

    Resource loadAsResource(String storageKey);

    StoredObjectMetadata inspectStoredObject(String storageKey);

    void deleteIfExists(String storageKey);
}
