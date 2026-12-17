import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/shared/lib/queryClient';
import { venueKeys } from '@/features/venues/venueKeys';
import { useAppStore } from '@/shared/store/useAppStore';
import { onAuthStateChange, signOut } from '@/shared/lib/firebase';
import { createAuthSessionCoordinator, defaultResolveFirestoreRole } from '@/shared/lib/authSync';
import { fetchCurrentSpringUserProfile } from '@/shared/lib/api';
import { ensureUserProfile } from '@/lib/db';
import { StadiumEvent, Seat, Booking } from '@/shared/types';

import Layout from '@/components/Layout';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { Button, EmptyState, SurfaceCard } from '@/shared/components/ui';
import Login from '@/screens/Login';
import Home from '@/screens/Home';

const GlobalMap = lazy(() => import('@/screens/GlobalMap'));
const VenueExplorer = lazy(() => import('@/screens/VenueExplorer'));
const ModelGovernance = lazy(() => import('@/screens/ModelGovernance'));
const DataOnboarding = lazy(() => import('@/screens/DataOnboarding'));
const SpatialReviewWorkspace = lazy(() => import('@/screens/SpatialReviewWorkspace'));
const ZenithCommand = lazy(() => import('@/screens/ZenithCommand'));
const LiveDashboard = lazy(() => import('@/screens/LiveDashboard'));
const NavigationRoute = lazy(() => import('@/screens/NavigationRoute'));
const DigitalCanteen = lazy(() => import('@/screens/DigitalCanteen'));
const Support = lazy(() => import('@/screens/Support'));
const Profile = lazy(() => import('@/screens/Profile'));

const EventCatalog = lazy(() => import('@/features/events/EventCatalog'));
const InteractiveSeatMap = lazy(() => import('@/features/booking/InteractiveSeatMap'));
const CheckoutModal = lazy(() => import('@/features/booking/CheckoutModal'));
const GateScanner = lazy(() => import('@/features/staff/GateScanner'));
const MyTickets = lazy(() => import('@/features/tickets/MyTickets'));
const EventScheduler = lazy(() => import('@/features/admin/EventScheduler'));

function ScreenLoadingFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="sx-surface rounded-2xl border border-white/10 px-5 py-3.5 font-mono text-xs uppercase tracking-widest text-cyan-300 flex items-center gap-3">
        <StadiumXLogo variant="icon" size="xs" decorative />
        <span>Loading module...</span>
      </div>
    </div>
  );
}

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
    clearNavigationContext,
    clearVenueExplorerContext,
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
    clearNavigationContext();
    clearVenueExplorerContext();
    setSelectedEvent(null);
    setCheckoutSeats(null);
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
    void queryClient.invalidateQueries({ queryKey: venueKeys.walletRoot() });
    setCurrentScreen('tickets');
  };

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-midnight sx-floodlight-bg flex flex-col items-center justify-center gap-5 px-6 text-text-primary">
        <StadiumXLogo variant="full" size="xl" showWordmark={false} />
        <p className="font-headline text-sm font-semibold tracking-wide text-text-secondary">
          Beyond the Stadium. Into the Experience.
        </p>
        <div className="flex items-center gap-3 font-mono text-xs tracking-widest uppercase text-[#00D9FF]">
          <span className="w-4 h-4 rounded-full border-2 border-[#00D9FF] border-t-transparent animate-spin" />
          <span>INITIALIZING STADIUMX...</span>
        </div>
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
        <Suspense fallback={<ScreenLoadingFallback />}>
          {currentScreen === 'home' && <Home setCurrentScreen={setCurrentScreen} />}
          {currentScreen === 'events' && <EventCatalog onSelectEvent={handleSelectEvent} />}
          
          {currentScreen === 'booking' &&
            (selectedEvent ? (
              <InteractiveSeatMap
                event={selectedEvent}
                onProceedToCheckout={handleProceedToCheckout}
                onBack={() => setCurrentScreen('events')}
              />
            ) : (
              <div className="max-w-2xl mx-auto px-4 py-14">
                <SurfaceCard tone="elevated" padding="lg">
                  <EmptyState
                    title="No Match Selected"
                    description="Choose a match or venue fixture from the Events catalog before selecting seats."
                    action={
                      <Button variant="primary" onClick={() => setCurrentScreen('events')}>
                        Browse Events
                      </Button>
                    }
                  />
                </SurfaceCard>
              </div>
            ))}

          {currentScreen === 'scan' && <GateScanner />}
          {currentScreen === 'tickets' && <MyTickets />}
          {currentScreen === 'scheduler' && <EventScheduler />}

          {currentScreen === 'map' && <GlobalMap />}
          {currentScreen === 'venues' && <VenueExplorer />}
          {currentScreen === 'model-governance' && <ModelGovernance />}
          {currentScreen === 'onboarding' && <DataOnboarding />}
          {currentScreen === 'spatial-review' && <SpatialReviewWorkspace />}
          {currentScreen === 'zenith' && <ZenithCommand user={user} />}
          {currentScreen === 'live' && <LiveDashboard />}
          {currentScreen === 'nav' && <NavigationRoute />}
          {currentScreen === 'canteen' && <DigitalCanteen user={user} />}
          {currentScreen === 'support' && <Support />}
          {currentScreen === 'profile' && (
            <Profile onLogout={handleLogout} setCurrentScreen={setCurrentScreen} />
          )}

          {/* Modal for Authoritative Spring Checkout & Ticket Issuance */}
          {checkoutSeats && selectedEvent && (
            <CheckoutModal
              event={selectedEvent}
              seats={checkoutSeats}
              onClose={() => setCheckoutSeats(null)}
              onSuccess={handleCheckoutSuccess}
              onWalletUpdated={async () => {
                await queryClient.invalidateQueries({ queryKey: venueKeys.walletRoot() });
              }}
            />
          )}
        </Suspense>
      </Layout>
    </QueryClientProvider>
  );
}
