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
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import {
  isOperationsAuthorized,
  resolveOperationalStadium,
  type StaffAuthSnapshot,
} from '@/features/staff/operationsUtils';
import { MatchdayOperationsCenter } from '@/features/operations/components/MatchdayOperationsCenter';
import { StadiumIntelligenceDashboard } from '@/features/analytics/components/StadiumIntelligenceDashboard';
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
import {
  Button,
  DataList,
  EmptyState,
  ErrorState,
  FormField,
  PageHeader,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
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

  const isAuthorized = isOperationsAuthorized({ backendRole, backendSyncStatus });

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(
    venueExplorerContext?.stadiumId ?? null,
  );
  const [commandWorkspaceTab, setCommandWorkspaceTab] = useState<'operations' | 'intelligence'>('operations');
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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-4">
        <SkeletonBlock rows={5} />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
        <SurfaceCard tone="elevated" padding="lg" className="border-[#FF5D73]/35 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF5D73]/15 border border-[#FF5D73]/35 flex items-center justify-center text-[#FFA8B4] shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <StatusBadge tone="error">
                {backendSyncStatus === 'authenticated' ? 'FORBIDDEN' : 'UNAUTHORIZED'} • Backend Role:{' '}
                {backendRole ?? 'UNAUTHENTICATED'} • Sync: {backendSyncStatus}
              </StatusBadge>
              <h1 className="font-headline font-bold text-2xl tracking-tight text-text-primary">
                Staff Command Center — Access Restricted
              </h1>
            </div>
          </div>

          <StatusBanner
            tone="error"
            title="Authenticated STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN Role Required"
            message={
              backendSyncError ||
              'Staff Command Center access is enforced using authoritative Spring Boot roles (STAFF, INCIDENT_RESPONDER, or COMMAND_ADMIN). Client UI role toggles never bypass operational security.'
            }
          />

          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setCurrentScreen('profile')}>
              Inspect Session Diagnostics
            </Button>
            <Button
              variant="secondary"
              leftIcon={<Compass className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
              onClick={() => setCurrentScreen('venues')}
            >
              Return to Venue Explorer
            </Button>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  const levelsCount = levelsQuery.data?.length ?? 0;
  const verifiedGatesCount = structureQuery.gates.length;
  const verifiedSectionsCount = structureQuery.sections.length;
  const verifiedFacilitiesCount = structureQuery.facilities.length;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
      <OperationsSubNav activeScreen="zenith" selectedStadium={effectiveStadium} />

      <SurfaceCard tone="elevated" padding="lg" className="relative overflow-hidden bg-[#101622] border-white/[0.10] sx-reveal">
        <div
          aria-hidden="true"
          className="sx-float-glow pointer-events-none -top-24 -right-24 absolute h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.16)_0%,transparent_70%)]"
        />
        <PageHeader
          eyebrow="Operations"
          title="Stadium Operations Command"
          description="Monitor crowd flow, incidents, gate status, and staff tasks synced with the 3D stadium."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <StadiumXLogo variant="icon" size="sm" decorative />
              <StatusBadge tone="info" icon={<LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />}>
                Staff Command Center
              </StatusBadge>
              <StatusBadge tone="success" icon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}>
                Verified Backend Role: {backendRole}
              </StatusBadge>
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="danger"
                leftIcon={<AlertOctagon className="w-4 h-4" aria-hidden="true" />}
                onClick={() => triggerSimulatedAlert()}
              >
                Trigger Local Drill Alert
              </Button>
              <Button
                variant="primary"
                leftIcon={<QrCode className="w-4 h-4" aria-hidden="true" />}
                onClick={() => setCurrentScreen('scan')}
              >
                Open Gate Scanner
              </Button>
            </div>
          }
          className="relative z-10 border-b-0 pb-0"
        />
      </SurfaceCard>

      <div
        className="inline-flex flex-wrap gap-1 rounded-full border border-white/[0.10] bg-[#101622] p-1"
        role="tablist"
        aria-label="Command workspace mode"
      >
        <button
          type="button"
          role="tab"
          aria-selected={commandWorkspaceTab === 'operations'}
          onClick={() => setCommandWorkspaceTab('operations')}
          className={`rounded-full px-4 py-1.5 font-mono text-xs font-semibold cursor-pointer transition-all duration-200 ${
            commandWorkspaceTab === 'operations'
              ? 'bg-[#10B981] text-[#04130D] shadow-[0_6px_16px_-6px_rgba(16,185,129,0.65)]'
              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          Matchday Operations Center
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={commandWorkspaceTab === 'intelligence'}
          onClick={() => setCommandWorkspaceTab('intelligence')}
          className={`rounded-full px-4 py-1.5 font-mono text-xs font-semibold cursor-pointer transition-all duration-200 ${
            commandWorkspaceTab === 'intelligence'
              ? 'bg-[#10B981] text-[#04130D] shadow-[0_6px_16px_-6px_rgba(16,185,129,0.65)]'
              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          Stadium Intelligence &amp; Forecasts
        </button>
      </div>

      {commandWorkspaceTab === 'operations' ? (
        <MatchdayOperationsCenter
          stadiumId={effectiveStadium?.id ?? null}
          stadiumCode={effectiveStadium?.code ?? null}
          backendRole={backendRole}
          onInspectZoneIn3D={(zoneCode) => {
            if (effectiveStadium) {
              setVenueExplorerContext({
                stadiumId: effectiveStadium.id,
                stadiumCode: effectiveStadium.code,
                initialViewMode: '3d',
                preferArchitectTwin: true,
                initialShowCrowdOverlay: true,
                sourceScreen: 'direct',
              });
            }
            addToast({
              title: '3D Crowd Overlay Requested',
              message: `Opening Venue Explorer focused on zone ${zoneCode}.`,
              type: 'info',
            });
            setCurrentScreen('venues');
          }}
        />
      ) : (
        <StadiumIntelligenceDashboard
          stadiumId={effectiveStadium?.id ?? null}
          stadiumCode={effectiveStadium?.code ?? null}
          backendRole={backendRole}
          onInspectZoneIn3D={(zoneCode) => {
            if (effectiveStadium) {
              setVenueExplorerContext({
                stadiumId: effectiveStadium.id,
                stadiumCode: effectiveStadium.code,
                initialViewMode: '3d',
                preferArchitectTwin: true,
                initialShowCrowdOverlay: true,
                sourceScreen: 'direct',
              });
            }
            addToast({
              title: '3D Intelligence Layer Requested',
              message: `Opening Venue Explorer focused on zone ${zoneCode}.`,
              type: 'info',
            });
            setCurrentScreen('venues');
          }}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 space-y-5">
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadium?.id ?? null}
            onSelectStadium={handleSelectStadium}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />

          <SurfaceCard tone="default" padding="md" className="space-y-4">
            <SectionHeader
              eyebrow="Spatial Readiness"
              title="Verified Venue Readiness"
              actions={
                effectiveStadium ? (
                  <StatusBadge tone="info" className="font-mono text-[10px]">
                    {effectiveStadium.code}
                  </StatusBadge>
                ) : undefined
              }
            />

            {stadiumsQuery.isError ? (
              <ErrorState
                title="Spring Venue Catalog Unavailable"
                message="Could not load stadiums from Spring Boot. Operational structure metrics remain unavailable."
              />
            ) : !effectiveStadium ? (
              <StatusBanner
                tone="info"
                title="No Stadium Selected"
                message="Select a registered stadium to review verified spatial readiness and 3D model status."
              />
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 text-xs text-text-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                    {effectiveStadium.city}, {effectiveStadium.country}
                  </span>
                  <span className="font-mono text-[11px]">
                    Cap: {effectiveStadium.totalCapacity?.toLocaleString() ?? 'Unavailable'}
                  </span>
                </div>

                <DataList
                  columns={2}
                  items={[
                    { id: 'levels', label: 'Levels', value: levelsCount },
                    { id: 'gates', label: 'Verified Gates', value: verifiedGatesCount },
                    { id: 'sections', label: 'Verified Stands', value: verifiedSectionsCount },
                    { id: 'facilities', label: 'Facilities', value: verifiedFacilitiesCount },
                  ]}
                />

                <SurfaceCard tone="subtle" padding="sm" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                      CRS Reference
                    </span>
                    {crsQuery.data?.coordinateReference ? (
                      <VenueProvenanceBadge
                        status={crsQuery.data.coordinateReference.provenanceStatus}
                        compact
                      />
                    ) : (
                      <StatusBadge tone="warning" className="font-mono text-[10px] uppercase">
                        Unpublished
                      </StatusBadge>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                      3D Digital Twin
                    </span>
                    {publishedModelQuery.data ? (
                      <StatusBadge tone="success" className="font-mono text-[10px]">
                        v{publishedModelQuery.data.modelVersion} PUBLISHED
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="warning" className="font-mono text-[10px] uppercase">
                        Not Yet Published
                      </StatusBadge>
                    )}
                  </div>
                </SurfaceCard>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth
                    leftIcon={<Layers className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                    onClick={() => setCurrentScreen('venues')}
                  >
                    Explorer
                  </Button>
                  <Button
                    variant="violet"
                    size="sm"
                    fullWidth
                    leftIcon={<Box className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => setCurrentScreen('model-governance')}
                  >
                    Governance
                  </Button>
                </div>
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard tone="subtle" padding="md" className="space-y-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-primary">
              Telemetry &amp; Staffing Status
            </h2>
            <p className="text-xs text-text-secondary leading-relaxed">
              Live crowd density sensors, gate turnstile counters, parking bays, and staff roster counts have no connected backend telemetry endpoints and remain hidden rather than fabricated.
            </p>
          </SurfaceCard>
        </aside>

        <div className="lg:col-span-8 space-y-6">
          <SurfaceCard tone="default" padding="md" className="space-y-5">
            <SectionHeader
              eyebrow="Firestore /alerts"
              title="Active Stadium Incidents"
              subtitle="Persisted Firestore /alerts stream sorted by operational severity."
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    tone={alertsConnected ? 'success' : 'neutral'}
                    dot
                    className="font-mono text-[10px] uppercase"
                  >
                    {alertsConnected
                      ? `${sortedAlerts.length} Active`
                      : 'Listening for Firestore /alerts'}
                  </StatusBadge>
                  <Button variant="secondary" size="sm" onClick={() => setCurrentScreen('live')}>
                    Open Live Feed
                  </Button>
                </div>
              }
            />

            {sortedAlerts.length === 0 ? (
              <StatusBanner
                tone="success"
                title="All Monitored Channels Nominal (0 Active Incidents)"
                message="No active incident documents are currently returned from Firestore /alerts."
                action={<CheckCircle2 className="w-5 h-5 text-[#7AE8BE]" aria-hidden="true" />}
              />
            ) : (
              <div className="space-y-3">
                {sortedAlerts.map((alert, idx) => (
                  <SurfaceCard
                    key={alert.id ?? `cmd-alert-${idx}`}
                    tone="subtle"
                    padding="sm"
                    className={
                      alert.priority === 'critical'
                        ? 'border-[#FF5D73]/45 bg-[#FF5D73]/10'
                        : alert.priority === 'high'
                          ? 'border-[#FFB547]/45 bg-[#FFB547]/10'
                          : 'border-[#10B981]/30 bg-[#10B981]/8'
                    }
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className={
                          alert.priority === 'critical'
                            ? 'w-5 h-5 shrink-0 mt-0.5 text-[#FFA8B4]'
                            : alert.priority === 'high'
                              ? 'w-5 h-5 shrink-0 mt-0.5 text-[#FFD796]'
                              : 'w-5 h-5 shrink-0 mt-0.5 text-[#6EE7B7]'
                        }
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-headline font-semibold text-sm text-text-primary">
                            {alert.title}
                          </h3>
                          <StatusBadge
                            tone={
                              alert.priority === 'critical'
                                ? 'error'
                                : alert.priority === 'high'
                                  ? 'warning'
                                  : 'info'
                            }
                            className="font-mono text-[10px] uppercase"
                          >
                            {alert.priority}
                          </StatusBadge>
                        </div>
                        <p className="text-xs text-text-secondary leading-relaxed">
                          {alert.message}
                        </p>
                      </div>
                    </div>
                  </SurfaceCard>
                ))}
              </div>
            )}

            <SurfaceCard tone="subtle" padding="sm" className="space-y-3">
              <form onSubmit={handleDispatchAlert} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-primary">
                    Publish Persisted Alert to Firestore (/alerts)
                  </span>
                  <span className="font-mono text-[10px] text-text-secondary">
                    Requires Firestore write authorization
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <FormField id="cmd-alert-title" label="Alert Title" className="sm:col-span-2">
                    <input
                      id="cmd-alert-title"
                      type="text"
                      required
                      aria-label="Incident alert title"
                      placeholder="Alert title (e.g. Gate South Inspection)"
                      value={alertTitle}
                      onChange={(e) => setAlertTitle(e.target.value)}
                      className="w-full min-h-10 rounded-xl bg-surface-primary border border-white/[0.12] px-3 py-2 text-xs text-text-primary placeholder:text-text-secondary/75 focus:outline-none focus:border-[#10B981]/60"
                    />
                  </FormField>
                  <FormField id="cmd-alert-priority" label="Priority">
                    <select
                      id="cmd-alert-priority"
                      aria-label="Incident alert priority"
                      value={alertPriority}
                      onChange={(e) => setAlertPriority(e.target.value as AlertPriority)}
                      className="w-full min-h-10 rounded-xl bg-surface-primary border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus:border-[#10B981]/60"
                    >
                      <option value="low">Low Priority</option>
                      <option value="medium">Medium Priority</option>
                      <option value="high">High Priority</option>
                      <option value="critical">Critical Priority</option>
                    </select>
                  </FormField>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <FormField id="cmd-alert-message" label="Advisory Message" className="flex-1">
                    <input
                      id="cmd-alert-message"
                      type="text"
                      required
                      aria-label="Incident alert message"
                      placeholder="Operational details or concourse advisory..."
                      value={alertMessage}
                      onChange={(e) => setAlertMessage(e.target.value)}
                      className="w-full min-h-10 rounded-xl bg-surface-primary border border-white/[0.12] px-3 py-2 text-xs text-text-primary placeholder:text-text-secondary/75 focus:outline-none focus:border-[#10B981]/60"
                    />
                  </FormField>
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={isCreatingAlert}
                    leftIcon={<Send className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                    className="shrink-0"
                  >
                    {isCreatingAlert ? 'Writing...' : 'Broadcast Alert'}
                  </Button>
                </div>

                {alertSubmitFeedback && (
                  <StatusBanner
                    tone={alertSubmitFeedback.type === 'error' ? 'error' : 'success'}
                    title={alertSubmitFeedback.type === 'error' ? 'Alert Write Failed' : 'Alert Broadcasted'}
                    message={alertSubmitFeedback.text}
                  />
                )}
              </form>
            </SurfaceCard>
          </SurfaceCard>

          <SurfaceCard tone="default" padding="md" className="space-y-4">
            <SectionHeader
              eyebrow="UID Fulfillment"
              title="Operator Canteen Queue (Signed-In UID Listener)"
              actions={
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Utensils className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                  onClick={() => setCurrentScreen('canteen')}
                >
                  Digital Canteen
                </Button>
              }
            />

            {orders.length === 0 ? (
              <EmptyState
                icon={<PackageCheck className="w-5 h-5" aria-hidden="true" />}
                title="No Synced Canteen Orders for Current Session"
                description="Global staff queue across all fan UIDs is not queried client-side; this panel listens to Firestore /orders for your operator account."
              />
            ) : (
              <div className="space-y-2.5">
                {orders.map((order, idx) => {
                  const statusMeta =
                    ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending;
                  return (
                    <SurfaceCard
                      key={order.id ?? `cmd-order-${idx}`}
                      tone="subtle"
                      padding="sm"
                      className="flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-text-primary">
                            Order {order.id ? `#${order.id.slice(0, 8)}` : idx + 1}
                          </span>
                          <StatusBadge
                            tone="neutral"
                            className={statusMeta.toneClass}
                          >
                            {statusMeta.label}
                          </StatusBadge>
                        </div>
                        <p className="text-xs text-text-secondary mt-1">
                          {order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#34D399]">
                        ${Number(order.total ?? 0).toFixed(2)}
                      </span>
                    </SurfaceCard>
                  );
                })}
              </div>
            )}
          </SurfaceCard>
        </div>
      </div>
    </div>
  );
}
