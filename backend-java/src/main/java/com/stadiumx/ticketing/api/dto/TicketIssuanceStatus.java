package com.stadiumx.ticketing.api.dto;

public enum TicketIssuanceStatus {
    NOT_STARTED,
    ISSUED,
    BLOCKED_UNVERIFIED_INVENTORY,
    FAILED,
    RECONCILIATION_REQUIRED
}
