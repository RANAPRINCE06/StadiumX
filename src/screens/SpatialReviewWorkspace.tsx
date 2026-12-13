import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  GitCompare,
  History,
  Layers,
  Map as MapIcon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import {
  canAccessModelGovernance,
  getDefaultGovernanceStadium,
  isCommandAdminRole,
  type GovernanceAuthState,
} from '@/features/digital-twin/governance/governanceUtils';
import {
  NavigationSkeletonBlock,
  NavigationStatusBanner,
} from '@/features/navigation/components/NavigationStatus';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { SpatialReviewCanvas } from '@/features/onboarding/components/SpatialReviewCanvas';
import {
  useOnboardingDecisionMutation,
  useOnboardingPackageReview,
  useOnboardingPackages,
  useRecordOnboardingReviewMutation,
} from '@/features/onboarding/hooks/useOnboardingData';
import type {
  OnboardingReviewDecision,
  SpatialReviewFeatureDto,
} from '@/features/onboarding/types/onboarding';
import { getReviewFeatureVisualStyle } from '@/features/onboarding/utils/spatialReviewGeometry';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import { useAppStore } from '@/shared/store/useAppStore';

export type ReviewWorkspaceTab = 'map' | 'compare' | 'history';

export interface SpatialReviewWorkspaceProps {
  authOverride?: GovernanceAuthState;
  initialPackageId?: string;
}

const CHANGE_BADGE_CLASS: Record<string, string> = {
  ADDED: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  MODIFIED: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  CONFLICT: 'border-red-400/40 bg-red-500/15 text-red-200',
  POTENTIAL_REMOVAL: 'border-purple-400/40 bg-purple-500/15 text-purple-200',
  UNCHANGED: 'border-white/15 bg-white/5 text-zinc-300',
};

export default function SpatialReviewWorkspace({
  authOverride,
  initialPackageId,
}: SpatialReviewWorkspaceProps = {}) {
  const storeBackendRole = useAppStore((s) => s.backendRole);
  const storeBackendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const authState: GovernanceAuthState = authOverride ?? {
    backendRole: storeBackendRole,
    backendSyncStatus: storeBackendSyncStatus,
  };

  const isAuthorized = canAccessModelGovernance(authState);
  const isAdmin = isCommandAdminRole(authState);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];
  const [selectedStadiumId, setSelectedStadiumId] = useState<string>('');

  const effectiveStadium = useMemo(() => {
    if (selectedStadiumId) {
      return stadiums.find((s) => s.id === selectedStadiumId) ?? null;
    }
    return getDefaultGovernanceStadium(stadiums);
  }, [stadiums, selectedStadiumId]);

  const effectiveStadiumId = effectiveStadium?.id ?? '';

  const packagesQuery = useOnboardingPackages(
    isAuthorized ? effectiveStadiumId : null,
    { enabled: isAuthorized && Boolean(effectiveStadiumId) },
  );
  const packages = packagesQuery.data ?? [];

  const [selectedPackageId, setSelectedPackageId] = useState<string>(initialPackageId ?? '');
  useEffect(() => {
    if (selectedPackageId && packages.some((p) => p.id === selectedPackageId)) {
      return;
    }
    if (packages.length > 0) {
      const preferred = packages.find((p) => !p.dryRun) ?? packages[0];
      setSelectedPackageId(preferred.id);
    } else if (!initialPackageId) {
      setSelectedPackageId('');
    }
  }, [packages, selectedPackageId, initialPackageId]);

  const effectivePackageId = selectedPackageId || initialPackageId || '';
  const reviewQuery = useOnboardingPackageReview(
    isAuthorized ? effectivePackageId : null,
    { enabled: isAuthorized && Boolean(effectivePackageId) },
  );
  const detail = reviewQuery.data ?? null;

  const [activeTab, setActiveTab] = useState<ReviewWorkspaceTab>('map');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);

  const [reviewDecision, setReviewDecision] =
    useState<OnboardingReviewDecision>('APPROVED_FOR_VERIFICATION');
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const [reviewError, setReviewError] = useState<unknown>(null);

  const [adminReason, setAdminReason] = useState<string>('');
  const [adminActionError, setAdminActionError] = useState<unknown>(null);

  const recordReviewMutation = useRecordOnboardingReviewMutation(
    effectiveStadiumId,
    effectivePackageId,
  );
  const decisionMutation = useOnboardingDecisionMutation(effectiveStadiumId);

  const availableLevels = useMemo(() => {
    const map = new Map<number, string>();
    for (const f of detail?.spatialFeatures ?? []) {
      if (f.levelIndex !== null) {
        map.set(f.levelIndex, f.levelName ?? `Level ${f.levelIndex}`);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [detail]);

  const filteredFeatures = useMemo(() => {
    const all = detail?.spatialFeatures ?? [];
    return all.filter((f) => {
      if (entityFilter !== 'ALL' && f.entityScope !== entityFilter) {
        return false;
      }
      if (levelFilter !== 'ALL') {
        if (f.entityScope === 'STADIUM_BOUNDARY') {
          return true;
        }
        if (String(f.levelIndex ?? '') !== levelFilter) {
          return false;
        }
      }
      if (statusFilter !== 'ALL') {
        const normProv = (f.provenanceStatus || '').toUpperCase();
        if (statusFilter === 'HAS_ISSUES') {
          return f.hasError || f.hasWarning;
        }
        if (normProv !== statusFilter) {
          return false;
        }
      }
      return true;
    });
  }, [detail, entityFilter, levelFilter, statusFilter]);

  const selectedFeature: SpatialReviewFeatureDto | null = useMemo(() => {
    if (selectedFeatureId) {
      const exact = filteredFeatures.find((f) => f.featureId === selectedFeatureId);
      if (exact) return exact;
    }
    return (
      filteredFeatures.find((f) => f.entityScope !== 'STADIUM_BOUNDARY') ??
      filteredFeatures[0] ??
      null
    );
  }, [filteredFeatures, selectedFeatureId]);

  if (!isAuthorized) {
    return (
      <div className="space-y-6 pb-8">
        <OperationsSubNav activeScreen="spatial-review" />
        <div
          data-testid="spatial-review-unauthorized-state"
          className="sx-surface rounded-2xl border border-amber-500/35 bg-amber-950/20 p-6 sm:p-8 flex flex-col sm:flex-row items-start gap-4"
        >
          <ShieldAlert className="w-7 h-7 text-amber-300 shrink-0" />
          <div className="space-y-2">
            <h2 className="font-headline text-lg font-bold text-white">
              Authorized Staff or Command Admin Identity Required
            </h2>
            <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
              Spatial Data Quality &amp; Review Workspace is restricted to authenticated{' '}
              <span className="font-mono text-amber-200">STAFF</span> and{' '}
              <span className="font-mono text-amber-200">COMMAND_ADMIN</span> backend accounts.
              Unpublished geometry, review evidence, and comparison diffs are never exposed on public
              endpoints.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleRecordReview = async () => {
    setReviewError(null);
    try {
      await recordReviewMutation.mutateAsync({
        decision: reviewDecision,
        notes: reviewNotes.trim() || null,
      });
      setReviewNotes('');
    } catch (err) {
      setReviewError(err);
    }
  };

  const handleAdminLifecycle = async (action: 'verify' | 'publish' | 'reject' | 'withdraw') => {
    if (!detail) return;
    setAdminActionError(null);
    try {
      await decisionMutation.mutateAsync({
        packageId: detail.packageSummary.id,
        action,
        reason: adminReason.trim() || undefined,
      });
      if (action === 'reject' || action === 'withdraw') {
        setAdminReason('');
      }
      void reviewQuery.refetch();
    } catch (err) {
      setAdminActionError(err);
    }
  };

  const pkg = detail?.packageSummary ?? null;
  const featureStyle = selectedFeature ? getReviewFeatureVisualStyle(selectedFeature) : null;

  return (
    <div className="space-y-6 pb-10">
      <OperationsSubNav activeScreen="spatial-review" selectedStadium={effectiveStadium} />

      {/* Workspace Header */}
      <header className="sx-surface rounded-2xl border border-white/10 p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 text-cyan-300 font-mono text-[11px] uppercase tracking-[0.2em]">
            <StadiumXLogo variant="icon" size="xs" decorative />
            <Compass className="w-4 h-4" />
            <span>Milestone 2.11 • Spatial Data Quality &amp; Review Workspace</span>
          </div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Spatial Quality Inspection &amp; Pre-Publication Review
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-3xl leading-relaxed">
            Inspect submitted geometry overlays on 2D coordinates, review errors and warnings,
            compare diffs against approved records, and maintain an immutable audit trail prior to{' '}
            <span className="font-mono text-emerald-300">COMMAND_ADMIN</span> verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadiumId}
            onSelectStadium={(id) => {
              setSelectedStadiumId(id);
              setSelectedPackageId('');
              setSelectedFeatureId(null);
            }}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />
          <button
            type="button"
            onClick={() => {
              void packagesQuery.refetch();
              void reviewQuery.refetch();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-cyan-400/40"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </header>

      {/* Package Selection Strip */}
      <section
        aria-label="Submitted onboarding package selection"
        className="sx-surface rounded-2xl border border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        <div className="flex-1 space-y-1">
          <label
            htmlFor="spatial-review-package-select"
            className="block font-mono text-[10px] uppercase tracking-widest text-zinc-400"
          >
            Onboarding Package Under Review ({packages.length})
          </label>
          <select
            id="spatial-review-package-select"
            value={effectivePackageId}
            onChange={(e) => {
              setSelectedPackageId(e.target.value);
              setSelectedFeatureId(null);
            }}
            disabled={packages.length === 0}
            className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 font-mono text-xs text-white focus:border-cyan-400/60 focus:outline-none disabled:opacity-50"
          >
            {packages.length === 0 ? (
              <option value="">No submitted onboarding packages found for this venue</option>
            ) : (
              packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.packageName} v{p.packageVersion} — [{p.status}] ({p.errorCount} err /{' '}
                  {p.warningCount} warn) {p.dryRun ? '[DRY-RUN]' : ''}
                </option>
              ))
            )}
          </select>
        </div>

        {pkg && (
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <VenueProvenanceBadge status={pkg.provenanceStatus} />
            {pkg.reviewDecision && (
              <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-cyan-200">
                Review: {pkg.reviewDecision}
              </span>
            )}
            <span className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] text-zinc-300">
              {pkg.totalRecords} records •{' '}
              <span className="text-red-300">{pkg.errorCount} errors</span> •{' '}
              <span className="text-amber-300">{pkg.warningCount} warnings</span>
            </span>
          </div>
        )}
      </section>

      {reviewQuery.isError && (
        <NavigationStatusBanner
          title="Unable to load spatial review detail"
          message={formatNavigationError(reviewQuery.error).message}
          tone="error"
        />
      )}

      {reviewQuery.isLoading ? (
        <NavigationSkeletonBlock rows={4} />
      ) : !detail || !pkg ? (
        <div
          data-testid="spatial-review-no-package"
          className="sx-surface rounded-2xl border border-white/10 p-6 text-sm text-zinc-400"
        >
          No onboarding package selected. Submit or select a package in{' '}
          <span className="font-mono text-cyan-300">Data Onboarding</span> to inspect its spatial
          geometry, diffs, and quality warnings here.
        </div>
      ) : (
        <>
          {/* Boundary & Provenance Disclosure */}
          <div className="rounded-2xl border border-amber-400/25 bg-amber-950/15 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{detail.boundaryNotice}</span>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
              CRS: {pkg.coordinateReferenceSystem} • Source: {pkg.sourceAttribution ?? 'Unspecified'}
            </span>
          </div>

          {/* Sub-workspace Navigation Tabs */}
          <div
            role="tablist"
            aria-label="Spatial review workspace sections"
            className="flex flex-wrap gap-2 border-b border-white/10 pb-3"
          >
            {(
              [
                { id: 'map', label: '2D Spatial Review & Inspector', icon: MapIcon },
                {
                  id: 'compare',
                  label: `Quality Report & Comparison (${detail.qualityIssues.length} issues / ${detail.comparisonItems.length} diffs)`,
                  icon: GitCompare,
                },
                {
                  id: 'history',
                  label: `Audit & Review History (${detail.reviewHistory.length})`,
                  icon: History,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={
                    active
                      ? 'inline-flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-cyan-200'
                      : 'inline-flex items-center gap-2 rounded-xl border border-white/10 bg-black/40 px-4 py-2 font-mono text-xs uppercase tracking-wider text-zinc-400 hover:text-white'
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'map' && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
              {/* Left 2 Columns: Filters + 2D SVG Map + Selectable Object List */}
              <div className="xl:col-span-2 space-y-4">
                <div className="sx-surface rounded-2xl border border-white/10 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="spatial-review-level-filter"
                      className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1"
                    >
                      Level Filter
                    </label>
                    <select
                      id="spatial-review-level-filter"
                      value={levelFilter}
                      onChange={(e) => setLevelFilter(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/60 px-2.5 py-1.5 font-mono text-xs text-white"
                    >
                      <option value="ALL">All Levels ({availableLevels.length})</option>
                      {availableLevels.map(([idx, name]) => (
                        <option key={idx} value={String(idx)}>
                          L{idx}: {name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="spatial-review-entity-filter"
                      className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1"
                    >
                      Entity Scope
                    </label>
                    <select
                      id="spatial-review-entity-filter"
                      value={entityFilter}
                      onChange={(e) => setEntityFilter(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/60 px-2.5 py-1.5 font-mono text-xs text-white"
                    >
                      <option value="ALL">All Spatial Entities</option>
                      <option value="SEATING_SECTION">Seating Sections</option>
                      <option value="VENUE_GATE">Venue Gates</option>
                      <option value="STADIUM_FACILITY">Facilities</option>
                      <option value="STADIUM_BOUNDARY">Stadium Boundary</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="spatial-review-status-filter"
                      className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1"
                    >
                      Provenance &amp; Quality
                    </label>
                    <select
                      id="spatial-review-status-filter"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/60 px-2.5 py-1.5 font-mono text-xs text-white"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="HAS_ISSUES">Flagged Errors / Warnings Only</option>
                      <option value="PENDING_VERIFICATION">Submitted / Pending Verification</option>
                      <option value="VERIFIED">Verified</option>
                      <option value="PUBLISHED">Published</option>
                      <option value="REJECTED">Rejected</option>
                      <option value="WITHDRAWN">Withdrawn</option>
                    </select>
                  </div>
                </div>

                <div className="sx-surface rounded-2xl border border-white/10 p-4">
                  <SpatialReviewCanvas
                    features={filteredFeatures}
                    selectedFeatureId={selectedFeature?.featureId ?? null}
                    onSelectFeature={setSelectedFeatureId}
                    stadiumName={detail.stadiumName}
                  />
                </div>

                {/* Keyboard-accessible Feature List */}
                <div className="sx-surface rounded-2xl border border-white/10 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-zinc-300">
                    <Layers className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Filtered Spatial Objects ({filteredFeatures.length})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                    {filteredFeatures.map((feat) => {
                      const active = selectedFeature?.featureId === feat.featureId;
                      return (
                        <button
                          key={feat.featureId}
                          type="button"
                          onClick={() => setSelectedFeatureId(feat.featureId)}
                          className={`text-left rounded-xl border p-2.5 transition-colors ${
                            active
                              ? 'border-cyan-400/60 bg-cyan-500/15'
                              : 'border-white/10 bg-black/40 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-white">
                              {feat.identifier}
                            </span>
                            <div className="flex items-center gap-1">
                              {feat.hasError && (
                                <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[9px] text-red-300">
                                  ERROR
                                </span>
                              )}
                              {feat.hasWarning && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                                  WARN
                                </span>
                              )}
                              <VenueProvenanceBadge status={feat.provenanceStatus} compact />
                            </div>
                          </div>
                          <div className="mt-1 text-[11px] text-zinc-400 truncate">
                            {feat.displayName} • {feat.entityScope}
                            {feat.levelIndex !== null ? ` • L${feat.levelIndex}` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Side Inspector + Review Decision Panel */}
              <div className="space-y-4">
                <section
                  aria-label="Selected geometry inspector"
                  className="sx-surface rounded-2xl border border-white/10 p-5 space-y-3"
                >
                  <h2 className="font-headline text-base font-bold text-white">
                    Geometry &amp; Provenance Inspector
                  </h2>
                  {!selectedFeature || !featureStyle ? (
                    <p className="text-xs text-zinc-400">
                      Select any marker or polygon on the 2D canvas or object list to inspect raw
                      geometry details.
                    </p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-white">
                          {selectedFeature.identifier}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${featureStyle.badgeClass}`}
                        >
                          {featureStyle.statusLabel}
                        </span>
                      </div>
                      <div className="text-zinc-300">{selectedFeature.displayName}</div>

                      <dl className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-[11px]">
                        <div>
                          <dt className="text-zinc-500 text-[10px] uppercase">Origin</dt>
                          <dd className="text-zinc-200">{selectedFeature.sourceOrigin}</dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500 text-[10px] uppercase">Frame</dt>
                          <dd className="text-zinc-200">{selectedFeature.coordinateFrame}</dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500 text-[10px] uppercase">WGS84 (Lon, Lat)</dt>
                          <dd className="text-cyan-200">
                            {selectedFeature.longitude !== null && selectedFeature.latitude !== null
                              ? `${selectedFeature.longitude.toFixed(5)}, ${selectedFeature.latitude.toFixed(5)}`
                              : 'Not supplied'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500 text-[10px] uppercase">Local (X, Y)</dt>
                          <dd className="text-cyan-200">
                            {selectedFeature.localX !== null && selectedFeature.localY !== null
                              ? `${selectedFeature.localX.toFixed(2)}m, ${selectedFeature.localY.toFixed(2)}m`
                              : 'Uncalibrated / Polygon'}
                          </dd>
                        </div>
                      </dl>

                      {selectedFeature.issueCodes.length > 0 && (
                        <div className="rounded-xl border border-red-400/30 bg-red-950/20 p-3 space-y-1">
                          <div className="font-mono text-[10px] font-bold uppercase text-red-300">
                            Flagged Quality Issues
                          </div>
                          <ul className="list-disc pl-4 font-mono text-[11px] text-red-200">
                            {selectedFeature.issueCodes.map((code) => (
                              <li key={code}>{code}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Auditable Review Console (STAFF & COMMAND_ADMIN) */}
                <section
                  aria-label="Record package review decision"
                  className="sx-surface rounded-2xl border border-white/10 p-5 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-cyan-300" />
                    <h2 className="font-headline text-base font-bold text-white">
                      Operator Review Decision
                    </h2>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Recording a technical review logs an auditable note. Only{' '}
                    <span className="font-mono text-emerald-300">COMMAND_ADMIN</span> can verify
                    or publish data to public endpoints.
                  </p>

                  {Boolean(reviewError) && (
                    <NavigationStatusBanner
                      title="Review Submission Error"
                      message={formatNavigationError(reviewError).message}
                      tone="error"
                    />
                  )}

                  {!pkg.dryRun ? (
                    <div className="space-y-3">
                      <div>
                        <label
                          htmlFor="review-decision-select"
                          className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1"
                        >
                          Decision
                        </label>
                        <select
                          id="review-decision-select"
                          value={reviewDecision}
                          onChange={(e) =>
                            setReviewDecision(e.target.value as OnboardingReviewDecision)
                          }
                          className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 font-mono text-xs text-white"
                        >
                          <option value="APPROVED_FOR_VERIFICATION">
                            APPROVED_FOR_VERIFICATION (Ready for Admin)
                          </option>
                          <option value="NEEDS_CHANGES">NEEDS_CHANGES (Require Resurvey)</option>
                          <option value="ESCALATED">ESCALATED (Boundary / Overlap Review)</option>
                          <option value="REJECTED">REJECTED (Recommend Rejection)</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="review-notes-input"
                          className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1"
                        >
                          Review Notes &amp; Evidence Observations
                        </label>
                        <textarea
                          id="review-notes-input"
                          rows={3}
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="Document coordinate accuracy, overlap assessment, or resurvey requirements..."
                          className="w-full rounded-xl border border-white/15 bg-black/60 p-2.5 text-xs text-white placeholder:text-zinc-500"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={recordReviewMutation.isPending}
                        onClick={() => void handleRecordReview()}
                        className="w-full rounded-xl bg-cyan-400 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-black hover:bg-cyan-300 disabled:opacity-50"
                      >
                        Record Auditable Review
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-xs text-zinc-400">
                      Dry-run audit reports cannot receive approval transitions; submit the package
                      into staging first.
                    </div>
                  )}

                  {/* COMMAND_ADMIN Gate */}
                  {isAdmin && !pkg.dryRun && (
                    <div className="border-t border-white/10 pt-3 space-y-2.5">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        COMMAND_ADMIN Governance Gate
                      </div>
                      {Boolean(adminActionError) && (
                        <NavigationStatusBanner
                          title="Governance Transition Error"
                          message={formatNavigationError(adminActionError).message}
                          tone="error"
                        />
                      )}
                      <input
                        type="text"
                        value={adminReason}
                        onChange={(e) => setAdminReason(e.target.value)}
                        aria-label="Admin verification or rejection reason"
                        placeholder="Verification note, rejection reason, or withdrawal reason..."
                        className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500"
                      />
                      <div className="flex flex-wrap gap-2">
                        {pkg.status === 'PENDING_VERIFICATION' && (
                          <button
                            type="button"
                            onClick={() => void handleAdminLifecycle('verify')}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase text-cyan-200"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" /> Verify
                          </button>
                        )}
                        {pkg.status === 'VERIFIED' && (
                          <button
                            type="button"
                            onClick={() => void handleAdminLifecycle('publish')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase text-emerald-200"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Publish
                          </button>
                        )}
                        {(pkg.status === 'PENDING_VERIFICATION' || pkg.status === 'VERIFIED') && (
                          <button
                            type="button"
                            onClick={() => void handleAdminLifecycle('reject')}
                            className="rounded-lg border border-red-400/35 bg-red-500/15 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase text-red-200"
                          >
                            Reject
                          </button>
                        )}
                        {(pkg.status === 'VERIFIED' || pkg.status === 'PUBLISHED') && (
                          <button
                            type="button"
                            onClick={() => void handleAdminLifecycle('withdraw')}
                            className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase text-amber-200"
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeTab === 'compare' && (
            <div className="space-y-5">
              {/* Quality Errors & Warnings */}
              <section className="sx-surface rounded-2xl border border-white/10 p-5 space-y-3">
                <h2 className="font-headline text-base font-bold text-white">
                  Spatial Quality Assessment Report ({detail.qualityIssues.length})
                </h2>
                {detail.qualityIssues.length === 0 ? (
                  <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/15 p-3.5 font-mono text-xs text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    Zero errors or spatial quality warnings detected in this package.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {detail.qualityIssues.map((iss) => (
                      <div
                        key={`${iss.issueIndex}-${iss.errorCode}`}
                        className="rounded-xl border border-white/10 bg-black/40 p-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs"
                      >
                        <div className="flex items-center gap-2">
                          {iss.severity === 'ERROR' ? (
                            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                          )}
                          <span
                            className={
                              iss.severity === 'ERROR'
                                ? 'text-red-300 font-bold'
                                : 'text-amber-300 font-bold'
                            }
                          >
                            [{iss.severity}]
                          </span>
                          <span className="text-cyan-300">{iss.entityScope}</span>
                          {iss.identifier && (
                            <span className="text-zinc-400">({iss.identifier})</span>
                          )}
                          <span className="text-zinc-200">{iss.message}</span>
                        </div>
                        <span className="text-[10px] text-zinc-500">{iss.errorCode}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Submitted vs Existing Approved Comparison */}
              <section className="sx-surface rounded-2xl border border-white/10 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline text-base font-bold text-white">
                    Submitted vs Approved Catalog Comparison ({detail.comparisonItems.length})
                  </h2>
                  <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                    {Object.entries(detail.comparisonCounts).map(([key, count]) => (
                      <span
                        key={key}
                        className={`rounded-full border px-2 py-0.5 ${
                          CHANGE_BADGE_CLASS[key] ?? CHANGE_BADGE_CLASS.UNCHANGED
                        }`}
                      >
                        {key}: {count}
                      </span>
                    ))}
                  </div>
                </div>

                {detail.comparisonItems.length === 0 ? (
                  <p className="text-xs text-zinc-400">No entity changes detected.</p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {detail.comparisonItems.map((item, idx) => (
                      <div
                        key={`${item.entityScope}-${item.identifier}-${idx}`}
                        className="rounded-xl border border-white/10 bg-black/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                CHANGE_BADGE_CLASS[item.changeType] ?? CHANGE_BADGE_CLASS.UNCHANGED
                              }`}
                            >
                              {item.changeType}
                            </span>
                            <span className="font-bold text-white">{item.identifier}</span>
                            <span className="text-zinc-400">• {item.entityScope}</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono">
                            <div className="text-cyan-200">
                              Submitted: {item.submittedSummary ?? 'Not included in package'}
                            </div>
                            <div className="text-zinc-400">
                              Existing: {item.existingSummary ?? 'None'}
                              {item.existingProvenanceStatus
                                ? ` [${item.existingProvenanceStatus}]`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'history' && (
            <section
              aria-label="Immutable package review and audit history"
              className="sx-surface rounded-2xl border border-white/10 p-5 space-y-3"
            >
              <h2 className="font-headline text-base font-bold text-white">
                Audit &amp; Review Decision Timeline
              </h2>
              {detail.reviewHistory.length === 0 ? (
                <p className="text-xs text-zinc-400">No audit entries recorded yet.</p>
              ) : (
                <ol className="space-y-2.5">
                  {detail.reviewHistory.map((entry) => (
                    <li
                      key={entry.id}
                      className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-cyan-300">{entry.actionType}</span>
                          {entry.decision && (
                            <span className="rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] text-cyan-200">
                              {entry.decision}
                            </span>
                          )}
                          <span className="text-zinc-400">
                            {entry.previousStatus} → {entry.newStatus}
                          </span>
                        </div>
                        <span className="text-[11px] text-zinc-500">{entry.createdAt}</span>
                      </div>
                      <div className="font-mono text-[11px] text-zinc-400">
                        Actor: <span className="text-zinc-200">{entry.actor}</span>
                        {entry.actorRole ? ` (${entry.actorRole})` : ''} • Errors at event:{' '}
                        {entry.qualityErrorCount} • Warnings: {entry.qualityWarningCount}
                      </div>
                      {entry.notes && (
                        <p className="text-xs text-zinc-200 bg-white/5 rounded-lg px-3 py-2">
                          {entry.notes}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
