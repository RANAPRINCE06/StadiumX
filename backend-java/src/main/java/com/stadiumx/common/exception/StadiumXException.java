package com.stadiumx.common.exception;

/**
 * Base root exception for all StadiumX domain errors.
 */
public abstract class StadiumXException extends RuntimeException {

    private final String errorCode;

    protected StadiumXException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    protected StadiumXException(String errorCode, String message, Throwable cause) {
        super(message, cause);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
