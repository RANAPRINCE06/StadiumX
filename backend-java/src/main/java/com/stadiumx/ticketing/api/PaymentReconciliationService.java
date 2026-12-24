package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.CheckoutQuoteDto;
import com.stadiumx.ticketing.api.dto.CheckoutQuoteRequest;
import com.stadiumx.ticketing.api.dto.CheckoutStatusDto;
import com.stadiumx.ticketing.api.dto.InitiateCheckoutRequest;
import com.stadiumx.ticketing.api.dto.PaymentConfigDto;
import com.stadiumx.ticketing.api.dto.StadiumTicketingAnalyticsDto;
import com.stadiumx.ticketing.api.dto.WebhookProcessingResultDto;
import java.time.Instant;
import java.util.UUID;

public interface PaymentReconciliationService {

    default PaymentConfigDto getPublicPaymentConfig() {
        throw new UnsupportedOperationException("getPublicPaymentConfig not implemented");
    }

    default CheckoutQuoteDto quoteCheckout(String firebaseUid, CheckoutQuoteRequest request) {
        throw new UnsupportedOperationException("quoteCheckout not implemented");
    }

    CheckoutStatusDto initiateCheckout(String firebaseUid, InitiateCheckoutRequest request);

    CheckoutStatusDto getCheckoutStatus(String firebaseUid, UUID checkoutId);

    CheckoutStatusDto reconcileCheckout(String firebaseUid, UUID checkoutId);

    default CheckoutStatusDto cancelCheckout(String firebaseUid, UUID checkoutId) {
        throw new UnsupportedOperationException("cancelCheckout not implemented");
    }

    WebhookProcessingResultDto handleStripeWebhook(String rawPayload, String stripeSignatureHeader);

    default StadiumTicketingAnalyticsDto getStadiumTicketingAnalytics(UUID stadiumId, Instant from, Instant to) {
        return StadiumTicketingAnalyticsDto.unavailable(stadiumId);
    }
}
