import { create } from 'zustand';
import {
  UserProfile,
  UserRole,
  Seat,
  BackendUserProfile,
  BackendUserRole,
  BackendSyncStatus,
  SimulatedGlobalAlert,
  NavigationIntentContext,
} from '../types';
import type { VenueExplorerContext } from '../types/venue';

export interface CartItem {
  id: number;
  name: string;
  price: number;
  quantity: number;
  img: string;
}

interface ToastNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

interface AppState {
  // Navigation & User State
  user: UserProfile | null;
  activeRole: UserRole;
  currentScreen: string;

  // Authoritative Spring Boot Identity State (separate from UI activeRole)
  backendUser: BackendUserProfile | null;
  backendRole: BackendUserRole | null;
  backendSyncStatus: BackendSyncStatus;
  backendSyncError: string | null;

  // Explicit Global Alert Demo State
  simulatedAlert: SimulatedGlobalAlert | null;

  // Transient Cross-Screen Navigation Context (never stores private ticket secrets)
  navigationContext: NavigationIntentContext | null;
  venueExplorerContext: VenueExplorerContext | null;

  // Seat Booking State
  selectedEventId: string | null;
  selectedSeats: Seat[];

  // Match Center & Matchday Experience State
  selectedMatchId: string | null;
  selectedTicketIdForMatchday: string | null;

  // Canteen Cart State
  cart: CartItem[];

  // UI Notifications State
  toasts: ToastNotification[];

  // Actions
  setUser: (user: UserProfile | null) => void;
  setActiveRole: (role: UserRole) => void;
  setCurrentScreen: (screen: string) => void;

  setBackendUserLoading: () => void;
  setBackendUser: (profile: BackendUserProfile | null) => void;
  setBackendSyncError: (message: string) => void;
  clearBackendUser: () => void;

  triggerSimulatedAlert: (alert?: SimulatedGlobalAlert) => void;
  clearSimulatedAlert: () => void;

  setNavigationContext: (
    context: Omit<NavigationIntentContext, 'requestedAt'> | null,
  ) => void;
  clearNavigationContext: () => void;

  setVenueExplorerContext: (
    context: Omit<VenueExplorerContext, 'requestedAt'> | null,
  ) => void;
  clearVenueExplorerContext: () => void;

  setSelectedEventId: (eventId: string | null) => void;
  setSelectedMatchId: (matchId: string | null) => void;
  setSelectedTicketIdForMatchday: (ticketId: string | null) => void;
  toggleSeatSelection: (seat: Seat) => void;
  clearSeatSelection: () => void;

  addToCart: (item: { id: number; name: string; price: number; img: string }) => void;
  updateCartQuantity: (id: number, delta: number) => void;
  clearCart: () => void;

  addToast: (toast: Omit<ToastNotification, 'id'>) => void;
  removeToast: (id: string) => void;
}

export function createDefaultSimulatedPerimeterAlert(): SimulatedGlobalAlert {
  return {
    id: 'SEC-9082-CRN',
    title: 'UNAUTHORIZED PERIMETER BREACH',
    details:
      'Multiple unidentified thermal signatures detected bypassing security checkpoints. Automated turnstiles breached by group of 4 individuals. Immediate intervention required.',
    location: 'SOUTH GATE // SECTOR 7',
    time: new Date().toLocaleTimeString('en-US', { hour12: false }),
  };
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  activeRole: 'user',
  currentScreen: 'login',

  backendUser: null,
  backendRole: null,
  backendSyncStatus: 'unauthenticated',
  backendSyncError: null,

  simulatedAlert: null,
  navigationContext: null,
  venueExplorerContext: null,

  selectedEventId: null,
  selectedSeats: [],
  selectedMatchId: null,
  selectedTicketIdForMatchday: null,

  cart: [],
  toasts: [],

  setUser: (user) =>
    set((state) => ({
      user,
      activeRole: user?.role || 'user',
      ...(user === null
        ? {
            backendUser: null,
            backendRole: null,
            backendSyncStatus: 'unauthenticated' as const,
            backendSyncError: null,
            navigationContext: null,
            venueExplorerContext: null,
          }
        : {
            backendUser: state.backendUser,
            backendRole: state.backendRole,
            backendSyncStatus: state.backendSyncStatus,
            backendSyncError: state.backendSyncError,
          }),
    })),
  setActiveRole: (activeRole) => set({ activeRole }),
  setCurrentScreen: (currentScreen) => set({ currentScreen }),

  setBackendUserLoading: () =>
    set({
      backendUser: null,
      backendRole: null,
      backendSyncStatus: 'loading',
      backendSyncError: null,
    }),
  setBackendUser: (backendUser) =>
    set({
      backendUser,
      backendRole: backendUser ? backendUser.role : null,
      backendSyncStatus: backendUser ? 'authenticated' : 'unauthenticated',
      backendSyncError: null,
    }),
  setBackendSyncError: (message) =>
    set({
      backendUser: null,
      backendRole: null,
      backendSyncStatus: 'error',
      backendSyncError: message,
    }),
  clearBackendUser: () =>
    set({
      backendUser: null,
      backendRole: null,
      backendSyncStatus: 'unauthenticated',
      backendSyncError: null,
      navigationContext: null,
      venueExplorerContext: null,
    }),

  triggerSimulatedAlert: (alert) =>
    set({
      simulatedAlert: alert ?? createDefaultSimulatedPerimeterAlert(),
    }),
  clearSimulatedAlert: () => set({ simulatedAlert: null }),

  setNavigationContext: (context) =>
    set({
      navigationContext: context
        ? {
            stadiumId: context.stadiumId?.trim() || null,
            stadiumCode: context.stadiumCode?.trim() || null,
            originNodeId: context.originNodeId?.trim() || null,
            destinationNodeId: context.destinationNodeId?.trim() || null,
            levelId: context.levelId?.trim() || null,
            includeUnverified: Boolean(context.includeUnverified),
            sourceScreen: context.sourceScreen ?? 'direct',
            requestedAt: Date.now(),
          }
        : null,
    }),
  clearNavigationContext: () => set({ navigationContext: null }),

  setVenueExplorerContext: (context) =>
    set({
      venueExplorerContext: context
        ? {
            stadiumId: context.stadiumId?.trim() || null,
            stadiumCode: context.stadiumCode?.trim() || null,
            initialViewMode: context.initialViewMode,
            initialStructureTab: context.initialStructureTab,
            initialLevelId: context.initialLevelId?.trim() || null,
            initialFacilityType: context.initialFacilityType?.trim() || null,
            highlightGateCode: context.highlightGateCode?.trim() || null,
            highlightSectionCode: context.highlightSectionCode?.trim() || null,
            highlightSeatCode: context.highlightSeatCode?.trim() || null,
            targetSeatLocalCoords: context.targetSeatLocalCoords ?? null,
            preferArchitectTwin: Boolean(context.preferArchitectTwin),
            initialShowCrowdOverlay: Boolean(context.initialShowCrowdOverlay),
            initialShowFanOverlay: Boolean(context.initialShowFanOverlay),
            companionTicketId: context.companionTicketId?.trim() || null,
            companionSeatLabel: context.companionSeatLabel?.trim() || null,
            sourceScreen: context.sourceScreen ?? 'direct',
            requestedAt: Date.now(),
          }
        : null,
    }),
  clearVenueExplorerContext: () => set({ venueExplorerContext: null }),

  setSelectedEventId: (selectedEventId) => set({ selectedEventId, selectedSeats: [] }),
  setSelectedMatchId: (selectedMatchId) => set({ selectedMatchId }),
  setSelectedTicketIdForMatchday: (selectedTicketIdForMatchday) =>
    set({ selectedTicketIdForMatchday }),
  toggleSeatSelection: (seat) => set((state) => {
    const exists = state.selectedSeats.some((s) => s.id === seat.id);
    if (exists) {
      return { selectedSeats: state.selectedSeats.filter((s) => s.id !== seat.id) };
    }
    if (state.selectedSeats.length >= 6) {
      return state; // Limit max 6 seats per booking
    }
    return { selectedSeats: [...state.selectedSeats, seat] };
  }),
  clearSeatSelection: () => set({ selectedSeats: [] }),

  addToCart: (item) => set((state) => {
    const existing = state.cart.find((c) => c.id === item.id);
    if (existing) {
      return {
        cart: state.cart.map((c) => c.id === item.id ? { ...c, quantity: c.quantity + 1 } : c)
      };
    }
    return { cart: [...state.cart, { ...item, quantity: 1 }] };
  }),

  updateCartQuantity: (id, delta) => set((state) => {
    return {
      cart: state.cart
        .map((c) => c.id === id ? { ...c, quantity: c.quantity + delta } : c)
        .filter((c) => c.quantity > 0)
    };
  }),

  clearCart: () => set({ cart: [] }),

  addToast: (toast) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4000);
  },

  removeToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));
