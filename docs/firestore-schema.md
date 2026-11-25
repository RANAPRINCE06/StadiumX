# StadiumX Firestore Schema & Security Data Dictionary

This document details the database schema, data invariants, and access control rules for all Firestore collections in StadiumX.

---

## Collections Specification

### 1. `/users/{userId}`
Root collection storing authenticated user profile records.

```ts
interface UserProfile {
  email: string;                  // Required, validated format
  displayName?: string;           // Optional, max 128 chars
  role: 'user' | 'staff' | 'admin'; // RBAC Role
  createdAt: Timestamp;           // Immutably assigned request.time
  updatedAt: Timestamp;           // Server timestamp
}
```

- **Security Rules**:
  - `get`: Owner (`request.auth.uid == userId`) or `admin`.
  - `list`: `admin` only.
  - `create`: Owner on sign-up; `role` forced to `'user'`.
  - `update`: `admin` or Owner updating `displayName` only.

---

### 2. `/events/{eventId}`
Root collection storing scheduled stadium matches and concerts.

```ts
interface StadiumEvent {
  title: string;                  // Required, string <= 256
  description: string;
  venueId: string;                // Venue identifier
  venueName: string;
  location: string;
  date: string;                   // YYYY-MM-DD
  time: string;
  status: 'scheduled' | 'live' | 'completed' | 'cancelled';
  ticketPriceMin: number;
  capacityMax: number;
  capacityCurrent: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

- **Subcollection**: `/events/{eventId}/seats/{seatId}`
  - Stores real-time seat lock and booking state.
  - `status`: `'available' | 'reserved' | 'booked'`.
  - `lockedBy`: User UID currently holding atomic transaction lock.

---

### 3. `/bookings/{bookingId}`
Stores completed seat reservation orders.

```ts
interface Booking {
  userId: string;                 // Matches request.auth.uid
  eventId: string;
  eventTitle: string;
  seatIds: string[];              // Array of seat IDs (max 10)
  totalAmount: number;            // Non-negative number
  status: 'pending' | 'confirmed' | 'cancelled';
  paymentIntentId?: string;       // Stripe PaymentIntent ID
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

- **Security Rules**:
  - `create`: Signed-in user creating booking for self (`userId == request.auth.uid`).
  - `update`: `staff`/`admin` or owner updating status.

---

### 4. `/tickets/{ticketId}`
Stores cryptographic digital tickets issued upon confirmed payment.

```ts
interface Ticket {
  bookingId: string;
  userId: string;
  eventId: string;
  seatNumber: string;
  tier: 'VIP' | 'CAT1' | 'CAT2' | 'CAT3';
  qrCodeSignature: string;        // HMAC-SHA256 signature
  status: 'valid' | 'used' | 'revoked';
  createdAt: Timestamp;
}
```

- **Security Rules**:
  - `create`/`update`: `staff`/`admin` or Backend Admin SDK only.

---

### 5. `/orders/{orderId}`
Digital canteen food & beverage orders.

```ts
interface Order {
  userId: string;
  items: Array<{ itemId: number; name: string; price: number; quantity: number }>;
  total: number;
  status: 'pending' | 'preparing' | 'ready' | 'delivered' | 'cancelled';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

---

### 6. `/alerts/{alertId}`
Zenith Command Center security alerts & telemetry logs.

```ts
interface Alert {
  title: string;
  message: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'active' | 'resolved';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```
