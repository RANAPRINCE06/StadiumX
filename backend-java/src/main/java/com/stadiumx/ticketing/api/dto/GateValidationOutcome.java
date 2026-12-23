package com.stadiumx.ticketing.api.dto;

public enum GateValidationOutcome {
    ACCEPTED,
    ALREADY_USED,
    PAYMENT_NOT_CONFIRMED,
    INVALID_CREDENTIAL,
    WRONG_MATCH,
    EXPIRED,
    REVOKED,
    UNAUTHORIZED
}
