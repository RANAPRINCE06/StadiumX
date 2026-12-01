import { useState, useEffect, useRef } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/shared/lib/queryClient';
import { useAppStore } from '@/shared/store/useAppStore';
import { onAuthStateChange, signOut } from '@/shared/lib/firebase';
import { createAuthSessionCoordinator, defaultResolveFirestoreRole } from '@/shared/lib/authSync';
import { fetchCurrentSpringUserProfile } from '@/shared/lib/api';
import { ensureUserProfile } from '@/lib/db';
import { StadiumEvent, Seat, Booking } from '@/shared/types';

import Layout from '@/components/Layout';
import Login from '@/screens/Login';
import Home from '@/screens/Home';
import GlobalMap from '@/screens/GlobalMap';
import ZenithCommand from '@/screens/ZenithCommand';
import LiveDashboard from '@/screens/LiveDashboard';
import NavigationRoute from '@/screens/NavigationRoute';
import DigitalCanteen from '@/screens/DigitalCanteen';
import Support from '@/screens/Support';

import EventCatalog from '@/features/events/EventCatalog';
import InteractiveSeatMap from '@/features/booking/InteractiveSeatMap';
import CheckoutModal from '@/features/booking/CheckoutModal';
import GateScanner from '@/features/staff/GateScanner';
import MyTickets from '@/features/tickets/MyTickets';
import EventScheduler from '@/features/admin/EventScheduler';

export default function App() {
  const {
    currentScreen,
    setCurrentScreen,
    user,
    setUser,
    setActiveRole,
    setBackendUserLoading,
    setBackendUser,
    setBackendSyncError,
    clearBackendUser,
    addToast
  } = useAppStore();

  const [isInitializing, setIsInitializing] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState<StadiumEvent | null>(null);
  const [checkoutSeats, setCheckoutSeats] = useState<Seat[] | null>(null);
  const authCoordinatorRef = useRef<ReturnType<typeof createAuthSessionCoordinator> | null>(null);

  useEffect(() => {
    const coordinator = createAuthSessionCoordinator({
      resolveFirestoreRole: (firebaseUser) => defaultResolveFirestoreRole(firebaseUser),
      ensureFirestoreProfile: (firebaseUser) => ensureUserProfile(firebaseUser),
      fetchSpringUserProfile: () => fetchCurrentSpringUserProfile(),
      setUser,
      setActiveRole,
      setBackendUserLoading,
      setBackendUser,
      setBackendSyncError,
      clearBackendUser,
      onInitialized: () => setIsInitializing(false),
    });
    authCoordinatorRef.current = coordinator;

    const unsubscribe = onAuthStateChange((firebaseUser) => {
      void coordinator.handleAuthChange(firebaseUser);
    });

    return () => {
      coordinator.invalidate();
      unsubscribe();
    };
  }, [
    setUser,
    setActiveRole,
    setBackendUserLoading,
    setBackendUser,
    setBackendSyncError,
    clearBackendUser,
  ]);

  const handleLogout = async () => {
    authCoordinatorRef.current?.invalidate();
    await signOut();
    clearBackendUser();
    setUser(null);
    setCurrentScreen('login');
    addToast({ title: 'Logged Out', message: 'Session closed securely.', type: 'info' });
  };

  const handleSelectEvent = (event: StadiumEvent) => {
    setSelectedEvent(event);
    setCurrentScreen('booking');
  };

  const handleProceedToCheckout = (seats: Seat[]) => {
    setCheckoutSeats(seats);
  };

  const handleCheckoutSuccess = (_booking: Booking, _ticketIds: string[]) => {
    setCheckoutSeats(null);
    setCurrentScreen('tickets');
  };

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-cyan-400 font-mono">
        <span className="w-8 h-8 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin mr-3"></span>
        INITIALIZING ZENITH SYSTEM ENGINE...
      </div>
    );
  }

  if (currentScreen === 'login' || !user) {
    return (
      <QueryClientProvider client={queryClient}>
        <Login
          onLogin={() => {
            setCurrentScreen('home');
          }}
        />
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <Layout onLogout={handleLogout}>
        {currentScreen === 'home' && <Home setCurrentScreen={setCurrentScreen} />}
        {currentScreen === 'events' && <EventCatalog onSelectEvent={handleSelectEvent} />}
        
        {currentScreen === 'booking' && selectedEvent && (
          <InteractiveSeatMap
            event={selectedEvent}
            onProceedToCheckout={handleProceedToCheckout}
          />
        )}

        {currentScreen === 'scan' && <GateScanner />}
        {currentScreen === 'tickets' && <MyTickets />}
        {currentScreen === 'scheduler' && <EventScheduler />}

        {currentScreen === 'map' && <GlobalMap />}
        {currentScreen === 'zenith' && <ZenithCommand user={user} />}
        {currentScreen === 'live' && <LiveDashboard />}
        {currentScreen === 'nav' && <NavigationRoute />}
        {currentScreen === 'canteen' && <DigitalCanteen user={user} />}
        {currentScreen === 'support' && <Support />}

        {/* Modal for Stripe Checkout */}
        {checkoutSeats && selectedEvent && (
          <CheckoutModal
            event={selectedEvent}
            seats={checkoutSeats}
            onClose={() => setCheckoutSeats(null)}
            onSuccess={handleCheckoutSuccess}
          />
        )}
      </Layout>
    </QueryClientProvider>
  );
}
