package com.stadiumx.navigation.api.exception;

import com.stadiumx.common.exception.BusinessValidationException;
import java.util.UUID;

public class NoPathFoundException extends BusinessValidationException {

    private final UUID startNodeId;
    private final UUID targetNodeId;

    public NoPathFoundException(UUID startNodeId, UUID targetNodeId, String message) {
        super(message);
        this.startNodeId = startNodeId;
        this.targetNodeId = targetNodeId;
    }

    public UUID getStartNodeId() {
        return startNodeId;
    }

    public UUID getTargetNodeId() {
        return targetNodeId;
    }
}
