import { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Box,
  CheckCircle2,
  ClipboardList,
  Clock,
  DoorClosed,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  useOperationsMutations,
  useOperationsOverview,
  useOperationsStream,
} from '../hooks/useOperationsData';
import type {
  CrowdDensityLevel,
  EmergencyEventDto,
  IncidentCategory,
  IncidentDto,
  IncidentLifecycleStatus,
  IncidentSeverity,
  OperationalAlertDto,
  OperationalGateState,
  OperationalTaskDto,
  OperationsOverviewDto,
} from '../operationsTypes';
import { DataOriginBadge } from './DataOriginBadge';
import {
  Button,
  EmptyState,
  FormField,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';
import type { BackendUserRole } from '@/shared/types';

export type OperationsTabId =
  | 'overview'
  | 'crowd'
  | 'incidents'
  | 'emergency'
  | 'tasks_alerts'
  | 'timeline';

interface MatchdayOperationsCenterProps {
  stadiumId: string | null;
  stadiumCode?: string | null;
  backendRole: BackendUserRole | null;
  onInspectZoneIn3D?: (zoneCode: string) => void;
  overviewOverride?: OperationsOverviewDto | null;
}

const DENSITY_BAR_COLOR: Record<CrowdDensityLevel, string> = {
  LOW: 'bg-[#10B981]',
  MODERATE: 'bg-[#F59E0B]',
  HIGH: 'bg-[#F97316]',
  CRITICAL: 'bg-[#EF4444]',
  UNAVAILABLE: 'bg-zinc-600',
};

const INCIDENT_CATEGORIES: IncidentCategory[] = [
  'MEDICAL_EMERGENCY',
  'FIRE_SAFETY',
  'CROWD_CONGESTION',
  'LOST_PERSON',
  'SECURITY_ASSISTANCE',
  'INFRASTRUCTURE_FAILURE',
  'GATE_MALFUNCTION',
  'GENERAL_ASSISTANCE',
];

const SEVERITIES: IncidentSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const GATE_STATES: OperationalGateState[] = [
  'OPEN',
  'CONGESTED',
  'RESTRICTED',
  'CLOSED',
  'EMERGENCY_ONLY',
  'MAINTENANCE',
];

const NEXT_INCIDENT_ACTIONS: Record<IncidentLifecycleStatus, IncidentLifecycleStatus[]> = {
  REPORTED: ['ACKNOWLEDGED', 'ASSIGNED', 'REJECTED'],
  ACKNOWLEDGED: ['ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  ASSIGNED: ['IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  IN_PROGRESS: ['RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
  REJECTED: [],
};

export function MatchdayOperationsCenter({
  stadiumId,
  stadiumCode,
  backendRole,
  onInspectZoneIn3D,
  overviewOverride = null,
}: MatchdayOperationsCenterProps) {
  const [activeTab, setActiveTab] = useState<OperationsTabId>('overview');
  const [simScenario, setSimScenario] = useState('MATCHDAY_PEAK');
  const [gateUpdateCode, setGateUpdateCode] = useState('GATE-1');
  const [gateUpdateState, setGateUpdateState] = useState<OperationalGateState>('CONGESTED');
  const [gateReason, setGateReason] = useState('');

  const [incCategory, setIncCategory] = useState<IncidentCategory>('CROWD_CONGESTION');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('HIGH');
  const [incTitle, setIncTitle] = useState('');
  const [incZone, setIncZone] = useState('EAST-STAND');
  const [incDesc, setIncDesc] = useState('');

  const [emgType, setEmgType] = useState('EVACUATION_DRILL');
  const [emgTitle, setEmgTitle] = useState('');
  const [emgSimulation, setEmgSimulation] = useState(true);
  const [emgZones, setEmgZones] = useState('EAST-STAND');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskZone, setTaskZone] = useState('GATE-1');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const liveEnabled = Boolean(stadiumId && !overviewOverride);
  const overviewQuery = useOperationsOverview(stadiumId, liveEnabled);
  const { streamState } = useOperationsStream(stadiumId, liveEnabled);
  const mutations = useOperationsMutations(stadiumId);

  const overview = overviewOverride ?? overviewQuery.data ?? null;
  const canConfigure = backendRole === 'STAFF' || backendRole === 'COMMAND_ADMIN';
  const canEmergency = backendRole === 'INCIDENT_RESPONDER' || backendRole === 'COMMAND_ADMIN';
  const canLiveEmergency = backendRole === 'COMMAND_ADMIN';

  const handleError = (err: unknown) => {
    setFeedback(err instanceof Error ? err.message : 'Operational action failed.');
  };

  if (!stadiumId) {
    return (
      <EmptyState
        icon={<Activity className="w-5 h-5" aria-hidden="true" />}
        title="Select a Stadium Venue"
        description="Choose a registered stadium above to access real-time crowd monitoring, incident lifecycle management, and emergency routing."
      />
    );
  }

  if (liveEnabled && overviewQuery.isLoading && !overview) {
    return <SkeletonBlock rows={5} />;
  }

  const tabs: ReadonlyArray<{ id: OperationsTabId; label: string; icon: typeof Activity }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'crowd', label: 'Crowd & Gates', icon: Users },
    { id: 'incidents', label: `Incidents (${overview?.activeIncidents.length ?? 0})`, icon: AlertTriangle },
    { id: 'emergency', label: `Emergency (${overview?.activeEmergencies.length ?? 0})`, icon: Siren },
    { id: 'tasks_alerts', label: `Tasks & Alerts (${overview?.alerts.filter((a) => a.status !== 'RESOLVED').length ?? 0})`, icon: ClipboardList },
    { id: 'timeline', label: 'Timeline', icon: Clock },
  ];

  const activeAlerts = overview?.alerts.filter((a) => a.status !== 'RESOLVED') ?? [];

  return (
    <section className="space-y-4" aria-label="Phase 8 Matchday Operations Center">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            tone={
              overview?.operationalState === 'EMERGENCY_ACTIVE'
                ? 'error'
                : overview?.operationalState === 'SIMULATED_DRILL'
                  ? 'warning'
                  : overview?.operationalState === 'ELEVATED_ALERT'
                    ? 'warning'
                    : 'success'
            }
            dot
          >
            {overview?.operationalState ?? 'BACKEND_OFFLINE'}
          </StatusBadge>
          <DataOriginBadge origin={overview?.overallDataOrigin ?? 'UNAVAILABLE_DATA'} />
          <StatusBadge
            tone={streamState === 'connected' ? 'success' : streamState === 'reconnecting' ? 'warning' : 'neutral'}
            className="font-mono text-[10px]"
          >
            {streamState === 'connected' ? (
              <span className="inline-flex items-center gap-1"><Wifi className="w-3 h-3" /> SSE Live</span>
            ) : streamState === 'reconnecting' ? (
              'SSE Reconnecting...'
            ) : (
              <span className="inline-flex items-center gap-1"><WifiOff className="w-3 h-3" /> Polling Fallback</span>
            )}
          </StatusBadge>
        </div>

        {onInspectZoneIn3D && (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
            onClick={() => onInspectZoneIn3D(overview?.zones[0]?.zoneCode ?? 'EAST-STAND')}
          >
            Open 3D Crowd Overlay
          </Button>
        )}
      </div>

      {feedback && (
        <StatusBanner
          tone="info"
          title="Operations Notice"
          message={feedback}
        />
      )}

      {overviewQuery.isError && !overview && (
        <StatusBanner
          tone="warning"
          title="Spring Boot Operations API Unavailable"
          message="Could not reach /api/v1/operations/stadiums/{id}/overview. Verify PostgreSQL (:5433) and Spring Boot (:8080) are running."
        />
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Operations modules">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer',
                active
                  ? 'border-[#10B981] bg-[#10B981]/18 text-[#A7F3D0]'
                  : 'border-white/[0.12] bg-[#0B0E14] text-text-secondary hover:text-text-primary',
              )}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <SurfaceCard padding="md" className="space-y-1">
            <p className="text-[11px] font-mono uppercase text-text-secondary">Active Match</p>
            <p className="font-headline font-bold text-sm text-text-primary">
              {overview?.activeMatch?.title ?? 'No Active Persisted Match'}
            </p>
            <p className="text-xs text-text-secondary">
              {overview?.activeMatch?.matchCode ?? stadiumCode ?? 'Venue monitoring'}
            </p>
          </SurfaceCard>
          <SurfaceCard padding="md" className="space-y-1">
            <p className="text-[11px] font-mono uppercase text-text-secondary">Crowd Zones Tracked</p>
            <p className="font-headline font-bold text-2xl text-text-primary">
              {overview?.zones.length ?? 0}
            </p>
            <DataOriginBadge origin={overview?.overallDataOrigin ?? 'UNAVAILABLE_DATA'} />
          </SurfaceCard>
          <SurfaceCard padding="md" className="space-y-1">
            <p className="text-[11px] font-mono uppercase text-text-secondary">Open Incidents / Emergencies</p>
            <p className="font-headline font-bold text-2xl text-text-primary">
              {overview?.activeIncidents.length ?? 0} / {overview?.activeEmergencies.length ?? 0}
            </p>
            <p className="text-xs text-text-secondary">
              Active Alerts: {activeAlerts.length}
            </p>
          </SurfaceCard>
          <SurfaceCard padding="md" className="space-y-1">
            <p className="text-[11px] font-mono uppercase text-text-secondary">Verified Spatial Readiness</p>
            <p className="font-headline font-bold text-sm text-text-primary">
              {overview?.verifiedEmergencyExitCount ?? 0} Verified Gates • {overview?.totalFacilitiesCount ?? 0} Facilities
            </p>
            <p className="text-xs text-text-secondary">
              Nav Graph: {overview?.verifiedNavigationGraphAvailable ? 'Published' : 'Unavailable'}
            </p>
          </SurfaceCard>
        </div>
      )}

      {activeTab === 'crowd' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <SurfaceCard padding="md" className="lg:col-span-7 space-y-4">
            <SectionHeader
              eyebrow="Spatial Crowd Density"
              title="Zone Occupancy & Freshness"
              actions={<DataOriginBadge origin={overview?.overallDataOrigin ?? 'UNAVAILABLE_DATA'} />}
            />

            {(overview?.latestCrowdMeasurements.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Users className="w-5 h-5" aria-hidden="true" />}
                title="No Crowd Measurements Recorded"
                description="Real turnstile sensors are not connected. Trigger a clearly labeled SIMULATED_DATA scenario to preview density overlays and crowd-aware routing."
              />
            ) : (
              <div className="space-y-3">
                {overview!.latestCrowdMeasurements.map((m) => (
                  <div key={m.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-text-primary">{m.zoneCode}</span>
                        <DataOriginBadge origin={m.dataOrigin} />
                        <StatusBadge tone="neutral" className="text-[10px]">{m.freshnessStatus}</StatusBadge>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-text-secondary">
                          {m.occupancyCount.toLocaleString()} / {m.maxCapacity.toLocaleString()} ({m.densityPct}%)
                        </span>
                        {onInspectZoneIn3D && (
                          <button
                            type="button"
                            onClick={() => onInspectZoneIn3D(m.zoneCode)}
                            className="font-mono text-[10px] text-[#34D399] hover:underline cursor-pointer"
                          >
                            3D View
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all', DENSITY_BAR_COLOR[m.densityLevel])}
                        style={{ width: `${Math.min(100, Number(m.densityPct))}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap justify-between text-[11px] font-mono text-text-secondary">
                      <span>Queue: {m.queueLength}</span>
                      <span>In: {m.entryRatePerMin}/m • Out: {m.exitRatePerMin}/m</span>
                      <span>{m.densityLevel}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard padding="md" className="lg:col-span-5 space-y-5">
            {canConfigure && (
              <div className="space-y-3">
                <SectionHeader
                  eyebrow="Simulator (Clearly Labeled)"
                  title="Generate SIMULATED_DATA Snapshot"
                />
                <FormField label="Scenario Profile" id="ops-sim-scenario">
                  <select
                    id="ops-sim-scenario"
                    value={simScenario}
                    onChange={(e) => setSimScenario(e.target.value)}
                    className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-sm text-text-primary"
                  >
                    <option value="MATCHDAY_PEAK">Matchday Peak (Mixed High/Critical)</option>
                    <option value="INGRESS_SURGE">Ingress Gate Surge</option>
                    <option value="EVACUATION_DRILL">Evacuation Drill (Simulated)</option>
                    <option value="DISPERSAL">Post-Match Dispersal</option>
                  </select>
                </FormField>
                <Button
                  variant="secondary"
                  fullWidth
                  loading={mutations.simulateCrowd.isPending}
                  onClick={() => {
                    setFeedback(null);
                    void mutations.simulateCrowd
                      .mutateAsync(simScenario)
                      .then(() => setFeedback(`Simulated snapshot (${simScenario}) recorded as SIMULATED_DATA.`))
                      .catch(handleError);
                  }}
                >
                  Run Simulated Snapshot (SIMULATED_DATA)
                </Button>
              </div>
            )}

            <div className="space-y-3 border-t border-white/[0.08] pt-4">
              <SectionHeader eyebrow="Gate Control" title="Gate Operational Status" />
              <div className="grid grid-cols-2 gap-2">
                <FormField label="Gate Code" id="ops-gate-code">
                  <input
                    id="ops-gate-code"
                    value={gateUpdateCode}
                    onChange={(e) => setGateUpdateCode(e.target.value)}
                    className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
                  />
                </FormField>
                <FormField label="Status" id="ops-gate-status">
                  <select
                    id="ops-gate-status"
                    value={gateUpdateState}
                    onChange={(e) => setGateUpdateState(e.target.value as OperationalGateState)}
                    className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
                  >
                    {GATE_STATES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </FormField>
              </div>
              <input
                value={gateReason}
                onChange={(e) => setGateReason(e.target.value)}
                placeholder="Reason (e.g., Turnstile maintenance)"
                className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
              />
              <Button
                variant="primary"
                size="sm"
                fullWidth
                leftIcon={<DoorClosed className="w-3.5 h-3.5" aria-hidden="true" />}
                loading={mutations.updateGate.isPending}
                onClick={() => {
                  setFeedback(null);
                  void mutations.updateGate
                    .mutateAsync({
                      gateCode: gateUpdateCode,
                      operationalStatus: gateUpdateState,
                      reason: gateReason || null,
                    })
                    .then(() => setFeedback(`Gate ${gateUpdateCode} updated to ${gateUpdateState}.`))
                    .catch(handleError);
                }}
              >
                Update Gate Status
              </Button>

              {(overview?.gateStatuses.length ?? 0) > 0 && (
                <div className="space-y-1.5 pt-2">
                  {overview!.gateStatuses.map((g) => (
                    <div key={g.id} className="flex items-center justify-between text-xs font-mono rounded-lg bg-[#0B0E14] px-3 py-2 border border-white/[0.06]">
                      <span>{g.gateCode}</span>
                      <StatusBadge tone={g.operationalStatus === 'OPEN' ? 'success' : g.operationalStatus === 'CLOSED' ? 'error' : 'warning'}>
                        {g.operationalStatus}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </SurfaceCard>
        </div>
      )}

      {activeTab === 'incidents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <SurfaceCard padding="md" className="lg:col-span-5 space-y-3">
            <SectionHeader eyebrow="Incident Reporting" title="Report New Incident" />
            <div className="grid grid-cols-2 gap-2">
              <FormField label="Category" id="inc-cat">
                <select
                  id="inc-cat"
                  value={incCategory}
                  onChange={(e) => setIncCategory(e.target.value as IncidentCategory)}
                  className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-2.5 py-2 text-xs text-text-primary"
                >
                  {INCIDENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </FormField>
              <FormField label="Severity" id="inc-sev">
                <select
                  id="inc-sev"
                  value={incSeverity}
                  onChange={(e) => setIncSeverity(e.target.value as IncidentSeverity)}
                  className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-2.5 py-2 text-xs text-text-primary"
                >
                  {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </FormField>
            </div>
            <FormField label="Title" id="inc-title">
              <input
                id="inc-title"
                value={incTitle}
                onChange={(e) => setIncTitle(e.target.value)}
                placeholder="e.g., Medical assistance near East Stand Entry"
                className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-sm text-text-primary"
              />
            </FormField>
            <FormField label="Zone Code" id="inc-zone">
              <input
                id="inc-zone"
                value={incZone}
                onChange={(e) => setIncZone(e.target.value)}
                className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
              />
            </FormField>
            <FormField label="Details" id="inc-desc">
              <textarea
                id="inc-desc"
                rows={2}
                value={incDesc}
                onChange={(e) => setIncDesc(e.target.value)}
                className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
              />
            </FormField>
            <Button
              variant="primary"
              fullWidth
              disabled={!incTitle.trim()}
              loading={mutations.reportIncident.isPending}
              onClick={() => {
                void mutations.reportIncident
                  .mutateAsync({
                    category: incCategory,
                    severity: incSeverity,
                    title: incTitle.trim(),
                    description: incDesc.trim() || undefined,
                    zoneCode: incZone.trim() || undefined,
                  })
                  .then((inc) => {
                    setIncTitle('');
                    setIncDesc('');
                    setFeedback(`Reported ${inc.incidentCode} (${inc.status}).`);
                  })
                  .catch(handleError);
              }}
            >
              Submit Incident Report
            </Button>
          </SurfaceCard>

          <SurfaceCard padding="md" className="lg:col-span-7 space-y-3">
            <SectionHeader eyebrow="Lifecycle Management" title="Active Incidents" />
            {(overview?.activeIncidents.length ?? 0) === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="w-5 h-5" aria-hidden="true" />}
                title="No Open Incidents"
                description="All stadium incidents are resolved or none have been reported."
              />
            ) : (
              <div className="space-y-2.5">
                {overview!.activeIncidents.map((inc: IncidentDto) => (
                  <div key={inc.id} className="rounded-xl border border-white/[0.1] bg-[#0B0E14] p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">{inc.incidentCode}</span>
                        <StatusBadge tone={inc.severity === 'CRITICAL' ? 'error' : inc.severity === 'HIGH' ? 'warning' : 'info'}>
                          {inc.severity}
                        </StatusBadge>
                        <StatusBadge tone="neutral">{inc.status}</StatusBadge>
                      </div>
                      {inc.zoneCode && <span className="font-mono text-[11px] text-text-secondary">Zone: {inc.zoneCode}</span>}
                    </div>
                    <p className="text-sm font-semibold text-text-primary">{inc.title}</p>
                    <p className="text-xs text-text-secondary">{inc.category} • Assigned: {inc.assignedToUid ?? 'Unassigned'}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {NEXT_INCIDENT_ACTIONS[inc.status].map((next) => (
                        <Button
                          key={next}
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            if (next === 'ASSIGNED') {
                              void mutations.assignIncident
                                .mutateAsync({ incidentId: inc.id, assigneeUid: inc.assignedToUid ?? 'duty-responder' })
                                .catch(handleError);
                            } else {
                              void mutations.transitionIncident
                                .mutateAsync({ incidentId: inc.id, status: next })
                                .catch(handleError);
                            }
                          }}
                        >
                          {next}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {activeTab === 'emergency' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <SurfaceCard padding="md" className="lg:col-span-5 space-y-3">
            <SectionHeader eyebrow="Emergency Response" title="Activate Drill or Emergency" />
            <StatusBanner
              tone="warning"
              title="Provenance & Safety Boundary"
              message="Simulated evacuation drills are labeled SIMULATED and are never safety-certified official instructions. Real venue emergencies require COMMAND_ADMIN."
            />
            {canEmergency ? (
              <>
                <FormField label="Emergency Type" id="emg-type">
                  <input
                    id="emg-type"
                    value={emgType}
                    onChange={(e) => setEmgType(e.target.value)}
                    className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
                  />
                </FormField>
                <FormField label="Title" id="emg-title">
                  <input
                    id="emg-title"
                    value={emgTitle}
                    onChange={(e) => setEmgTitle(e.target.value)}
                    placeholder="e.g., East Concourse Controlled Egress Drill"
                    className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-sm text-text-primary"
                  />
                </FormField>
                <FormField label="Affected Zones (comma-separated)" id="emg-zones">
                  <input
                    id="emg-zones"
                    value={emgZones}
                    onChange={(e) => setEmgZones(e.target.value)}
                    className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
                  />
                </FormField>
                <label className="flex items-center gap-2 text-xs text-text-primary">
                  <input
                    type="checkbox"
                    checked={emgSimulation || !canLiveEmergency}
                    disabled={!canLiveEmergency}
                    onChange={(e) => setEmgSimulation(e.target.checked)}
                  />
                  <span>Simulated drill only (recommended; non-simulated requires COMMAND_ADMIN)</span>
                </label>
                <Button
                  variant="danger"
                  fullWidth
                  disabled={!emgTitle.trim()}
                  leftIcon={<Siren className="w-4 h-4" aria-hidden="true" />}
                  onClick={() => {
                    const zones = emgZones.split(',').map((z) => z.trim()).filter(Boolean);
                    void mutations.activateEmergency
                      .mutateAsync({
                        emergencyType: emgType,
                        title: emgTitle.trim(),
                        simulation: emgSimulation || !canLiveEmergency,
                        affectedZones: zones,
                        restrictedZones: zones,
                      })
                      .then((emg) => {
                        setEmgTitle('');
                        setFeedback(`Activated ${emg.emergencyCode}.`);
                      })
                      .catch(handleError);
                  }}
                >
                  {emgSimulation || !canLiveEmergency ? 'Activate SIMULATED Drill' : 'Activate LIVE Emergency'}
                </Button>
              </>
            ) : (
              <StatusBanner
                tone="info"
                title="Responder / Command Admin Required"
                message="Your role can view active emergency notices but cannot activate emergency events."
              />
            )}
          </SurfaceCard>

          <SurfaceCard padding="md" className="lg:col-span-7 space-y-3">
            <SectionHeader eyebrow="Evacuation Status" title="Active Emergencies & Exit Provenance" />
            {(overview?.activeEmergencies.length ?? 0) === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="w-5 h-5" aria-hidden="true" />}
                title="No Active Emergencies"
                description={`Verified spatial exits published: ${overview?.verifiedEmergencyExitCount ?? 0}.`}
              />
            ) : (
              <div className="space-y-3">
                {overview!.activeEmergencies.map((e: EmergencyEventDto) => (
                  <div key={e.id} className="rounded-xl border border-[#FF5D73]/40 bg-[#FF5D73]/10 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertOctagon className="w-4 h-4 text-[#FF8A9E]" />
                        <span className="font-mono text-xs font-bold text-white">{e.emergencyCode}</span>
                        <StatusBadge tone={e.simulation ? 'warning' : 'error'}>
                          {e.simulation ? 'SIMULATED' : 'LIVE'}
                        </StatusBadge>
                      </div>
                      <StatusBadge tone="neutral">{e.status}</StatusBadge>
                    </div>
                    <p className="text-sm font-semibold text-white">{e.title}</p>
                    <p className="text-xs text-text-secondary">{e.routeProvenanceNote}</p>
                    {canEmergency && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          void mutations.resolveEmergency
                            .mutateAsync({ emergencyId: e.id, status: 'RESOLVED' })
                            .catch(handleError);
                        }}
                      >
                        Mark Resolved
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {activeTab === 'tasks_alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <SurfaceCard padding="md" className="lg:col-span-6 space-y-3">
            <SectionHeader eyebrow="Staff Deployment" title="Operational Tasks" />
            {canConfigure && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Task title"
                  className="rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary sm:col-span-2"
                />
                <input
                  value={taskZone}
                  onChange={(e) => setTaskZone(e.target.value)}
                  placeholder="Zone/Gate"
                  className="rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
                />
                <input
                  value={taskAssignee}
                  onChange={(e) => setTaskAssignee(e.target.value)}
                  placeholder="Assignee UID (optional)"
                  className="rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary sm:col-span-2"
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!taskTitle.trim()}
                  onClick={() => {
                    void mutations.createTask
                      .mutateAsync({
                        title: taskTitle.trim(),
                        zoneCode: taskZone.trim() || undefined,
                        assigneeUid: taskAssignee.trim() || undefined,
                      })
                      .then(() => {
                        setTaskTitle('');
                        setTaskAssignee('');
                      })
                      .catch(handleError);
                  }}
                >
                  Assign Task
                </Button>
              </div>
            )}
            <div className="space-y-2">
              {(overview?.tasks ?? []).map((t: OperationalTaskDto) => (
                <div key={t.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-text-primary">{t.title}</p>
                    <p className="text-[11px] font-mono text-text-secondary">
                      {t.zoneCode ?? 'ALL'} • {t.shiftStatus} • {t.taskStatus}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {t.taskStatus === 'OPEN' && (
                      <Button variant="secondary" size="sm" onClick={() => void mutations.updateTask.mutateAsync({ taskId: t.id, status: 'ACKNOWLEDGED' })}>
                        Ack
                      </Button>
                    )}
                    {t.taskStatus !== 'COMPLETED' && (
                      <Button variant="primary" size="sm" onClick={() => void mutations.updateTask.mutateAsync({ taskId: t.id, status: 'COMPLETED' })}>
                        Complete
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </SurfaceCard>

          <SurfaceCard padding="md" className="lg:col-span-6 space-y-3">
            <SectionHeader eyebrow="Idempotent Alert Feed" title="Operational Alerts" />
            {activeAlerts.length === 0 ? (
              <EmptyState
                icon={<ShieldAlert className="w-5 h-5" aria-hidden="true" />}
                title="No Active Operational Alerts"
                description="Crowd density, gate congestion, and incident alerts deduplicate automatically inside cooldown windows."
              />
            ) : (
              <div className="space-y-2">
                {activeAlerts.map((a: OperationalAlertDto) => (
                  <div key={a.id} className="rounded-xl border border-white/[0.1] bg-[#0B0E14] p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                        <Radio className="w-3.5 h-3.5 text-[#FBBF24]" />
                        {a.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <DataOriginBadge origin={a.dataOrigin} />
                        <StatusBadge tone={a.severity === 'CRITICAL' ? 'error' : 'warning'}>{a.severity}</StatusBadge>
                      </div>
                    </div>
                    <p className="text-xs text-text-secondary">{a.message}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {a.status === 'ACTIVE' && (
                        <Button variant="secondary" size="sm" onClick={() => void mutations.acknowledgeAlert.mutateAsync(a.id)}>
                          Acknowledge
                        </Button>
                      )}
                      <Button variant="primary" size="sm" onClick={() => void mutations.resolveAlert.mutateAsync(a.id)}>
                        Resolve
                      </Button>
                      {a.zoneCode && onInspectZoneIn3D && (
                        <Button variant="ghost" size="sm" onClick={() => onInspectZoneIn3D(a.zoneCode!)}>
                          Inspect in 3D
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {activeTab === 'timeline' && (
        <SurfaceCard padding="md" className="space-y-3">
          <SectionHeader eyebrow="Audit Trail" title="Operational Activity Timeline" />
          {(overview?.timeline.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Clock className="w-5 h-5" aria-hidden="true" />}
              title="No Timeline Events Yet"
              description="Operational events, crowd updates, gate changes, incidents, and alert transitions will appear here chronologically."
            />
          ) : (
            <ul className="space-y-2">
              {overview!.timeline.map((ev) => (
                <li key={ev.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#34D399]">{ev.eventType}</span>
                      <DataOriginBadge origin={ev.dataOrigin} />
                    </div>
                    <p className="text-text-primary">{ev.summary}</p>
                  </div>
                  <span className="font-mono text-[10px] text-text-secondary">
                    {ev.actorRole ?? 'SYSTEM'} • {new Date(ev.createdAt).toLocaleTimeString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SurfaceCard>
      )}
    </section>
  );
}
