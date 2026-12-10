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

  // Real persisted Firestore subscription (/alerts where status == 'active')
  useEffect(() => {
    const unsubscribe = subscribeToAlerts((data) => {
      setAlerts(data);
      setAlertsSynced(true);
    });
    return () => unsubscribe();
  }, []);

  // Explicitly labeled simulated preview equalizer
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
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Header Banner */}
      <section className="sx-surface rounded-3xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-200">
              <Radio className="w-3 h-3" aria-hidden="true" />
              {TELEMETRY_DATA_DISCLOSURE.firestoreFeedLabel} (/alerts)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
              Simulated Preview Isolated Below
            </span>
          </div>
          <h1 className="font-headline font-black text-3xl md:text-4xl uppercase tracking-tight text-white">
            Stadium Alerts &amp; Telemetry
          </h1>
          <p className="text-xs md:text-sm text-zinc-400 leading-relaxed">
            Real Firestore security alert subscriptions are separated from illustrative fixture preview cards. Static sample metrics are never reported as live stadium sensors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isOperatorAuthorized && (
            <>
              <button
                type="button"
                onClick={() => triggerSimulatedAlert()}
                className="px-4 py-2.5 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-xs font-mono font-bold uppercase tracking-wider text-rose-100 transition-colors inline-flex items-center gap-2"
              >
                <AlertOctagon className="w-4 h-4" aria-hidden="true" />
                Trigger Security Alert Drill
              </button>
              <button
                type="button"
                onClick={() => setCurrentScreen('zenith')}
                className="px-4 py-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-mono font-bold uppercase tracking-wider text-amber-200 transition-colors inline-flex items-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Command Center
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setCurrentScreen('venues')}
            className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 transition-colors inline-flex items-center gap-2"
          >
            <Building2 className="w-4 h-4 text-cyan-300" aria-hidden="true" />
            Venue Explorer
          </button>
        </div>
      </section>

      {/* Role-Gated Operational Drill Notice */}
      {!isOperatorAuthorized && (
        <div className="sx-surface rounded-2xl p-4 border-white/10 flex items-start gap-3 text-xs text-zinc-300">
          <ShieldAlert className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Operational alert drills and incident dispatch tools require an authenticated Spring Boot <code className="font-mono text-cyan-300">STAFF</code> or <code className="font-mono text-cyan-300">COMMAND_ADMIN</code> role.
          </span>
        </div>
      )}

      {/* Active Simulated Drill Banner (when triggered by operator) */}
      {simulatedAlert && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/45 bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-rose-300">
              Local Operator Drill Active • {simulatedAlert.id}
            </span>
            <p className="text-sm font-bold text-white">{simulatedAlert.title}</p>
            <p className="text-xs text-rose-100/90">{simulatedAlert.details}</p>
          </div>
          {isOperatorAuthorized && (
            <button
              type="button"
              onClick={() => clearSimulatedAlert()}
              className="px-3.5 py-2 rounded-xl border border-rose-300/40 bg-rose-500/20 text-xs font-mono font-bold uppercase tracking-wider text-rose-100 hover:bg-rose-500/30 self-start sm:self-center"
            >
              Clear Drill
            </button>
          )}
        </div>
      )}

      {/* Section 1: Real Persisted Firestore Alerts */}
      <section className="sx-surface rounded-3xl p-6 space-y-5" aria-labelledby="persisted-alerts-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300">
              Source: Firestore /alerts (status == active)
            </span>
            <h2
              id="persisted-alerts-heading"
              className="font-headline font-black text-xl text-white uppercase tracking-tight mt-1"
            >
              Persisted Stadium Alerts
            </h2>
          </div>

          <span className="rounded-full border border-white/15 bg-black/45 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
            {alertsSynced
              ? `${sortedAlerts.length} Active Alert(s)`
              : 'Connecting to Firestore Listener...'}
          </span>
        </div>

        {sortedAlerts.length === 0 ? (
          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/15 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-emerald-200">
                  Zero Active Firestore Alerts
                </p>
                <p className="text-xs text-zinc-400">
                  {alertsSynced
                    ? 'The live Firestore alert subscription returned no active stadium incidents.'
                    : 'No active Firestore alert documents received in the current session.'}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedAlerts.map((alert, index) => (
              <article
                key={alert.id ?? `alert-${index}`}
                className={cn(
                  'rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
                  alert.priority === 'critical'
                    ? 'border-rose-400/45 bg-rose-950/25'
                    : alert.priority === 'high'
                      ? 'border-amber-400/45 bg-amber-950/20'
                      : 'border-cyan-400/30 bg-cyan-950/15',
                )}
              >
                <div className="flex items-start gap-3.5">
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
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-headline font-bold text-base text-white">
                        {alert.title}
                      </h3>
                      <span className="rounded-full border border-white/15 bg-black/50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-zinc-200">
                        {alert.priority} priority
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">{alert.message}</p>
                  </div>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 shrink-0">
                  Persisted Active Alert
                </span>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Explicitly Labeled Simulated Telemetry Preview */}
      <section
        className="sx-surface rounded-3xl p-6 space-y-6 border-amber-400/25"
        aria-labelledby="simulated-telemetry-heading"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
              {TELEMETRY_DATA_DISCLOSURE.simulatedPreviewLabel}
            </span>
            <h2
              id="simulated-telemetry-heading"
              className="font-headline font-black text-xl text-white uppercase tracking-tight"
            >
              Sample Operations Telemetry Preview (Static Fixture)
            </h2>
            <p className="text-xs text-zinc-400">
              Values below are synthetic UI demonstration figures and randomized preview bars—not live crowd counts, gate queues, or sensor streams.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPreviewRunning((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 inline-flex items-center gap-2"
            >
              {isPreviewRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  Pause Preview
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                  Resume Preview
                </>
              )}
            </button>
            <div className="flex rounded-xl border border-white/15 bg-black/50 p-1">
              <button
                type="button"
                aria-pressed={selectedDisplayMode === 'alerts'}
                onClick={() => setSelectedDisplayMode('alerts')}
                className={cn(
                  'px-3 py-1 rounded-lg text-[10px] font-mono font-bold uppercase',
                  selectedDisplayMode === 'alerts'
                    ? 'bg-cyan-400 text-black'
                    : 'text-zinc-400 hover:text-white',
                )}
              >
                Gate Sample
              </button>
              <button
                type="button"
                aria-pressed={selectedDisplayMode === 'fixture'}
                onClick={() => setSelectedDisplayMode('fixture')}
                className={cn(
                  'px-3 py-1 rounded-lg text-[10px] font-mono font-bold uppercase',
                  selectedDisplayMode === 'fixture'
                    ? 'bg-cyan-400 text-black'
                    : 'text-zinc-400 hover:text-white',
                )}
              >
                Signal Sample
              </button>
            </div>
          </div>
        </div>

        {/* Simulated Summary Metrics (Explicitly labeled unavailable live feed) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Live Crowd Sensor Stream
            </span>
            <p className="font-mono text-lg font-bold text-zinc-200">Unavailable</p>
            <p className="text-[11px] text-zinc-500">No telemetry ingestion backend attached</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
              Sample Gate Fixture
            </span>
            <p className="font-mono text-lg font-bold text-white">04 MIN (Demo)</p>
            <p className="text-[11px] text-zinc-500">Illustrative benchmark only</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
              Sample VIP Fixture
            </span>
            <p className="font-mono text-lg font-bold text-white">84% (Demo)</p>
            <p className="text-[11px] text-zinc-500">Not connected to turnstile sensors</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
              Firestore Alert Channel
            </span>
            <p className="font-mono text-lg font-bold text-emerald-200">
              {sortedAlerts.length > 0 ? `${sortedAlerts.length} ACTIVE` : 'NOMINAL'}
            </p>
            <p className="text-[11px] text-zinc-500">Real Firestore listener status</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Simulated Audio Equalizer Widget */}
          <div className="rounded-2xl border border-white/10 bg-black/40 p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
                <Activity className="w-4 h-4 text-amber-300" aria-hidden="true" />
                Sample Acoustic Waveform (Simulated Fixture)
              </span>
              <span className="font-mono text-[10px] text-zinc-400">
                {isPreviewRunning ? 'Animation Active' : 'Paused'}
              </span>
            </div>

            <div className="flex items-end gap-1.5 h-24 w-full justify-between pt-2">
              {liveVolume.map((val, i) => (
                <div
                  key={i}
                  className="w-full bg-white/5 rounded-t-sm overflow-hidden flex flex-col justify-end h-full"
                >
                  <div
                    className={cn(
                      'w-full transition-all duration-300',
                      val > 80
                        ? 'bg-amber-400'
                        : val > 50
                          ? 'bg-cyan-400'
                          : 'bg-cyan-800',
                    )}
                    style={{ height: `${val}%` }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Sample Gate Throughput List */}
          <div className="rounded-2xl border border-white/10 bg-black/40 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-200">
                Sample Gate Queue Fixture ({selectedDisplayMode.toUpperCase()})
              </span>
              <span className="font-mono text-[10px] text-zinc-400">Static Placeholder</span>
            </div>

            <div className="space-y-2.5">
              {SAMPLE_GATE_FIXTURES.map((row) => (
                <div
                  key={row.gate}
                  className="rounded-xl border border-white/10 bg-black/45 px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-xs font-bold text-white block">
                      {row.gate}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">{row.statusLabel}</span>
                  </div>
                  <span
                    className={cn(
                      'font-mono text-xs font-bold',
                      row.tone === 'rose'
                        ? 'text-rose-300'
                        : row.tone === 'amber'
                          ? 'text-amber-300'
                          : 'text-cyan-300',
                    )}
                  >
                    {row.waitLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
