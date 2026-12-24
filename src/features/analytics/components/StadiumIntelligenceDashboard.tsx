import { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Box,
  Download,
  Lightbulb,
  LineChart,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { downloadAnalyticsCsv } from '../analyticsApi';
import { useAnalyticsDashboard, useAnalyticsMutations } from '../hooks/useAnalyticsData';
import type {
  AnalyticsDataOrigin,
  AnalyticsFilterParams,
  CrowdForecastDto,
  RecommendationDto,
  StadiumIntelligenceDashboardDto,
  ThresholdConfigDto,
} from '../analyticsTypes';
import {
  DistributionBarList,
  GatePerformanceBars,
  OccupancyAndForecastChart,
  ZoneHeatmapGrid,
} from './AnalyticsCharts';
import { AnalyticsOriginBadge } from './AnalyticsOriginBadge';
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

type IntelTab = 'overview' | 'forecasting' | 'recommendations' | 'history' | 'thresholds';

interface StadiumIntelligenceDashboardProps {
  stadiumId: string | null;
  stadiumCode?: string | null;
  backendRole: BackendUserRole | null;
  onInspectZoneIn3D?: (zoneCode: string) => void;
  dashboardOverride?: StadiumIntelligenceDashboardDto | null;
}

export function StadiumIntelligenceDashboard({
  stadiumId,
  stadiumCode,
  backendRole,
  onInspectZoneIn3D,
  dashboardOverride = null,
}: StadiumIntelligenceDashboardProps) {
  const [activeTab, setActiveTab] = useState<IntelTab>('overview');
  const [filter, setFilter] = useState<AnalyticsFilterParams>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [thresholdMetric, setThresholdMetric] = useState('PREDICTED_ZONE_DENSITY_PCT');
  const [thresholdWarn, setThresholdWarn] = useState('75');
  const [thresholdCrit, setThresholdCrit] = useState('90');
  const [thresholdCooldown, setThresholdCooldown] = useState('15');

  const isAdmin = backendRole === 'COMMAND_ADMIN';
  const liveEnabled = Boolean(stadiumId && !dashboardOverride);
  const dashQuery = useAnalyticsDashboard(stadiumId, filter, liveEnabled);
  const mutations = useAnalyticsMutations(stadiumId);

  const dash = dashboardOverride ?? dashQuery.data ?? null;

  const handleExportCsv = async () => {
    if (!stadiumId) return;
    setExporting(true);
    setFeedback(null);
    try {
      const csv = await downloadAnalyticsCsv(stadiumId, filter);
      if (typeof window !== 'undefined' && typeof Blob !== 'undefined') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `stadiumx-${stadiumCode ?? 'venue'}-analytics.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }
      setFeedback('Exported filtered historical occupancy CSV.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to export analytics CSV.');
    } finally {
      setExporting(false);
    }
  };

  if (!stadiumId) {
    return (
      <EmptyState
        icon={<BarChart3 className="w-5 h-5" aria-hidden="true" />}
        title="Select a Stadium Venue"
        description="Choose a registered stadium to explore occupancy analytics, deterministic crowd forecasts, and advisory recommendations."
      />
    );
  }

  if (liveEnabled && dashQuery.isLoading && !dash) {
    return <SkeletonBlock rows={6} />;
  }

  const tabs: ReadonlyArray<{ id: IntelTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Analytics Overview', icon: BarChart3 },
    { id: 'forecasting', label: `Forecasts (${dash?.forecasts.length ?? 0})`, icon: LineChart },
    { id: 'recommendations', label: `Recommendations (${dash?.recommendations.length ?? 0})`, icon: Lightbulb },
    { id: 'history', label: 'Matchday History', icon: Ticket },
    { id: 'thresholds', label: 'Thresholds', icon: SlidersHorizontal },
  ];

  return (
    <section className="space-y-4" aria-label="Stadium Intelligence and Predictive Analytics">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <AnalyticsOriginBadge origin={dash?.overallDataOrigin ?? 'UNAVAILABLE_DATA'} />
          {dash?.containsMixedOrigins && (
            <StatusBadge tone="warning" className="font-mono text-[10px]">
              MIXED ORIGINS FLAGGED
            </StatusBadge>
          )}
          <StatusBadge tone="info" className="font-mono text-[10px]">
            {dash?.forecastingModelLabel ?? 'BASELINE_EMA_TREND_V1 (Not ML-Trained)'}
          </StatusBadge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={exporting}
            leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
            onClick={() => void handleExportCsv()}
          >
            Export CSV
          </Button>
          {onInspectZoneIn3D && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
              onClick={() => onInspectZoneIn3D(dash?.zoneHeatmap[0]?.zoneCode ?? 'EAST-STAND')}
            >
              3D Intelligence Layers
            </Button>
          )}
        </div>
      </div>

      {/* Filters Row */}
      <SurfaceCard padding="sm" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <FormField id="intel-zone-filter" label="Zone Filter">
          <input
            id="intel-zone-filter"
            value={filter.zoneCode ?? ''}
            onChange={(e) => setFilter((f) => ({ ...f, zoneCode: e.target.value || undefined }))}
            placeholder="All zones (e.g., EAST-STAND)"
            className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-1.5 text-xs font-mono text-text-primary"
          />
        </FormField>
        <FormField id="intel-origin-filter" label="Data Origin">
          <select
            id="intel-origin-filter"
            value={filter.dataOrigin ?? ''}
            onChange={(e) =>
              setFilter((f) => ({ ...f, dataOrigin: (e.target.value || undefined) as AnalyticsDataOrigin | undefined }))
            }
            className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-1.5 text-xs font-mono text-text-primary"
          >
            <option value="">All Origins</option>
            <option value="LIVE_DATA">LIVE_DATA</option>
            <option value="HISTORICAL_DATA">HISTORICAL_DATA</option>
            <option value="SIMULATED_DATA">SIMULATED_DATA</option>
            <option value="ESTIMATED_DATA">ESTIMATED_DATA</option>
          </select>
        </FormField>
        <FormField id="intel-from-filter" label="From (ISO Date)">
          <input
            id="intel-from-filter"
            type="date"
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                from: e.target.value ? `${e.target.value}T00:00:00Z` : undefined,
              }))
            }
            className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-1.5 text-xs font-mono text-text-primary"
          />
        </FormField>
        <FormField id="intel-to-filter" label="To (ISO Date)">
          <input
            id="intel-to-filter"
            type="date"
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                to: e.target.value ? `${e.target.value}T23:59:59Z` : undefined,
              }))
            }
            className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-1.5 text-xs font-mono text-text-primary"
          />
        </FormField>
      </SurfaceCard>

      {feedback && <StatusBanner tone="info" title="Analytics Notice" message={feedback} />}

      {dashQuery.isError && !dash && (
        <StatusBanner
          tone="warning"
          title="Analytics Endpoint Unavailable"
          message="Could not reach /api/v1/analytics/stadiums/{id}/dashboard. Start PostgreSQL (:5433) and Spring Boot (:8080) to view persisted intelligence."
        />
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Analytics sections">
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
        <div className="space-y-4">
          {/* KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <SurfaceCard padding="md" className="space-y-1">
              <p className="text-[11px] font-mono uppercase text-text-secondary">Avg / Peak Occupancy</p>
              <p className="font-headline font-bold text-xl text-text-primary">
                {dash?.averageOccupancyPct ?? 0}% / {dash?.peakOccupancyPct ?? 0}%
              </p>
              <p className="text-[11px] text-text-secondary">Samples: {dash?.totalCrowdSamples ?? 0}</p>
            </SurfaceCard>
            <SurfaceCard padding="md" className="space-y-1">
              <p className="text-[11px] font-mono uppercase text-text-secondary">Ticketing &amp; Seat Inventory</p>
              <p className="font-headline font-bold text-xl text-text-primary">
                {dash?.ticketing.bookedSeatsCount ?? 0} / {dash?.ticketing.publishedSeatsTotal ?? 0}
              </p>
              <p className="text-[11px] text-text-secondary">
                Revenue: ${((dash?.ticketing.grossRevenueCents ?? 0) / 100).toFixed(2)} • Issued: {dash?.ticketing.issuedTicketsCount ?? 0}
              </p>
            </SurfaceCard>
            <SurfaceCard padding="md" className="space-y-1">
              <p className="text-[11px] font-mono uppercase text-text-secondary">Incidents / Avg Resolution</p>
              <p className="font-headline font-bold text-xl text-text-primary">
                {dash?.incidents.totalIncidents ?? 0} ({dash?.incidents.averageResolutionMinutes ?? 0}m)
              </p>
              <p className="text-[11px] text-text-secondary">
                Open: {dash?.incidents.openIncidents ?? 0} • Drills: {dash?.emergencies.simulatedDrills ?? 0}
              </p>
            </SurfaceCard>
            <SurfaceCard padding="md" className="space-y-1">
              <p className="text-[11px] font-mono uppercase text-text-secondary">Staff Task Completion</p>
              <p className="font-headline font-bold text-xl text-text-primary">
                {dash?.staffTasks.completionRatePct ?? 0}%
              </p>
              <p className="text-[11px] text-text-secondary">
                Completed: {dash?.staffTasks.completedTasks ?? 0} / {dash?.staffTasks.totalTasks ?? 0}
              </p>
            </SurfaceCard>
          </div>

          <OccupancyAndForecastChart
            trends={dash?.occupancyTrends ?? []}
            forecasts={dash?.forecasts ?? []}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <SurfaceCard padding="md" className="lg:col-span-7 space-y-3">
              <SectionHeader eyebrow="Spatial Heatmap" title="Crowd Density by Zone" />
              <ZoneHeatmapGrid cells={dash?.zoneHeatmap ?? []} onSelectZone={onInspectZoneIn3D} />
            </SurfaceCard>

            <SurfaceCard padding="md" className="lg:col-span-5 space-y-4">
              <SectionHeader eyebrow="Gate & Incident Analytics" title="Operational Breakdown" />
              <GatePerformanceBars gates={dash?.gatePerformance ?? []} />
              <DistributionBarList title="Incidents by Category" counts={dash?.incidents.byCategory ?? {}} colorClass="bg-[#F97316]" />
              <DistributionBarList title="Alerts by Category" counts={dash?.alertTrendsByCategory ?? {}} colorClass="bg-[#F59E0B]" />
            </SurfaceCard>
          </div>
        </div>
      )}

      {activeTab === 'forecasting' && (
        <SurfaceCard padding="md" className="space-y-4">
          <SectionHeader
            eyebrow="Deterministic Baseline Forecasting"
            title="15, 30 & 60 Minute Zone Projections"
            actions={
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={mutations.generateForecasts.isPending}
                  onClick={() => {
                    void mutations.generateForecasts
                      .mutateAsync({ zoneCode: filter.zoneCode })
                      .then((res) => setFeedback(`Generated ${res.length} baseline forecast point(s).`))
                      .catch((e: Error) => setFeedback(e.message));
                  }}
                >
                  Run Baseline Forecast
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={mutations.evaluateAlerts.isPending}
                  leftIcon={<ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}
                  onClick={() => {
                    void mutations.evaluateAlerts
                      .mutateAsync(undefined)
                      .then((r) =>
                        setFeedback(
                          `Evaluated ${r.evaluatedForecasts} forecast(s): ${r.alertsTriggered} advisory alert(s) triggered, ${r.alertsDeduplicated} deduplicated. Auto-emergency & auto-gate-closure remain disabled.`,
                        ),
                      )
                      .catch((e: Error) => setFeedback(e.message));
                  }}
                >
                  Evaluate Predictive Alerts
                </Button>
              </div>
            }
          />

          <StatusBanner
            tone="warning"
            title="Explainable Baseline Model — Not ML-Trained"
            message="Forecasts use deterministic EMA + linear trend slope + net turnstile flow pressure. Predictions are advisory only and never automatically close gates or activate emergency protocols."
          />

          {(dash?.forecasts.length ?? 0) === 0 ? (
            <EmptyState
              icon={<LineChart className="w-5 h-5" aria-hidden="true" />}
              title="No Forecasts Generated Yet"
              description="Click 'Run Baseline Forecast' to compute 15/30/60 minute explainable zone projections."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="border-b border-white/[0.1] text-text-secondary">
                  <tr>
                    <th className="py-2 pr-3">Zone</th>
                    <th className="py-2 pr-3">Horizon</th>
                    <th className="py-2 pr-3">Predicted %</th>
                    <th className="py-2 pr-3">Queue</th>
                    <th className="py-2 pr-3">Confidence</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2">Explanation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {dash!.forecasts.map((f: CrowdForecastDto) => (
                    <tr key={`${f.zoneCode}-${f.horizonMinutes}`}>
                      <td className="py-2 pr-3 font-bold text-text-primary">{f.zoneCode}</td>
                      <td className="py-2 pr-3">+{f.horizonMinutes}m</td>
                      <td className="py-2 pr-3">{f.predictedDensityPct}% ({f.predictedLevel})</td>
                      <td className="py-2 pr-3">{f.estimatedQueuePressure}</td>
                      <td className="py-2 pr-3">{f.confidenceLevel} ({f.confidenceScore})</td>
                      <td className="py-2 pr-3"><AnalyticsOriginBadge origin={f.sourceDataOrigin} /></td>
                      <td className="py-2 font-sans text-text-secondary">{f.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      )}

      {activeTab === 'recommendations' && (
        <SurfaceCard padding="md" className="space-y-4">
          <SectionHeader
            eyebrow="Advisory Human-in-the-Loop"
            title="Operational Recommendations"
            actions={
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                loading={mutations.generateRecommendations.isPending}
                onClick={() => {
                  void mutations.generateRecommendations
                    .mutateAsync(undefined)
                    .then((res) => setFeedback(`Generated/updated ${res.length} advisory recommendation(s).`))
                    .catch((e: Error) => setFeedback(e.message));
                }}
              >
                Refresh Recommendations
              </Button>
            }
          />

          {(dash?.recommendations.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Lightbulb className="w-5 h-5" aria-hidden="true" />}
              title="No Recommendations Generated"
              description="Recommendations require authorized human approval and never execute automated crowd or gate actions."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {dash!.recommendations.map((rec: RecommendationDto) => (
                <div key={rec.id} className="rounded-2xl border border-white/[0.1] bg-[#0B0E14] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={rec.priority === 'HIGH' || rec.priority === 'CRITICAL' ? 'warning' : 'info'}>
                        {rec.priority}
                      </StatusBadge>
                      <StatusBadge tone="neutral">{rec.status}</StatusBadge>
                    </div>
                    <AnalyticsOriginBadge origin={rec.dataOrigin} />
                  </div>
                  <h4 className="font-headline text-sm font-bold text-text-primary">{rec.title}</h4>
                  <p className="text-xs text-text-secondary">{rec.reason}</p>
                  <p className="text-xs text-[#A7F3D0]"><strong>Suggested Action:</strong> {rec.suggestedAction}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-mono text-text-secondary">
                    <span>Source: {rec.sourceDataOrigin} • Confidence: {rec.confidenceLevel} ({rec.confidenceScore})</span>
                    <div className="flex gap-1.5">
                      {rec.status === 'OPEN' && (
                        <Button variant="secondary" size="sm" onClick={() => void mutations.decideRecommendation.mutateAsync({ id: rec.id, status: 'ACKNOWLEDGED' })}>
                          Acknowledge
                        </Button>
                      )}
                      {rec.status !== 'ACCEPTED' && (
                        <Button variant="primary" size="sm" onClick={() => void mutations.decideRecommendation.mutateAsync({ id: rec.id, status: 'ACCEPTED' })}>
                          Accept
                        </Button>
                      )}
                      {rec.status !== 'DISMISSED' && (
                        <Button variant="ghost" size="sm" onClick={() => void mutations.decideRecommendation.mutateAsync({ id: rec.id, status: 'DISMISSED' })}>
                          Dismiss
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}

      {activeTab === 'history' && (
        <SurfaceCard padding="md" className="space-y-3">
          <SectionHeader eyebrow="Historical Benchmarks" title="Matchday Performance Comparisons" />
          {(dash?.matchdayComparisons.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Ticket className="w-5 h-5" aria-hidden="true" />}
              title="No Persisted Matchday Records"
              description="StadiumX never manufactures historical matchday statistics. Persist match telemetry to compare venues over time."
            />
          ) : (
            <div className="space-y-2">
              {dash!.matchdayComparisons.map((m) => (
                <div key={m.matchId} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <div>
                    <p className="font-sans font-semibold text-text-primary">{m.title}</p>
                    <p className="text-text-secondary">{m.matchCode} • {m.matchStatus}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span>Peak: {m.peakDensityPct}%</span>
                    <span>Samples: {m.crowdSampleCount}</span>
                    <span>Inc: {m.incidentCount}</span>
                    <span>Alerts: {m.alertCount}</span>
                    <AnalyticsOriginBadge origin={m.dataOrigin} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}

      {activeTab === 'thresholds' && (
        <SurfaceCard padding="md" className="space-y-4">
          <SectionHeader eyebrow="Alert Governance" title="Configurable Predictive Thresholds" />
          {!isAdmin && (
            <StatusBanner
              tone="info"
              title="COMMAND_ADMIN Required to Modify"
              message="Operators may inspect active alert thresholds; only COMMAND_ADMIN can save changes."
            />
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(dash?.thresholds ?? []).map((t: ThresholdConfigDto) => (
              <div key={t.metricKey} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 text-xs font-mono space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-text-primary">{t.metricKey}</span>
                  <StatusBadge tone={t.enabled ? 'success' : 'neutral'}>{t.enabled ? 'ENABLED' : 'DISABLED'}</StatusBadge>
                </div>
                <p className="text-text-secondary">
                  Warn: {t.warningThreshold} • Crit: {t.criticalThreshold} • Cooldown: {t.cooldownMinutes}m
                </p>
              </div>
            ))}
          </div>

          {isAdmin && (
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 pt-2 border-t border-white/[0.08]">
              <select
                aria-label="Threshold metric key"
                value={thresholdMetric}
                onChange={(e) => setThresholdMetric(e.target.value)}
                className="sm:col-span-2 rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
              >
                <option value="PREDICTED_ZONE_DENSITY_PCT">PREDICTED_ZONE_DENSITY_PCT</option>
                <option value="GATE_QUEUE_LENGTH">GATE_QUEUE_LENGTH</option>
                <option value="REPEATED_GATE_MALFUNCTIONS">REPEATED_GATE_MALFUNCTIONS</option>
                <option value="UNRESOLVED_HIGH_INCIDENT_MINUTES">UNRESOLVED_HIGH_INCIDENT_MINUTES</option>
              </select>
              <input aria-label="Warning threshold" value={thresholdWarn} onChange={(e) => setThresholdWarn(e.target.value)} placeholder="Warn" className="rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary" />
              <input aria-label="Critical threshold" value={thresholdCrit} onChange={(e) => setThresholdCrit(e.target.value)} placeholder="Crit" className="rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary" />
              <input
                aria-label="Cooldown minutes"
                type="number"
                min={1}
                max={1440}
                value={thresholdCooldown}
                onChange={(e) => setThresholdCooldown(e.target.value)}
                placeholder="Cooldown (m)"
                className="rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
              />
              <Button
                variant="primary"
                size="sm"
                leftIcon={<AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={() => {
                  void mutations.upsertThreshold
                    .mutateAsync({
                      metricKey: thresholdMetric,
                      warningThreshold: Number(thresholdWarn),
                      criticalThreshold: Number(thresholdCrit),
                      cooldownMinutes: Number(thresholdCooldown),
                      enabled: true,
                    })
                    .then(() => setFeedback(`Updated threshold ${thresholdMetric}.`))
                    .catch((e: Error) => setFeedback(e.message));
                }}
              >
                Save Threshold
              </Button>
            </div>
          )}
        </SurfaceCard>
      )}
    </section>
  );
}
