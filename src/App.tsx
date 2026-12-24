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
const MatchdayDashboard = lazy(() => import('@/screens/MatchdayDashboard'));
const FanHub = lazy(() => import('@/screens/FanHub'));
const EventScheduler = lazy(() => import('@/features/admin/EventScheduler'));

function ScreenLoadingFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="sx-surface rounded-full border border-white/10 px-6 py-3 font-mono text-xs uppercase tracking-widest text-[#34D399] flex items-center gap-3">
        <StadiumXLogo variant="icon" size="xs" decorative />
        <span>Loading module...</span>
      </div>
    </div>
  );
}

export default function App() {
  const currentScreen = useAppStore((s) => s.currentScreen);
  const setCurrentScreen = useAppStore((s) => s.setCurrentScreen);
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const setActiveRole = useAppStore((s) => s.setActiveRole);
  const setBackendUserLoading = useAppStore((s) => s.setBackendUserLoading);
  const setBackendUser = useAppStore((s) => s.setBackendUser);
  const setBackendSyncError = useAppStore((s) => s.setBackendSyncError);
  const clearBackendUser = useAppStore((s) => s.clearBackendUser);
  const clearNavigationContext = useAppStore((s) => s.clearNavigationContext);
  const clearVenueExplorerContext = useAppStore((s) => s.clearVenueExplorerContext);
  const addToast = useAppStore((s) => s.addToast);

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
      <div className="min-h-screen bg-[#050608] sx-floodlight-bg flex flex-col items-center justify-center gap-5 px-6 text-text-primary">
        <div className="relative flex items-center justify-center">
          <span className="w-12 h-12 rounded-full border-2 border-[#10B981]/30 border-t-[#10B981] animate-spin" />
          <span className="absolute inset-0 flex items-center justify-center">
            <StadiumXLogo variant="icon" size="xs" decorative />
          </span>
        </div>
        <p className="font-mono text-[11px] font-semibold tracking-[0.22em] uppercase text-[#6EE7B7]">
          Initializing StadiumX
        </p>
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
          {currentScreen === 'matchday' && <MatchdayDashboard />}
          {currentScreen === 'fan-hub' && <FanHub />}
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
