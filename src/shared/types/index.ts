export type UserRole = 'user' | 'staff' | 'admin';

export type BackendUserRole = 'FAN' | 'STAFF' | 'INCIDENT_RESPONDER' | 'COMMAND_ADMIN';
export type BackendUserStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED';
export type BackendSyncStatus = 'unauthenticated' | 'loading' | 'authenticated' | 'error';

export interface BackendUserProfile {
  id: string;
  firebaseUid: string;
  email: string | null;
  phoneNumber: string | null;
  displayName: string;
  role: BackendUserRole;
  status: BackendUserStatus;
  createdAt: string;
}

export interface SimulatedGlobalAlert {
  id: string;
  title: string;
  details: string;
  location: string;
  time: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  role: UserRole;
  createdAt?: any;
  updatedAt?: any;
}

export type EventStatus = 'scheduled' | 'live' | 'completed' | 'cancelled';

export interface StadiumEvent {
  id: string;
  title: string;
  description: string;
  venueId: string;
  venueName: string;
  location: string;
  date: string;
  time: string;
  status: EventStatus;
  ticketPriceMin: number;
  imageUrl: string;
  capacityMax: number;
  capacityCurrent: number;
  createdAt?: any;
  updatedAt?: any;
}

export type SeatTier = 'VIP' | 'CAT1' | 'CAT2' | 'CAT3';
export type SeatStatus = 'available' | 'reserved' | 'booked';

export interface Seat {
  id: string;
  eventId: string;
  section: string;
  row: string;
  seatNumber: string;
  tier: SeatTier;
  price: number;
  status: SeatStatus;
  stadiumId?: string | null;
  officialSeatId?: string | null;
  officialSeatCode?: string | null;
  provenanceStatus?: string | null;
  lockedBy?: string | null;
  lockedAt?: any;
  updatedAt?: any;
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled';

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  eventTitle: string;
  seatIds: string[];
  seats: Seat[];
  totalAmount: number;
  status: BookingStatus;
  paymentIntentId?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type TicketStatus = 'valid' | 'used' | 'expired' | 'cancelled' | 'revoked';

export interface Ticket {
  id: string;
  bookingId: string;
  userId: string;
  eventId: string;
  eventTitle: string;
  seatNumber: string;
  tier: SeatTier | string;
  qrCodeSignature?: string | null;
  qrData?: string | null;
  status: TicketStatus;
  createdAt?: any;
  ticketCode?: string;
  eventStartsAt?: string | null;
  stadiumId?: string | null;
  stadiumCode?: string | null;
  venueName?: string | null;
  seatingSectionId?: string | null;
  officialSeatId?: string | null;
  sectionLabel?: string | null;
  gateCode?: string | null;
  provenanceStatus?: string | null;
  expiresAt?: string | null;
  source?: 'backend_wallet' | 'demo_sample';
  matchId?: string | null;
  maskedCredential?: string | null;
  validationStatus?: 'UNVERIFIED' | 'PENDING_VALIDATION' | 'VERIFIED' | 'REJECTED' | string | null;
  standName?: string | null;
  sectionCode?: string | null;
  blockCode?: string | null;
  rowCode?: string | null;
  recommendedGateCode?: string | null;
  recommendedGateId?: string | null;
  spatialProvenanceStatus?: string | null;
  paymentReconciliationId?: string | null;
  paymentStatus?: string | null;
  issuanceStatus?: string | null;
  validatedAt?: string | null;
  validatedGateCode?: string | null;
}

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'delivered' | 'cancelled';

export interface OrderItem {
  itemId: number;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  id?: string;
  userId: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  createdAt?: any;
  updatedAt?: any;
}

export type AlertPriority = 'low' | 'medium' | 'high' | 'critical';
export type AlertStatus = 'active' | 'resolved';

export interface Alert {
  id?: string;
  title: string;
  message: string;
  priority: AlertPriority;
  status: AlertStatus;
  createdAt?: any;
  updatedAt?: any;
}

export * from './navigation';
