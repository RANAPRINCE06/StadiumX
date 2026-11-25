package com.stadiumx.common.exception;

public class BusinessValidationException extends StadiumXException {

    public BusinessValidationException(String message) {
        super("BUSINESS_VALIDATION_ERROR", message);
    }
}
