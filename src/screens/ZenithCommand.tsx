import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Box,
  Building2,
  CheckCircle2,
  Compass,
  LayoutDashboard,
  Layers,
  MapPin,
  PackageCheck,
  QrCode,
  Radio,
  Send,
  ShieldAlert,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import { usePublishedDigitalTwinManifest } from '@/features/digital-twin/hooks/useDigitalTwinManifest';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { ORDER_STATUS_META, sortAlertsByPriority } from '@/features/matchday/matchdayUtils';
import { useStadiumStructure } from '@/features/navigation/hooks/useNavigationData';
import { NavigationSkeletonBlock, NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import {
  isStaffOrAdminAuthorized,
  resolveOperationalStadium,
  type StaffAuthSnapshot,
} from '@/features/staff/operationsUtils';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import {
  useVenueCoordinateReference,
  useVenueLevels,
  useVenueStadiums,
} from '@/features/venues/hooks/useVenueExplorer';
import {
  createAlert,
  subscribeToAlerts,
  subscribeToOrders,
  type Alert,
  type Order,
} from '@/lib/db';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { AlertPriority, UserProfile } from '@/shared/types';

interface ZenithCommandProps {
  user?: UserProfile | null;
  authOverride?: StaffAuthSnapshot;
  initialAlertsOverride?: Alert[];
}

export default function ZenithCommand({
  user: propUser,
  authOverride,
  initialAlertsOverride,
}: ZenithCommandProps) {
  const storeUser = useAppStore((state) => state.user);
  const storeBackendRole = useAppStore((state) => state.backendRole);
  const storeBackendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const backendSyncError = useAppStore((state) => state.backendSyncError);
  const venueExplorerContext = useAppStore((state) => state.venueExplorerContext);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const triggerSimulatedAlert = useAppStore((state) => state.triggerSimulatedAlert);
  const addToast = useAppStore((state) => state.addToast);

  const activeUser = propUser ?? storeUser;
  const backendRole = authOverride ? authOverride.backendRole : storeBackendRole;
  const backendSyncStatus = authOverride
    ? authOverride.backendSyncStatus
    : storeBackendSyncStatus;

  const isAuthorized = isStaffOrAdminAuthorized({ backendRole, backendSyncStatus });

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(
    venueExplorerContext?.stadiumId ?? null,
  );
  const [orders, setOrders] = useState<Order[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>(initialAlertsOverride ?? []);
  const [alertsConnected, setAlertsConnected] = useState(Boolean(initialAlertsOverride));

  // Operator Firestore alert dispatch state
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMessage, setAlertMessage] = useState('');
  const [alertPriority, setAlertPriority] = useState<AlertPriority>('high');
  const [isCreatingAlert, setIsCreatingAlert] = useState(false);
  const [alertSubmitFeedback, setAlertSubmitFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const effectiveStadium = useMemo(
    () => resolveOperationalStadium(stadiums, selectedStadiumId),
    [stadiums, selectedStadiumId],
  );
  const effectiveStadiumId = effectiveStadium?.id ?? null;

  const levelsQuery = useVenueLevels(isAuthorized ? effectiveStadiumId : null);
  const crsQuery = useVenueCoordinateReference(isAuthorized ? effectiveStadiumId : null, {
    includeUnverified: false,
  });
  const structureQuery = useStadiumStructure(isAuthorized ? effectiveStadiumId : null);
  const publishedModelQuery = usePublishedDigitalTwinManifest(
    isAuthorized ? effectiveStadiumId : null,
  );

  useEffect(() => {
    if (!isAuthorized || !activeUser?.uid) {
      setOrders([]);
      return;
    }
    const unsubOrders = subscribeToOrders(activeUser.uid, (data) => setOrders(data));
    return () => unsubOrders();
  }, [isAuthorized, activeUser?.uid]);

  useEffect(() => {
    if (!isAuthorized) {
      setAlerts([]);
      return;
    }
    const unsubAlerts = subscribeToAlerts((data) => {
      setAlerts(data);
      setAlertsConnected(true);
    });
    return () => unsubAlerts();
  }, [isAuthorized]);

  const sortedAlerts = useMemo(() => sortAlertsByPriority(alerts), [alerts]);

  const handleSelectStadium = (stadiumId: string) => {
    setSelectedStadiumId(stadiumId);
    const match = stadiums.find((s) => s.id === stadiumId);
    if (match) {
      setVenueExplorerContext({
        stadiumId: match.id,
        stadiumCode: match.code,
        sourceScreen: 'direct',
      });
      setNavigationContext({
        stadiumId: match.id,
        stadiumCode: match.code,
        sourceScreen: 'venues',
      });
    }
  };

  const handleDispatchAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorized) return;
    if (!alertTitle.trim() || !alertMessage.trim()) return;

    setIsCreatingAlert(true);
    setAlertSubmitFeedback(null);
    try {
      const id = await createAlert({
        title: alertTitle.trim(),
        message: alertMessage.trim(),
        priority: alertPriority,
        status: 'active',
      });
      setAlertTitle('');
      setAlertMessage('');
      setAlertSubmitFeedback({
        type: 'success',
        text: `Alert ${id} written to Firestore (/alerts).`,
      });
      addToast({
        title: 'Firestore Alert Published',
        message: 'Active incident written to /alerts subscription feed.',
        type: 'success',
      });
    } catch (error) {
      const text =
        error instanceof Error
          ? error.message
          : 'Unable to persist alert to Firestore (check rules or network).';
      setAlertSubmitFeedback({ type: 'error', text });
      addToast({
        title: 'Alert Write Blocked',
        message: text,
        type: 'error',
      });
    } finally {
      setIsCreatingAlert(false);
    }
  };

  if (backendSyncStatus === 'loading') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-4">
        <NavigationSkeletonBlock rows={5} />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-8 pb-16 space-y-6">
        <section className="sx-surface rounded-3xl p-6 md:p-8 border border-rose-500/35 space-y-5">
          <div className="flex items-start gap-3 text-rose-200">
            <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h1 className="font-headline font-black text-2xl uppercase tracking-tight">
                Staff Command Center — Access Restricted
              </h1>
              <p className="font-mono text-xs text-zinc-400 mt-1">
                Backend Role: {backendRole ?? 'UNAUTHENTICATED'} • Sync: {backendSyncStatus}
              </p>
            </div>
          </div>

          <NavigationStatusBanner
            tone="error"
            code={backendSyncStatus === 'authenticated' ? 'FORBIDDEN' : 'UNAUTHORIZED'}
            title="Authenticated STAFF or COMMAND_ADMIN Role Required"
            message={
              backendSyncError ||
              'Staff Command Center access is enforced using authoritative Spring Boot roles (STAFF or COMMAND_ADMIN). Client UI role toggles never bypass operational security.'
            }
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setCurrentScreen('profile')}
              className="px-4 py-2.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-xs font-mono font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/20"
            >
              Inspect Session Diagnostics
            </button>
            <button
              type="button"
              onClick={() => setCurrentScreen('venues')}
              className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 hover:bg-white/10 inline-flex items-center gap-2"
            >
              <Compass className="w-4 h-4 text-cyan-300" aria-hidden="true" />
              Return to Venue Explorer
            </button>
          </div>
        </section>
      </div>
    );
  }

  const levelsCount = levelsQuery.data?.length ?? 0;
  const verifiedGatesCount = structureQuery.gates.length;
  const verifiedSectionsCount = structureQuery.sections.length;
  const verifiedFacilitiesCount = structureQuery.facilities.length;

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Contextual Suite Navigation */}
      <OperationsSubNav activeScreen="zenith" selectedStadium={effectiveStadium} />

      {/* Header Workspace Banner */}
      <section className="sx-surface rounded-3xl p-6 md:p-8 flex flex-col xl:flex-row xl:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <StadiumXLogo variant="icon" size="sm" decorative />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
              Staff Command Center
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Verified Backend Role: {backendRole}
            </span>
          </div>
          <h1 className="font-headline font-black text-3xl md:text-4xl uppercase tracking-tight text-white">
            Stadium Operations Command
          </h1>
          <p className="text-xs md:text-sm text-zinc-400 leading-relaxed">
            Inspect authoritative Spring Boot venue readiness, monitor persisted Firestore security alerts, and launch verified gate verification or 3D governance workflows for the selected venue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => triggerSimulatedAlert()}
            className="px-4 py-2.5 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-xs font-mono font-bold uppercase tracking-wider text-rose-100 inline-flex items-center gap-2"
          >
            <AlertOctagon className="w-4 h-4" aria-hidden="true" />
            Trigger Local Drill Alert
          </button>
          <button
            type="button"
            onClick={() => setCurrentScreen('scan')}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-black font-headline font-bold uppercase tracking-wider text-xs hover:brightness-110 inline-flex items-center gap-2"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            Open Gate Scanner
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Stadium Context + Spatial Readiness + Quick Links */}
        <aside className="lg:col-span-4 space-y-5">
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadium?.id ?? null}
            onSelectStadium={handleSelectStadium}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />

          <section className="sx-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-cyan-300" aria-hidden="true" />
                Verified Venue Readiness
              </h2>
              {effectiveStadium && (
                <span className="font-mono text-[10px] text-cyan-300 uppercase">
                  {effectiveStadium.code}
                </span>
              )}
            </div>

            {stadiumsQuery.isError ? (
              <NavigationStatusBanner
                tone="error"
                title="Spring Venue Catalog Unavailable"
                message="Could not load stadiums from Spring Boot. Operational structure metrics remain unavailable."
              />
            ) : !effectiveStadium ? (
              <NavigationStatusBanner
                tone="info"
                title="No Stadium Selected"
                message="Select a registered stadium to review verified spatial readiness and 3D model status."
              />
            ) : (
              <div className="space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2 text-zinc-300">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                    {effectiveStadium.city}, {effectiveStadium.country}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    Cap: {effectiveStadium.totalCapacity?.toLocaleString() ?? 'Unavailable'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 font-mono">
                  <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                    <span className="text-[10px] uppercase text-zinc-400 block">Levels</span>
                    <span className="text-base font-bold text-white">{levelsCount}</span>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                    <span className="text-[10px] uppercase text-zinc-400 block">Verified Gates</span>
                    <span className="text-base font-bold text-white">{verifiedGatesCount}</span>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                    <span className="text-[10px] uppercase text-zinc-400 block">Verified Stands</span>
                    <span className="text-base font-bold text-white">{verifiedSectionsCount}</span>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                    <span className="text-[10px] uppercase text-zinc-400 block">Facilities</span>
                    <span className="text-base font-bold text-white">{verifiedFacilitiesCount}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase text-zinc-400">
                      CRS Reference
                    </span>
                    {crsQuery.data?.coordinateReference ? (
                      <VenueProvenanceBadge
                        status={crsQuery.data.coordinateReference.provenanceStatus}
                        compact
                      />
                    ) : (
                      <span className="font-mono text-[10px] text-amber-300 uppercase">
                        Unpublished
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase text-zinc-400">
                      3D Digital Twin
                    </span>
                    {publishedModelQuery.data ? (
                      <span className="font-mono text-[10px] font-bold text-emerald-300">
                        v{publishedModelQuery.data.modelVersion} PUBLISHED
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] text-amber-300 uppercase">
                        Not Yet Published
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCurrentScreen('venues')}
                    className="px-3 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 font-mono text-[11px] font-bold uppercase text-zinc-200 inline-flex items-center justify-center gap-1.5"
                  >
                    <Layers className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                    Explorer
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentScreen('model-governance')}
                    className="px-3 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 font-mono text-[11px] font-bold uppercase text-cyan-200 inline-flex items-center justify-center gap-1.5"
                  >
                    <Box className="w-3.5 h-3.5" aria-hidden="true" />
                    Governance
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Honest Unavailable Live Operations Note */}
          <section className="sx-surface rounded-2xl p-5 border-white/10 space-y-2">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-300">
              Telemetry &amp; Staffing Status
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Live crowd density sensors, gate turnstile counters, parking bays, and staff roster counts have no connected backend telemetry endpoints and remain hidden rather than fabricated.
            </p>
          </section>
        </aside>

        {/* Right Workspace: Firestore Active Alerts + Operator Dispatch + Canteen Queue */}
        <div className="lg:col-span-8 space-y-6">
          {/* Active Firestore Security Alerts */}
          <section className="sx-surface rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-300 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                  Persisted Firestore Feed (/alerts)
                </span>
                <h2 className="font-headline font-black text-xl text-white uppercase tracking-tight mt-0.5">
                  Active Stadium Incidents
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-white/15 bg-black/45 px-3 py-1 font-mono text-[10px] uppercase text-zinc-300">
                  {alertsConnected
                    ? `${sortedAlerts.length} Active`
                    : 'Listening for Firestore /alerts'}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentScreen('live')}
                  className="px-3 py-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 font-mono text-[10px] font-bold uppercase text-cyan-200"
                >
                  Open Live Feed
                </button>
              </div>
            </div>

            {sortedAlerts.length === 0 ? (
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/15 p-5 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-mono text-xs font-bold uppercase text-emerald-200">
                    All Monitored Channels Nominal (0 Active Incidents)
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    No active incident documents are currently returned from Firestore <code className="font-mono">/alerts</code>.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {sortedAlerts.map((alert, idx) => (
                  <article
                    key={alert.id ?? `cmd-alert-${idx}`}
                    className={cn(
                      'rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                      alert.priority === 'critical'
                        ? 'border-rose-400/45 bg-rose-950/25'
                        : alert.priority === 'high'
                          ? 'border-amber-400/45 bg-amber-950/20'
                          : 'border-cyan-400/30 bg-cyan-950/15',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className={cn(
                          'w-5 h-5 shrink-0 mt-0.5',
                          alert.priority === 'critical'
                            ? 'text-rose-400'
                            : alert.priority === 'high'
                              ? 'text-amber-300'
                              : 'text-cyan-300',
                        )}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-headline font-bold text-sm text-white">
                            {alert.title}
                          </h3>
                          <span className="rounded-full border border-white/15 bg-black/50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-zinc-200">
                            {alert.priority}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300 mt-1">{alert.message}</p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {/* Authorized Firestore Alert Dispatch */}
            <form
              onSubmit={handleDispatchAlert}
              className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                  Publish Persisted Alert to Firestore (/alerts)
                </span>
                <span className="font-mono text-[10px] text-zinc-500">
                  Requires Firestore write authorization
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  aria-label="Incident alert title"
                  placeholder="Alert title (e.g. Gate South Inspection)"
                  value={alertTitle}
                  onChange={(e) => setAlertTitle(e.target.value)}
                  className="sm:col-span-2 rounded-xl bg-black/55 border border-white/10 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-cyan-400 outline-none"
                />
                <select
                  aria-label="Incident alert priority"
                  value={alertPriority}
                  onChange={(e) => setAlertPriority(e.target.value as AlertPriority)}
                  className="rounded-xl bg-black/55 border border-white/10 px-3 py-2 text-xs font-mono text-white focus:border-cyan-400 outline-none"
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                  <option value="critical">Critical Priority</option>
                </select>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  aria-label="Incident alert message"
                  placeholder="Operational details or concourse advisory..."
                  value={alertMessage}
                  onChange={(e) => setAlertMessage(e.target.value)}
                  className="flex-1 rounded-xl bg-black/55 border border-white/10 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-cyan-400 outline-none"
                />
                <button
                  type="submit"
                  disabled={isCreatingAlert}
                  className="px-4 py-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-xs font-mono font-bold uppercase tracking-wider text-cyan-200 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {isCreatingAlert ? 'Writing...' : 'Broadcast Alert'}
                </button>
              </div>

              {alertSubmitFeedback && (
                <p
                  role={alertSubmitFeedback.type === 'error' ? 'alert' : 'status'}
                  className={cn(
                    'text-xs font-mono',
                    alertSubmitFeedback.type === 'error' ? 'text-rose-300' : 'text-emerald-300',
                  )}
                >
                  {alertSubmitFeedback.text}
                </p>
              )}
            </form>
          </section>

          {/* Operator Session Canteen Fulfillment Queue */}
          <section className="sx-surface rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-cyan-300" aria-hidden="true" />
                <h2 className="font-headline font-black text-lg text-white uppercase tracking-tight">
                  Operator Canteen Queue (Signed-In UID Listener)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCurrentScreen('canteen')}
                className="px-3 py-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 font-mono text-[10px] font-bold uppercase text-zinc-200 inline-flex items-center gap-1.5"
              >
                <Utensils className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                Digital Canteen
              </button>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 p-5 text-center space-y-1">
                <p className="font-mono text-xs uppercase text-zinc-300">
                  No Synced Canteen Orders for Current Session
                </p>
                <p className="text-xs text-zinc-500">
                  Global staff queue across all fan UIDs is not queried client-side; this panel listens to Firestore <code className="font-mono">/orders</code> for your operator account.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {orders.map((order, idx) => {
                  const statusMeta =
                    ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending;
                  return (
                    <div
                      key={order.id ?? `cmd-order-${idx}`}
                      className="rounded-xl border border-white/10 bg-black/35 px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <span className="font-mono text-xs font-bold text-white">
                          Order {order.id ? `#${order.id.slice(0, 8)}` : idx + 1}
                        </span>
                        <span
                          className={cn(
                            'ml-2 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase',
                            statusMeta.toneClass,
                          )}
                        >
                          {statusMeta.label}
                        </span>
                        <p className="text-xs text-zinc-400 mt-1">
                          {order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-cyan-300">
                        ${Number(order.total ?? 0).toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
