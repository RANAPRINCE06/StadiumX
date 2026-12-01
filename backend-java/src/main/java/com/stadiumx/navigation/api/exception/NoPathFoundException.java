package com.stadiumx.navigation.api.exception;

import com.stadiumx.common.exception.BusinessValidationException;
import java.util.UUID;

public class NoPathFoundException extends BusinessValidationException {

    public static final String ERROR_CODE_NO_PATH = "NO_PATH_FOUND";
    public static final String ERROR_CODE_NO_ACCESSIBLE_ROUTE = "NO_ACCESSIBLE_ROUTE";

    private final String specificErrorCode;
    private final UUID startNodeId;
    private final UUID targetNodeId;

    public NoPathFoundException(UUID startNodeId, UUID targetNodeId, String message) {
        this(ERROR_CODE_NO_PATH, startNodeId, targetNodeId, message);
    }

    public NoPathFoundException(String errorCode, UUID startNodeId, UUID targetNodeId, String message) {
        super(message);
        this.specificErrorCode = errorCode != null ? errorCode : ERROR_CODE_NO_PATH;
        this.startNodeId = startNodeId;
        this.targetNodeId = targetNodeId;
    }

    @Override
    public String getErrorCode() {
        return specificErrorCode;
    }

    public UUID getStartNodeId() {
        return startNodeId;
    }

    public UUID getTargetNodeId() {
        return targetNodeId;
    }
}
