# StadiumX Express API Documentation

The StadiumX backend service runs an Express TypeScript API providing secure, server-side execution for Gemini AI, Stripe payments, ticket signature verification, and notification dispatching.

**Base URL**: `http://localhost:3001/api`

---

## Endpoints

### 1. Health Check
`GET /api/health`

**Response**:
```json
{
  "status": "ok",
  "system": "StadiumX Core Engine",
  "timestamp": "2026-08-23T22:45:00.000Z",
  "uptime": 142.5
}
```

---

### 2. Gemini AI Proxy
`POST /api/ai/query`

**Headers**: `Content-Type: application/json`

**Body**:
```json
{
  "prompt": "How many seats are currently available in Wembley VIP?",
  "context": "Optional stadium telemetry context"
}
```

**Response**:
```json
{
  "response": "Wembley VIP section currently has 8 seats available..."
}
```

---

### 3. Stripe PaymentIntent Creation
`POST /api/payments/create-intent`

**Headers**: `Content-Type: application/json`

**Body**:
```json
{
  "amount": 250,
  "currency": "usd",
  "bookingId": "BK_90812",
  "userId": "user_123"
}
```

**Response**:
```json
{
  "clientSecret": "pi_mock_BK_90812_secret_test_123",
  "idempotencyKey": "booking_BK_90812",
  "status": "requires_payment_method"
}
```

---

### 4. Ticket QR HMAC Signature Generation
`POST /api/tickets/generate-qr`

**Headers**: `Content-Type: application/json`

**Body**:
```json
{
  "ticketId": "TKT_90812",
  "bookingId": "BK_90812",
  "userId": "user_123",
  "eventId": "evt_champions",
  "seatNumber": "SEC 7G - A14",
  "tier": "VIP"
}
```

**Response**:
```json
{
  "ticketId": "TKT_90812",
  "signature": "a89c021f8792b0c1e459",
  "qrData": "{\"tId\":\"TKT_90812\",\"sig\":\"a89c021f8792b0c1e459\"}"
}
```

---

### 5. Staff Gate Entry Validation
`POST /api/tickets/validate-gate`

**Headers**: `Content-Type: application/json`

**Body**:
```json
{
  "ticketId": "TKT_90812",
  "signature": "a89c021f8792b0c1e459"
}
```

**Response**:
```json
{
  "valid": true,
  "ticketId": "TKT_90812",
  "gateStatus": "ENTRY_GRANTED",
  "gate": "GATE_A14_VIP",
  "validatedAt": "2026-08-23T22:45:00.000Z"
}
```
