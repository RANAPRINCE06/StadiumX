import { create } from 'zustand';
import { UserProfile, UserRole, Seat } from '../types';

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
  
  // Seat Booking State
  selectedEventId: string | null;
  selectedSeats: Seat[];

  // Canteen Cart State
  cart: CartItem[];

  // UI Notifications State
  toasts: ToastNotification[];

  // Actions
  setUser: (user: UserProfile | null) => void;
  setActiveRole: (role: UserRole) => void;
  setCurrentScreen: (screen: string) => void;
  
  setSelectedEventId: (eventId: string | null) => void;
  toggleSeatSelection: (seat: Seat) => void;
  clearSeatSelection: () => void;

  addToCart: (item: { id: number; name: string; price: number; img: string }) => void;
  updateCartQuantity: (id: number, delta: number) => void;
  clearCart: () => void;

  addToast: (toast: Omit<ToastNotification, 'id'>) => void;
  removeToast: (id: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  activeRole: 'user',
  currentScreen: 'login',

  selectedEventId: null,
  selectedSeats: [],

  cart: [],
  toasts: [],

  setUser: (user) => set({ user, activeRole: user?.role || 'user' }),
  setActiveRole: (activeRole) => set({ activeRole }),
  setCurrentScreen: (currentScreen) => set({ currentScreen }),

  setSelectedEventId: (selectedEventId) => set({ selectedEventId, selectedSeats: [] }),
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
