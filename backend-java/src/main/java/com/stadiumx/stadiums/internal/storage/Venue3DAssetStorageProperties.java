package com.stadiumx.stadiums.internal.storage;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "stadiumx.assets.storage")
public class Venue3DAssetStorageProperties {

    private String provider = "LOCAL_FS";
    private String localRootPath = "./var/stadiumx-3d-assets";
    private long maxUploadBytes = 52_428_800L; // 50 MiB default

    public String getProvider() {
        return provider;
    }

    public void setProvider(String provider) {
        this.provider = provider;
    }

    public String getLocalRootPath() {
        return localRootPath;
    }

    public void setLocalRootPath(String localRootPath) {
        this.localRootPath = localRootPath;
    }

    public long getMaxUploadBytes() {
        return maxUploadBytes;
    }

    public void setMaxUploadBytes(long maxUploadBytes) {
        this.maxUploadBytes = maxUploadBytes;
    }
}
