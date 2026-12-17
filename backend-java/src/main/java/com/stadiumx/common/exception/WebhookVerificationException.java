package com.stadiumx.common.exception;

/**
 * Raised when a payment provider webhook signature is missing, invalid, expired,
 * or cannot be cryptographically verified because provider webhook secrets are absent.
 */
public class WebhookVerificationException extends StadiumXException {

    public WebhookVerificationException(String errorCode, String message) {
        super(errorCode, message);
    }
}
