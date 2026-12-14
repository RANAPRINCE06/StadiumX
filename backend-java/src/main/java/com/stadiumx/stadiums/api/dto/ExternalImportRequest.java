package com.stadiumx.stadiums.api.dto;

import java.util.Map;

public record ExternalImportRequest(
        String stadiumCode,
        String packageName,
        String packageVersion,
        String filename,
        String format,
        String contentType,
        byte[] fileBytes,
        String sourceCrs,
        String targetEntityType,
        String delimiter,
        Map<String, String> columnMappings,
        String sourceAttribution,
        String evidenceMetadata
) {
}
