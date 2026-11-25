package com.stadiumx.common.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.Map;

/**
 * Standard enterprise API response envelope for all StadiumX endpoints.
 *
 * @param <T> Payload type
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(
        boolean success,
        T data,
        ApiError error,
        String correlationId,
        Instant timestamp
) {

    public static <T> ApiResponse<T> success(T data, String correlationId) {
        return new ApiResponse<>(true, data, null, correlationId, Instant.now());
    }

    public static <T> ApiResponse<T> success(T data) {
        return success(data, null);
    }

    public static <T> ApiResponse<T> error(String code, String message, String correlationId) {
        return new ApiResponse<>(false, null, new ApiError(code, message, null), correlationId, Instant.now());
    }

    public static <T> ApiResponse<T> validationError(String message, Map<String, String> fieldErrors, String correlationId) {
        return new ApiResponse<>(false, null, new ApiError("VALIDATION_FAILED", message, fieldErrors), correlationId, Instant.now());
    }
}
