package com.stadiumx.ticketing.api.dto;

public enum PaymentReconciliationStatus {
    PENDING,
    REQUIRES_ACTION,
    SUCCEEDED,
    FAILED,
    CANCELLED,
    RECONCILIATION_REQUIRED
}
