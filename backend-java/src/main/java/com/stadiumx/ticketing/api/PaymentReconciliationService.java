package com.stadiumx.ticketing.api;

import com.stadiumx.ticketing.api.dto.CheckoutStatusDto;
import com.stadiumx.ticketing.api.dto.InitiateCheckoutRequest;
import com.stadiumx.ticketing.api.dto.WebhookProcessingResultDto;
import java.util.UUID;

public interface PaymentReconciliationService {

    CheckoutStatusDto initiateCheckout(String firebaseUid, InitiateCheckoutRequest request);

    CheckoutStatusDto getCheckoutStatus(String firebaseUid, UUID checkoutId);

    CheckoutStatusDto reconcileCheckout(String firebaseUid, UUID checkoutId);

    WebhookProcessingResultDto handleStripeWebhook(String rawPayload, String stripeSignatureHeader);
}
