import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Pause,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  TELEMETRY_DATA_DISCLOSURE,
  canAccessOperatorControls,
  sortAlertsByPriority,
} from '@/features/matchday/matchdayUtils';
import { subscribeToAlerts, type Alert } from '@/lib/db';
import {
  Button,
  FilterPillGroup,
  PageHeader,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';

const INITIAL_SIMULATED_VOLUME = [42, 68, 54, 78, 86, 61, 38, 72, 55, 49, 82, 64];

const SAMPLE_GATE_FIXTURES = [
  { gate: 'GT_NORTH', statusLabel: 'Sample Nominal', waitLabel: '02m 14s (Demo)', tone: 'cyan' },
  { gate: 'GT_EAST', statusLabel: 'Sample Moderate', waitLabel: '08m 45s (Demo)', tone: 'amber' },
  { gate: 'GT_SOUTH', statusLabel: 'Sample Queue Stress', waitLabel: '15m 30s (Demo)', tone: 'rose' },
] as const;

export default function LiveDashboard() {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const simulatedAlert = useAppStore((state) => state.simulatedAlert);
  const triggerSimulatedAlert = useAppStore((state) => state.triggerSimulatedAlert);
  const clearSimulatedAlert = useAppStore((state) => state.clearSimulatedAlert);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);

  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertsSynced, setAlertsSynced] = useState(false);
  const [liveVolume, setLiveVolume] = useState<number[]>(INITIAL_SIMULATED_VOLUME);
  const [isPreviewRunning, setIsPreviewRunning] = useState(true);
  const [selectedDisplayMode, setSelectedDisplayMode] = useState<'alerts' | 'fixture'>('alerts');

  const isOperatorAuthorized = canAccessOperatorControls({
    backendSyncStatus,
    backendRole,
  });

  useEffect(() => {
    const unsubscribe = subscribeToAlerts((data) => {
      setAlerts(data);
      setAlertsSynced(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isPreviewRunning) return;
    const interval = setInterval(() => {
      setLiveVolume((current) => {
        const next = [...current];
        next.shift();
        next.push(Math.floor(Math.random() * 65) + 25);
        return next;
      });
    }, 900);
    return () => clearInterval(interval);
  }, [isPreviewRunning]);

  const sortedAlerts = useMemo(() => sortAlertsByPriority(alerts), [alerts]);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="Matchday Companion • Venue Updates"
        title="Stadium Alerts & Telemetry"
        description="Real Firestore security alert feeds remain cleanly isolated from static preview benchmarks. Unavailable live sensor streams are never reported as zero."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="success" icon={<Radio className="w-3 h-3" aria-hidden="true" />}>
              {TELEMETRY_DATA_DISCLOSURE.firestoreFeedLabel} (/alerts)
            </StatusBadge>
            <StatusBadge tone="warning">
              {TELEMETRY_DATA_DISCLOSURE.simulatedPreviewLabel}
            </StatusBadge>
          </div>
        }
        actions={
          <>
            {isOperatorAuthorized && (
              <>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => triggerSimulatedAlert()}
                  leftIcon={<AlertOctagon className="w-4 h-4" aria-hidden="true" />}
                >
                  Trigger Security Alert Drill
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setCurrentScreen('zenith')}
                  leftIcon={<ShieldCheck className="w-4 h-4 text-[#FFB547]" aria-hidden="true" />}
                >
                  Command Center
                </Button>
              </>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('venues')}
              leftIcon={<Building2 className="w-4 h-4 text-[#00D9FF]" aria-hidden="true" />}
            >
              Venue Explorer
            </Button>
          </>
        }
      />

      {!isOperatorAuthorized && (
        <SurfaceCard tone="default" padding="sm" className="flex items-start gap-3 text-xs text-text-secondary">
          <ShieldAlert className="w-4 h-4 text-[#00D9FF] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Operational alert drills and incident dispatch tools require an authenticated Spring Boot{' '}
            <code className="font-mono text-[#00D9FF]">STAFF</code> or{' '}
            <code className="font-mono text-[#00D9FF]">COMMAND_ADMIN</code> role.
          </span>
        </SurfaceCard>
      )}

      {simulatedAlert && (
        <div
          role="alert"
          className="rounded-2xl border border-[#FF5D73]/45 bg-[#FF5D73]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FFA8B4]">
              Local Operator Drill Active • {simulatedAlert.id}
            </span>
            <p className="text-sm font-bold text-text-primary">{simulatedAlert.title}</p>
            <p className="text-xs text-text-secondary">{simulatedAlert.details}</p>
          </div>
          {isOperatorAuthorized && (
            <Button variant="danger" size="sm" onClick={() => clearSimulatedAlert()}>
              Clear Drill
            </Button>
          )}
        </div>
      )}

      {/* Section 1: Real Persisted Firestore Alerts */}
      <SurfaceCard tone="default" padding="md" aria-labelledby="persisted-alerts-heading" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(130,144,168,0.16)] pb-4">
          <div>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#16C784]">
              Source: Firestore /alerts (status == active)
            </span>
            <h2
              id="persisted-alerts-heading"
              className="font-headline font-bold text-xl text-text-primary mt-0.5"
            >
              Persisted Stadium Alerts
            </h2>
          </div>

          <StatusBadge tone="neutral">
            {alertsSynced
              ? `${sortedAlerts.length} Active Alert(s)`
              : 'Connecting to Firestore Listener...'}
          </StatusBadge>
        </div>

        {sortedAlerts.length === 0 ? (
          <div className="rounded-2xl border border-[#16C784]/30 bg-[#16C784]/10 p-5 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#16C784] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-headline text-sm font-semibold text-[#D6FAEC]">
                Zero Active Firestore Alerts
              </p>
              <p className="text-xs text-text-secondary">
                {alertsSynced
                  ? 'The live Firestore alert subscription returned no active stadium incidents.'
                  : 'No active Firestore alert documents received in the current session.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedAlerts.map((alert, index) => (
              <article
                key={alert.id ?? `alert-${index}`}
                className={cn(
                  'rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
                  alert.priority === 'critical'
                    ? 'border-[#FF5D73]/45 bg-[#FF5D73]/12'
                    : alert.priority === 'high'
                      ? 'border-[#FFB547]/45 bg-[#FFB547]/12'
                      : 'border-[#00D9FF]/35 bg-[#00D9FF]/10',
                )}
              >
                <div className="flex items-start gap-3.5">
                  <AlertTriangle
                    className={cn(
                      'w-5 h-5 shrink-0 mt-0.5',
                      alert.priority === 'critical'
                        ? 'text-[#FF5D73]'
                        : alert.priority === 'high'
                          ? 'text-[#FFB547]'
                          : 'text-[#00D9FF]',
                    )}
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-headline font-semibold text-base text-text-primary">
                        {alert.title}
                      </h3>
                      <StatusBadge tone="neutral">{alert.priority} priority</StatusBadge>
                    </div>
                    <p className="text-xs text-text-secondary leading-relaxed">{alert.message}</p>
                  </div>
                </div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-text-secondary shrink-0">
                  Persisted Active Alert
                </span>
              </article>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Section 2: Explicitly Labeled Simulated Telemetry Preview */}
      <SurfaceCard
        tone="default"
        padding="md"
        className="border-[#FFB547]/30 space-y-6"
        aria-labelledby="simulated-telemetry-heading"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[rgba(130,144,168,0.16)] pb-4">
          <div className="space-y-1">
            <StatusBadge tone="warning">
              {TELEMETRY_DATA_DISCLOSURE.simulatedPreviewLabel}
            </StatusBadge>
            <h2
              id="simulated-telemetry-heading"
              className="font-headline font-bold text-xl text-text-primary pt-1"
            >
              Sample Operations Telemetry Preview (Static Fixture)
            </h2>
            <p className="text-xs text-text-secondary">
              Values below are synthetic demonstration figures and randomized preview bars — not live crowd counts, gate queues, or sensor streams.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsPreviewRunning((v) => !v)}
              leftIcon={
                isPreviewRunning ? (
                  <Pause className="w-3.5 h-3.5 text-[#FFB547]" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
                )
              }
            >
              {isPreviewRunning ? 'Pause Preview' : 'Resume Preview'}
            </Button>

            <FilterPillGroup
              ariaLabel="Simulated display mode"
              value={selectedDisplayMode}
              onChange={setSelectedDisplayMode}
              options={[
                { id: 'alerts', label: 'Gate Sample' },
                { id: 'fixture', label: 'Signal Sample' },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-4 space-y-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-text-secondary">
              Live Crowd Sensor Stream
            </span>
            <p className="font-mono text-lg font-bold text-text-primary">Unavailable</p>
            <p className="text-xs text-text-secondary">No telemetry ingestion backend attached</p>
          </div>
          <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-4 space-y-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#FFD796]">
              Sample Gate Fixture
            </span>
            <p className="font-mono text-lg font-bold text-text-primary">04 MIN (Demo)</p>
            <p className="text-xs text-text-secondary">Illustrative benchmark only</p>
          </div>
          <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-4 space-y-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#FFD796]">
              Sample VIP Fixture
            </span>
            <p className="font-mono text-lg font-bold text-text-primary">84% (Demo)</p>
            <p className="text-xs text-text-secondary">Not connected to turnstile sensors</p>
          </div>
          <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-4 space-y-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#7AE8BE]">
              Firestore Alert Channel
            </span>
            <p className="font-mono text-lg font-bold text-[#7AE8BE]">
              {sortedAlerts.length > 0 ? `${sortedAlerts.length} ACTIVE` : 'NOMINAL'}
            </p>
            <p className="text-xs text-text-secondary">Real Firestore listener status</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#FFD796] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#FFB547]" aria-hidden="true" />
                Sample Acoustic Waveform (Simulated Fixture)
              </span>
              <span className="font-mono text-[11px] text-text-secondary">
                {isPreviewRunning ? 'Animation Active' : 'Paused'}
              </span>
            </div>

            <div className="flex items-end gap-1.5 h-24 w-full justify-between pt-2">
              {liveVolume.map((val, i) => (
                <div
                  key={i}
                  className="w-full bg-white/[0.06] rounded-t-sm overflow-hidden flex flex-col justify-end h-full"
                >
                  <div
                    className={cn(
                      'w-full transition-all duration-300',
                      val > 80
                        ? 'bg-[#FFB547]'
                        : val > 50
                          ? 'bg-[#00D9FF]'
                          : 'bg-[#00D9FF]/40',
                    )}
                    style={{ height: `${val}%` }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#FFD796]">
                Sample Gate Queue Fixture ({selectedDisplayMode.toUpperCase()})
              </span>
              <span className="font-mono text-[11px] text-text-secondary">Static Placeholder</span>
            </div>

            <div className="space-y-2.5">
              {SAMPLE_GATE_FIXTURES.map((row) => (
                <div
                  key={row.gate}
                  className="rounded-xl border border-[rgba(130,144,168,0.16)] bg-surface-secondary/75 px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-xs font-bold text-text-primary block">
                      {row.gate}
                    </span>
                    <span className="font-mono text-[11px] text-text-secondary">
                      {row.statusLabel}
                    </span>
                  </div>
                  <span
                    className={cn(
                      'font-mono text-xs font-bold',
                      row.tone === 'rose'
                        ? 'text-[#FF5D73]'
                        : row.tone === 'amber'
                          ? 'text-[#FFB547]'
                          : 'text-[#00D9FF]',
                    )}
                  >
                    {row.waitLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SurfaceCard>
    </div>
  );
}
