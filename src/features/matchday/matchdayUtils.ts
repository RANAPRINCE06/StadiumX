import type {
  Alert,
  AlertPriority,
  BackendSyncStatus,
  BackendUserProfile,
  BackendUserRole,
  EventStatus,
  OrderStatus,
  StadiumEvent,
  Ticket,
  TicketStatus,
  UserProfile,
  UserRole,
} from '@/shared/types';
import type { StadiumDto } from '@/shared/types/venue';

export type CanteenCategory = 'All' | 'Hot Food' | 'Snacks' | 'Beverages';

export const CANTEEN_CATEGORIES: readonly CanteenCategory[] = [
  'All',
  'Hot Food',
  'Snacks',
  'Beverages',
];

export interface CanteenMenuItem {
  id: number;
  name: string;
  price: number;
  category: Exclude<CanteenCategory, 'All'>;
  img: string;
  isLarge: boolean;
  prepWindow: string;
  dietaryTag?: string;
}

export interface CanteenCartEntry {
  id: number;
  quantity: number;
}

export const DEFAULT_CANTEEN_DELIVERY_FEE = 2.5;

export function filterCatalogEvents(
  events: readonly StadiumEvent[],
  filters: {
    searchTerm?: string;
    location?: string;
    status?: 'all' | EventStatus;
  },
): StadiumEvent[] {
  const query = (filters.searchTerm ?? '').trim().toLowerCase();
  const location = filters.location && filters.location !== 'ALL' ? filters.location : null;
  const status = filters.status && filters.status !== 'all' ? filters.status : null;

  return events.filter((event) => {
    if (location && event.location !== location) {
      return false;
    }
    if (status && event.status !== status) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      event.title.toLowerCase().includes(query) ||
      event.venueName.toLowerCase().includes(query) ||
      event.location.toLowerCase().includes(query) ||
      event.description.toLowerCase().includes(query)
    );
  });
}

export function extractEventLocations(events: readonly StadiumEvent[]): string[] {
  const seen = new Set<string>();
  for (const event of events) {
    if (event.location.trim().length > 0) {
      seen.add(event.location);
    }
  }
  return ['ALL', ...Array.from(seen).sort((a, b) => a.localeCompare(b))];
}

export function findMatchingBackendStadium(
  event: Pick<StadiumEvent, 'venueId' | 'venueName' | 'location'>,
  stadiums: readonly StadiumDto[],
): StadiumDto | null {
  if (stadiums.length === 0) return null;
  const venueIdLower = event.venueId.trim().toLowerCase();
  const venueNameLower = event.venueName.trim().toLowerCase();

  return (
    stadiums.find((s) => s.id.toLowerCase() === venueIdLower) ??
    stadiums.find((s) => s.code.toLowerCase() === venueIdLower) ??
    stadiums.find((s) => s.name.toLowerCase() === venueNameLower) ??
    null
  );
}

export function filterTickets(
  tickets: readonly Ticket[],
  filters: {
    searchTerm?: string;
    status?: 'all' | TicketStatus;
  },
): Ticket[] {
  const query = (filters.searchTerm ?? '').trim().toLowerCase();
  const status = filters.status && filters.status !== 'all' ? filters.status : null;

  return tickets.filter((ticket) => {
    if (status && ticket.status !== status) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      ticket.eventTitle.toLowerCase().includes(query) ||
      (ticket.seatNumber ?? '').toLowerCase().includes(query) ||
      ticket.bookingId.toLowerCase().includes(query) ||
      (ticket.ticketCode ?? '').toLowerCase().includes(query) ||
      (ticket.sectionLabel ?? '').toLowerCase().includes(query) ||
      (ticket.stadiumCode ?? '').toLowerCase().includes(query) ||
      (ticket.gateCode ?? '').toLowerCase().includes(query) ||
      (ticket.venueName ?? '').toLowerCase().includes(query)
    );
  });
}

export function filterCanteenItems(
  items: readonly CanteenMenuItem[],
  filters: {
    searchTerm?: string;
    category?: CanteenCategory;
  },
): CanteenMenuItem[] {
  const query = (filters.searchTerm ?? '').trim().toLowerCase();
  const category = filters.category && filters.category !== 'All' ? filters.category : null;

  return items.filter((item) => {
    if (category && item.category !== category) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      item.name.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query) ||
      (item.dietaryTag ?? '').toLowerCase().includes(query)
    );
  });
}

export function calculateCanteenTotals(
  cart: readonly CanteenCartEntry[],
  items: readonly CanteenMenuItem[],
  deliveryFee: number = DEFAULT_CANTEEN_DELIVERY_FEE,
): {
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
} {
  let itemCount = 0;
  let subtotal = 0;

  for (const entry of cart) {
    if (entry.quantity <= 0) continue;
    const menuItem = items.find((item) => item.id === entry.id);
    if (!menuItem) continue;
    itemCount += entry.quantity;
    subtotal += menuItem.price * entry.quantity;
  }

  const normalizedSubtotal = Number(subtotal.toFixed(2));
  const appliedFee = itemCount > 0 ? deliveryFee : 0;
  const total = Number((normalizedSubtotal + appliedFee).toFixed(2));

  return {
    itemCount,
    subtotal: normalizedSubtotal,
    deliveryFee: appliedFee,
    total,
  };
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; toneClass: string }
> = {
  pending: {
    label: 'Pending Sync',
    toneClass: 'border-amber-400/35 bg-amber-500/10 text-amber-200',
  },
  preparing: {
    label: 'Preparing',
    toneClass: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200',
  },
  ready: {
    label: 'Ready for Pickup',
    toneClass: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200',
  },
  delivered: {
    label: 'Delivered',
    toneClass: 'border-white/15 bg-white/5 text-zinc-300',
  },
  cancelled: {
    label: 'Cancelled',
    toneClass: 'border-rose-400/35 bg-rose-500/10 text-rose-200',
  },
};

const ALERT_PRIORITY_RANK: Record<AlertPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function sortAlertsByPriority(alerts: readonly Alert[]): Alert[] {
  return [...alerts].sort(
    (a, b) => (ALERT_PRIORITY_RANK[b.priority] ?? 0) - (ALERT_PRIORITY_RANK[a.priority] ?? 0),
  );
}

export function canAccessOperatorControls(params: {
  backendSyncStatus: BackendSyncStatus;
  backendRole: BackendUserRole | null;
}): boolean {
  if (params.backendSyncStatus !== 'authenticated') {
    return false;
  }
  return params.backendRole === 'STAFF' || params.backendRole === 'COMMAND_ADMIN';
}

export const TELEMETRY_DATA_DISCLOSURE = {
  firestoreFeedLabel: 'PERSISTED FIRESTORE FEED',
  simulatedPreviewLabel: 'SIMULATED FIXTURE PREVIEW — NOT LIVE SENSOR TELEMETRY',
} as const;

export interface SessionDiagnosticsSummary {
  isAuthenticated: boolean;
  displayName: string;
  email: string;
  firebaseUid: string;
  uiRole: UserRole;
  backendSyncStatus: BackendSyncStatus;
  backendUserId: string | null;
  backendRole: BackendUserRole | null;
  backendStatus: string | null;
  backendCreatedAt: string | null;
  backendSyncError: string | null;
  isOperatorAuthorized: boolean;
  roleAlignmentNote: string;
}

export function buildSessionDiagnosticsSummary(params: {
  user: UserProfile | null;
  activeRole: UserRole;
  backendUser: BackendUserProfile | null;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;
}): SessionDiagnosticsSummary {
  const { user, activeRole, backendUser, backendRole, backendSyncStatus, backendSyncError } =
    params;

  const isOperatorAuthorized = canAccessOperatorControls({
    backendSyncStatus,
    backendRole,
  });

  let roleAlignmentNote =
    'Awaiting authoritative backend verification from Spring Boot /api/v1/users/me.';
  if (backendSyncStatus === 'authenticated' && backendRole) {
    roleAlignmentNote = `Authoritative backend role is ${backendRole}. Spring Boot enforces RBAC server-side regardless of client UI state.`;
  } else if (backendSyncStatus === 'error') {
    roleAlignmentNote =
      'Spring Boot profile sync failed. Privileged backend actions remain gated until server verification succeeds.';
  } else if (backendSyncStatus === 'unauthenticated') {
    roleAlignmentNote = 'No authenticated user session is currently active.';
  }

  return {
    isAuthenticated: Boolean(user),
    displayName: backendUser?.displayName || user?.displayName || 'Unavailable',
    email: backendUser?.email || user?.email || 'Unavailable',
    firebaseUid: user?.uid || backendUser?.firebaseUid || 'Unavailable',
    uiRole: activeRole,
    backendSyncStatus,
    backendUserId: backendUser?.id ?? null,
    backendRole: backendUser?.role ?? backendRole ?? null,
    backendStatus: backendUser?.status ?? null,
    backendCreatedAt: backendUser?.createdAt ?? null,
    backendSyncError,
    isOperatorAuthorized,
    roleAlignmentNote,
  };
}
