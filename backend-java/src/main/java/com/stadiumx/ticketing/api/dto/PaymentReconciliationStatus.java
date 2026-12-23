package com.stadiumx.ticketing.api.dto;

public enum PaymentReconciliationStatus {
    CREATED,
    REQUIRES_PAYMENT,
    PENDING,
    REQUIRES_ACTION,
    PROCESSING,
    SUCCEEDED,
    FAILED,
    CANCELLED,
    REFUNDED,
    RECONCILIATION_REQUIRED
}
