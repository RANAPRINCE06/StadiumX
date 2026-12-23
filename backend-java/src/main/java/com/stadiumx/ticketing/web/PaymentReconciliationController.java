package com.stadiumx.ticketing.web;

import com.stadiumx.common.api.ApiResponse;
import com.stadiumx.ticketing.api.PaymentReconciliationService;
import com.stadiumx.ticketing.api.dto.CheckoutQuoteDto;
import com.stadiumx.ticketing.api.dto.CheckoutQuoteRequest;
import com.stadiumx.ticketing.api.dto.CheckoutStatusDto;
import com.stadiumx.ticketing.api.dto.InitiateCheckoutRequest;
import com.stadiumx.ticketing.api.dto.PaymentConfigDto;
import com.stadiumx.ticketing.api.dto.WebhookProcessingResultDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/ticketing")
@Tag(name = "Checkout & Payment Reconciliation", description = "Backend-controlled ticket issuance and Stripe webhook reconciliation")
public class PaymentReconciliationController {

    private final PaymentReconciliationService reconciliationService;

    public PaymentReconciliationController(PaymentReconciliationService reconciliationService) {
        this.reconciliationService = reconciliationService;
    }

    @GetMapping("/payments/config")
    @Operation(summary = "Retrieve public client-safe Stripe configuration and authoritative server tax rate")
    public ResponseEntity<ApiResponse<PaymentConfigDto>> getPublicPaymentConfig() {
        return ResponseEntity.ok(ApiResponse.success(
                reconciliationService.getPublicPaymentConfig()
        ));
    }

    @PostMapping("/checkouts/quote")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Calculate authoritative server-side pricing, taxes, and seat breakdown before payment")
    public ResponseEntity<ApiResponse<CheckoutQuoteDto>> quoteCheckout(
            Principal principal,
            @Valid @RequestBody CheckoutQuoteRequest request
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                reconciliationService.quoteCheckout(principal.getName(), request)
        ));
    }

    @PostMapping("/checkouts")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Create or retrieve an idempotent checkout session backed by verified official seat inventory")
    public ResponseEntity<ApiResponse<CheckoutStatusDto>> initiateCheckout(
            Principal principal,
            @Valid @RequestBody InitiateCheckoutRequest request
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                reconciliationService.initiateCheckout(principal.getName(), request)
        ));
    }

    @GetMapping("/checkouts/{checkoutId}")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Retrieve authenticated checkout payment status and issued wallet tickets")
    public ResponseEntity<ApiResponse<CheckoutStatusDto>> getCheckoutStatus(
            Principal principal,
            @PathVariable UUID checkoutId
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                reconciliationService.getCheckoutStatus(principal.getName(), checkoutId)
        ));
    }

    @PostMapping("/checkouts/{checkoutId}/reconcile")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Poll payment provider state for an authenticated checkout needing reconciliation")
    public ResponseEntity<ApiResponse<CheckoutStatusDto>> reconcileCheckout(
            Principal principal,
            @PathVariable UUID checkoutId
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                reconciliationService.reconcileCheckout(principal.getName(), checkoutId)
        ));
    }

    @PostMapping("/checkouts/{checkoutId}/cancel")
    @SecurityRequirement(name = "FirebaseBearerAuth")
    @Operation(summary = "Cancel an unpaid checkout session belonging to the authenticated customer")
    public ResponseEntity<ApiResponse<CheckoutStatusDto>> cancelCheckout(
            Principal principal,
            @PathVariable UUID checkoutId
    ) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(ApiResponse.success(
                reconciliationService.cancelCheckout(principal.getName(), checkoutId)
        ));
    }

    @PostMapping("/payments/webhook")
    @Operation(summary = "Receive signed Stripe payment webhooks for authoritative payment confirmation and ticket issuance")
    public ResponseEntity<ApiResponse<WebhookProcessingResultDto>> handleStripeWebhook(
            @RequestBody(required = false) String rawPayload,
            @RequestHeader(value = "Stripe-Signature", required = false) String stripeSignature
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                reconciliationService.handleStripeWebhook(rawPayload, stripeSignature)
        ));
    }
}
