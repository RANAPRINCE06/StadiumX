import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileCheck2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Upload,
  XCircle,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import {
  canAccessModelGovernance,
  getDefaultGovernanceStadium,
  isCommandAdminRole,
  type GovernanceAuthState,
} from '@/features/digital-twin/governance/governanceUtils';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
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
import { ExternalImportPanel } from '@/features/onboarding/components/ExternalImportPanel';
import { useOnboardingPackages, useOperatorBookingReadiness, useOperatorOfficialSeats, usePreviewOnboardingMutation, useSubmitOnboardingMutation, useTicketingProviderStatuses, useOnboardingDecisionMutation, useCheckProviderHealthMutation } from '@/features/onboarding/hooks/useOnboardingData';
import { SpatialMappingGovernancePanel } from '@/features/onboarding/components/SpatialMappingGovernancePanel';
import type {
  CreateOnboardingPackageCommand,
  OnboardingPackageDto,
  OnboardingValidationReportDto,
} from '@/features/onboarding/types/onboarding';
import { describeProviderConnectionStatus } from '@/features/onboarding/utils/readinessUtils';

function createBlankSchemaTemplate(stadiumCode: string): string {
  const template: CreateOnboardingPackageCommand = {
    stadiumCode: stadiumCode || 'NMS-AHM',
    packageName: 'Verified Venue & Inventory Package',
    packageVersion: '1.0.0',
    sourceAttribution: 'Operator-supplied official survey / ticketing export reference',
    evidenceMetadata: JSON.stringify({ documentRef: 'REPLACE_WITH_SURVEY_REF' }),
    coordinateReferenceSystem: 'EPSG:4326',
    dryRun: false,
    coordinateReference: {
      geographicSrid: 4326,
      projectedSrid: 32643,
      localOriginLongitude: 0,
      localOriginLatitude: 0,
      localOriginElevation: 0,
      trueNorthBearingDegrees: 0,
      unitOfMeasure: 'METERS',
      coordinateVersion: 'replace-with-verified-version',
    },
    levels: [],
    gates: [],
    facilities: [],
    sections: [],
    seats: [],
  };
  return JSON.stringify(template, null, 2);
}

export interface DataOnboardingProps {
  authOverride?: GovernanceAuthState;
}

export default function DataOnboarding({ authOverride }: DataOnboardingProps = {}) {
  const storeBackendRole = useAppStore((s) => s.backendRole);
  const storeBackendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const setCurrentScreen = useAppStore((s) => s.setCurrentScreen);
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

  const readinessQuery = useOperatorBookingReadiness(
    isAuthorized ? effectiveStadiumId : null,
    null,
    { enabled: isAuthorized && Boolean(effectiveStadiumId) },
  );
  const officialSeatsQuery = useOperatorOfficialSeats(
    isAuthorized ? effectiveStadiumId : null,
    null,
    { enabled: isAuthorized && Boolean(effectiveStadiumId) },
  );
  const providerStatusesQuery = useTicketingProviderStatuses({
    enabled: isAuthorized,
  });
  const packagesQuery = useOnboardingPackages(
    isAuthorized ? effectiveStadiumId : null,
    { enabled: isAuthorized && Boolean(effectiveStadiumId) },
  );

  const previewMutation = usePreviewOnboardingMutation();
  const submitMutation = useSubmitOnboardingMutation(effectiveStadiumId);
  const decisionMutation = useOnboardingDecisionMutation(effectiveStadiumId);
  const healthCheckMutation = useCheckProviderHealthMutation();

  const [packageJson, setPackageJson] = useState<string>(() =>
    createBlankSchemaTemplate('NMS-AHM'),
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [previewReport, setPreviewReport] = useState<OnboardingValidationReportDto | null>(null);
  const [submissionError, setSubmissionError] = useState<unknown>(null);
  const [decisionReason, setDecisionReason] = useState<string>('');
  const [actionError, setActionError] = useState<unknown>(null);

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
        <OperationsSubNav activeScreen="onboarding" />
        <SurfaceCard
          tone="elevated"
          padding="lg"
          data-testid="onboarding-unauthorized-state"
          className="border-[#FFB547]/40 space-y-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#FFB547]/15 border border-[#FFB547]/35 flex items-center justify-center text-[#FFD796] shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <StatusBadge tone="warning">
                Access Restricted • Role: {authState.backendRole ?? 'UNAUTHENTICATED'}
              </StatusBadge>
              <h2 className="font-headline text-xl font-bold text-text-primary">
                Staff or Command Admin Backend Identity Required
              </h2>
            </div>
          </div>
          <p className="text-sm text-text-secondary leading-relaxed">
            Stadium Data Onboarding &amp; Official Inventory Governance is restricted to
            authenticated <span className="font-mono text-[#FFD796]">STAFF</span> and{' '}
            <span className="font-mono text-[#FFD796]">COMMAND_ADMIN</span> backend accounts.
            Verify, publish, reject, and withdraw actions require{' '}
            <span className="font-mono text-[#FFD796]">COMMAND_ADMIN</span>.
          </p>
        </SurfaceCard>
      </div>
    );
  }

  const parsePackageCommand = (forceDryRun: boolean): CreateOnboardingPackageCommand | null => {
    try {
      const parsed = JSON.parse(packageJson) as CreateOnboardingPackageCommand;
      setParseError(null);
      return {
        ...parsed,
        stadiumCode: parsed.stadiumCode || effectiveStadium?.code || '',
        dryRun: forceDryRun ? true : Boolean(parsed.dryRun),
      };
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON payload');
      return null;
    }
  };

  const handleDryRunPreview = async () => {
    setSubmissionError(null);
    const cmd = parsePackageCommand(true);
    if (!cmd) return;
    try {
      const report = await previewMutation.mutateAsync(cmd);
      setPreviewReport(report);
    } catch (err) {
      setSubmissionError(err);
    }
  };

  const handleSubmitPackage = async (asDryRunAudit: boolean) => {
    setSubmissionError(null);
    const cmd = parsePackageCommand(asDryRunAudit);
    if (!cmd) return;
    try {
      const created = await submitMutation.mutateAsync({ ...cmd, dryRun: asDryRunAudit });
      setPreviewReport({
        packageId: created.id,
        stadiumId: created.stadiumId,
        stadiumCode: cmd.stadiumCode,
        packageName: created.packageName,
        packageVersion: created.packageVersion,
        dryRun: created.dryRun,
        valid: created.errorCount === 0,
        status: created.status,
        provenanceStatus: created.provenanceStatus,
        totalRecords: created.totalRecords,
        validRecords: created.validRecords,
        errorCount: created.errorCount,
        warningCount: created.warningCount,
        issues: created.issues,
        entityCounts: {},
      });
    } catch (err) {
      setSubmissionError(err);
    }
  };

  const handleDecision = async (
    pkg: OnboardingPackageDto,
    action: 'verify' | 'publish' | 'reject' | 'withdraw',
  ) => {
    setActionError(null);
    try {
      await decisionMutation.mutateAsync({
        packageId: pkg.id,
        action,
        reason: decisionReason.trim() || undefined,
      });
      if (action === 'reject' || action === 'withdraw') {
        setDecisionReason('');
      }
    } catch (err) {
      setActionError(err);
    }
  };

  const readiness = readinessQuery.data ?? null;
  const providerBadge = describeProviderConnectionStatus(readiness?.providerStatus);
  const providers = providerStatusesQuery.data ?? [];
  const packages = packagesQuery.data ?? [];
  const officialSeats = officialSeatsQuery.data ?? [];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
      <OperationsSubNav activeScreen="onboarding" selectedStadium={effectiveStadium} />

      <SurfaceCard tone="elevated" padding="lg" className="space-y-4">
        <PageHeader
          eyebrow="Digital Twin • Spatial Pipeline & Inventory"
          title="Stadium Data Onboarding & Ticketing Boundary"
          description="Validate and stage verified venue geometry, official seat inventory, and provider connections without exposing unverified data publicly or mistaking Milestone 2.9 PREVIEW-* markers for real seats."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <StadiumXLogo variant="icon" size="xs" decorative />
              <StatusBadge tone="info" icon={<Database className="w-3.5 h-3.5" aria-hidden="true" />}>
                Real Data Onboarding &amp; Booking Readiness
              </StatusBadge>
              <StatusBadge tone={isAdmin ? 'success' : 'neutral'} className="font-mono text-[10px]">
                Role: {authState.backendRole}
              </StatusBadge>
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCurrentScreen('spatial-review')}
              >
                Spatial Review
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                onClick={() => {
                  void readinessQuery.refetch();
                  void packagesQuery.refetch();
                  void officialSeatsQuery.refetch();
                  void providerStatusesQuery.refetch();
                }}
              >
                Refresh
              </Button>
            </div>
          }
          className="border-b-0 pb-0"
        />

        <div className="pt-2 border-t border-[rgba(130,144,168,0.16)]">
          <VenueStadiumSelector
            stadiums={stadiums}
            selectedStadiumId={effectiveStadiumId}
            onSelectStadium={(id) => {
              setSelectedStadiumId(id);
              const match = stadiums.find((s) => s.id === id);
              if (match) {
                setPreviewReport(null);
                setPackageJson(createBlankSchemaTemplate(match.code));
              }
            }}
            isLoading={stadiumsQuery.isLoading}
            error={stadiumsQuery.error}
          />
        </div>
      </SurfaceCard>

      {stadiumsQuery.isError && (
        <ErrorState
          title="Unable to load stadium catalog"
          message={formatNavigationError(stadiumsQuery.error).message}
          onRetry={() => void stadiumsQuery.refetch()}
        />
      )}

      {effectiveStadium && (
        <section
          aria-label="Stadium booking readiness and ticketing providers"
          className="grid grid-cols-1 xl:grid-cols-3 gap-5"
        >
          <SurfaceCard tone="default" padding="md" className="xl:col-span-2 space-y-4">
            <SectionHeader
              eyebrow="Readiness Boundary"
              title={`${effectiveStadium.name} (${effectiveStadium.code}) — Operational Readiness`}
              actions={
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${providerBadge.toneClass}`}
                >
                  Provider: {providerBadge.label}
                </span>
              }
            />

            {readinessQuery.isLoading ? (
              <SkeletonBlock rows={2} />
            ) : readinessQuery.isError ? (
              <ErrorState
                title="Readiness check unavailable"
                message={formatNavigationError(readinessQuery.error).message}
                onRetry={() => void readinessQuery.refetch()}
              />
            ) : readiness ? (
              <>
                <DataList
                  columns={2}
                  items={[
                    {
                      id: 'published-spatial',
                      label: 'Published Spatial',
                      value: readiness.hasPublishedSpatialGeometry ? 'READY' : 'NOT PUBLISHED',
                      hint: `${readiness.verifiedGateCount}G / ${readiness.verifiedSectionCount}S / ${readiness.verifiedLevelCount}L`,
                    },
                    {
                      id: 'official-model',
                      label: 'Official 3D Model',
                      value: readiness.hasPublished3DModel ? 'PUBLISHED' : 'NOT PUBLISHED',
                      hint: 'Preview model kept separate',
                    },
                    {
                      id: 'official-seats',
                      label: 'Official Seats',
                      value: `${readiness.publishedSeatCount} published`,
                      hint: `${readiness.unpublishedSeatCount ?? 0} pending/unpublished`,
                    },
                    {
                      id: 'real-checkout',
                      label: 'Real Checkout',
                      value: (
                        <StatusBadge
                          tone={readiness.checkoutEnabled ? 'success' : 'warning'}
                          className="font-mono text-[11px]"
                        >
                          {readiness.checkoutEnabled ? 'ENABLED' : 'LOCKED (SAFE)'}
                        </StatusBadge>
                      ),
                      hint: readiness.providerCode ?? 'No adapter',
                    },
                  ]}
                />

                <StatusBanner
                  tone="warning"
                  title="Readiness & Safety Disclosure"
                  message={`${readiness.readinessMessage} ${readiness.visualPreviewNotice}`}
                  action={<Lock className="w-4 h-4 text-[#FFD796]" aria-hidden="true" />}
                />
              </>
            ) : null}
          </SurfaceCard>

          <SurfaceCard tone="default" padding="md" className="space-y-3">
            <SectionHeader title="Ticketing Provider Adapters" />
            {providerStatusesQuery.isLoading ? (
              <SkeletonBlock rows={2} />
            ) : providers.length === 0 ? (
              <EmptyState
                title="No External Adapters"
                description="No external ticketing provider adapters registered. Checkout remains safely disabled."
              />
            ) : (
              <div className="space-y-2.5">
                {providers.map((p) => {
                  const appearance = describeProviderConnectionStatus(p.connectionStatus);
                  return (
                    <SurfaceCard key={p.providerCode} tone="subtle" padding="sm" className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs font-bold text-text-primary">
                            {p.providerCode}
                          </div>
                          <div className="text-[11px] text-text-secondary">{p.displayName}</div>
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${appearance.toneClass}`}
                        >
                          {appearance.label}
                        </span>
                      </div>
                      {p.lastErrorMessage && (
                        <p className="text-[11px] text-text-secondary">{p.lastErrorMessage}</p>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={healthCheckMutation.isPending}
                        onClick={() =>
                          void healthCheckMutation.mutateAsync({
                            providerCode: p.providerCode,
                            stadiumId: effectiveStadiumId,
                          })
                        }
                      >
                        Run Provider Health Check
                      </Button>
                    </SurfaceCard>
                  );
                })}
              </div>
            )}
          </SurfaceCard>
        </section>
      )}

      {effectiveStadium && (
        <ExternalImportPanel
          stadiumId={effectiveStadium.id}
          stadiumCode={effectiveStadium.code}
          onImportStaged={() => {
            void packagesQuery.refetch();
            void readinessQuery.refetch();
            void officialSeatsQuery.refetch();
          }}
        />
      )}

      <SurfaceCard
        tone="default"
        padding="md"
        aria-label="Structured stadium onboarding package submission"
        className="space-y-4"
      >
        <SectionHeader
          title="Structured Onboarding Package (Dry-Run & Staged Import)"
          subtitle="All submitted records enter PENDING_VERIFICATION and stay hidden from public endpoints until a COMMAND_ADMIN verifies and publishes them."
          actions={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPackageJson(createBlankSchemaTemplate(effectiveStadium?.code ?? 'NMS-AHM'));
                setParseError(null);
              }}
            >
              Reset Blank Schema Template
            </Button>
          }
        />

        <FormField id="onboarding-json-editor" label="Onboarding package JSON payload">
          <textarea
            id="onboarding-json-editor"
            value={packageJson}
            onChange={(e) => setPackageJson(e.target.value)}
            rows={12}
            className="w-full rounded-xl border border-white/[0.12] bg-surface-primary p-3.5 font-mono text-xs text-[#6EE7B7] focus:border-[#10B981]/60 focus:outline-none"
            spellCheck={false}
          />
        </FormField>

        {parseError && (
          <StatusBanner title="JSON Parse Error" message={parseError} tone="error" />
        )}
        {Boolean(submissionError) && (
          <StatusBanner
            title="Onboarding Validation Rejected Package"
            message={formatNavigationError(submissionError).message}
            tone="error"
          />
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={previewMutation.isPending || !effectiveStadium}
            leftIcon={<FileCheck2 className="w-4 h-4 text-[#34D399]" aria-hidden="true" />}
            onClick={() => void handleDryRunPreview()}
          >
            Dry-Run Validate (Non-Persistent)
          </Button>

          <Button
            variant="secondary"
            disabled={submitMutation.isPending || !effectiveStadium}
            onClick={() => void handleSubmitPackage(true)}
          >
            Save Dry-Run Audit Report
          </Button>

          <Button
            variant="primary"
            disabled={submitMutation.isPending || !effectiveStadium}
            leftIcon={<Upload className="w-4 h-4" aria-hidden="true" />}
            onClick={() => void handleSubmitPackage(false)}
          >
            Submit Package (Pending Verification)
          </Button>
        </div>

        {previewReport && (
          <SurfaceCard
            tone="subtle"
            padding="sm"
            data-testid="onboarding-validation-report"
            className={
              previewReport.valid
                ? 'border-[#16C784]/40 bg-[#16C784]/8 space-y-3'
                : 'border-[#FF5D73]/40 bg-[#FF5D73]/8 space-y-3'
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {previewReport.valid ? (
                  <CheckCircle2 className="w-4 h-4 text-[#7AE8BE]" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#FFA8B4]" />
                )}
                <span className="font-mono text-xs font-bold text-text-primary">
                  {previewReport.packageName} ({previewReport.packageVersion}) — {previewReport.status}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="text-text-secondary">{previewReport.totalRecords} total</span>
                <span className="text-[#FFA8B4]">{previewReport.errorCount} errors</span>
                <span className="text-[#FFD796]">{previewReport.warningCount} warnings</span>
                <VenueProvenanceBadge status={previewReport.provenanceStatus} compact />
              </div>
            </div>

            {previewReport.issues.length > 0 && (
              <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {previewReport.issues.map((issue) => (
                  <li
                    key={`${issue.issueIndex}-${issue.errorCode}`}
                    className="rounded-lg border border-[rgba(130,144,168,0.16)] bg-surface-primary px-3 py-2 font-mono text-[11px] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          issue.severity === 'ERROR'
                            ? 'text-[#FFA8B4] font-bold'
                            : 'text-[#FFD796] font-bold'
                        }
                      >
                        [{issue.severity}]
                      </span>
                      <span className="text-[#34D399]">{issue.entityScope}</span>
                      {issue.identifier && <span className="text-text-secondary">({issue.identifier})</span>}
                      <span className="text-text-primary">{issue.message}</span>
                    </div>
                    <span className="text-[10px] text-text-secondary">{issue.errorCode}</span>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        )}
      </SurfaceCard>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <SurfaceCard
          tone="default"
          padding="md"
          aria-label="Onboarding package governance history"
          className="xl:col-span-2 space-y-4"
        >
          <SectionHeader
            title="Onboarding Audit History & Approval Queue"
            actions={
              isAdmin ? (
                <input
                  type="text"
                  value={decisionReason}
                  onChange={(e) => setDecisionReason(e.target.value)}
                  placeholder="Reason / note for verify, reject, or withdraw..."
                  aria-label="Governance decision reason"
                  className="w-full sm:w-72 min-h-9 rounded-xl border border-white/[0.12] bg-surface-primary px-3 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/75 focus:border-[#10B981]/50 focus:outline-none"
                />
              ) : undefined
            }
          />

          {Boolean(actionError) && (
            <StatusBanner
              title="Governance Action Failed"
              message={formatNavigationError(actionError).message}
              tone="error"
            />
          )}

          {packagesQuery.isLoading ? (
            <SkeletonBlock rows={3} />
          ) : packages.length === 0 ? (
            <EmptyState
              title="No Onboarding Packages"
              description={`No onboarding packages submitted yet for ${effectiveStadium?.code ?? 'this stadium'}.`}
            />
          ) : (
            <div className="space-y-3">
              {packages.map((pkg) => (
                <SurfaceCard key={pkg.id} tone="subtle" padding="sm" className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-text-primary">
                          {pkg.packageName} v{pkg.packageVersion}
                        </span>
                        <VenueProvenanceBadge status={pkg.provenanceStatus} compact />
                        {pkg.dryRun && (
                          <StatusBadge tone="neutral" className="font-mono text-[10px]">
                            DRY RUN
                          </StatusBadge>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-text-secondary">
                        Submitted by {pkg.submittedBy} • Status: {pkg.status} • {pkg.totalRecords}{' '}
                        records ({pkg.errorCount} err / {pkg.warningCount} warn)
                      </div>
                      {pkg.sourceAttribution && (
                        <div className="mt-0.5 text-[11px] text-text-secondary">
                          Source: {pkg.sourceAttribution}
                        </div>
                      )}
                      {pkg.rejectionReason && (
                        <div className="mt-1 text-[11px] text-[#FFA8B4]">
                          Rejected ({pkg.rejectedBy}): {pkg.rejectionReason}
                        </div>
                      )}
                      {pkg.withdrawalReason && (
                        <div className="mt-1 text-[11px] text-[#FFD796]">
                          Withdrawn ({pkg.withdrawnBy}): {pkg.withdrawalReason}
                        </div>
                      )}
                    </div>

                    {!pkg.dryRun && (
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setCurrentScreen('spatial-review')}
                        >
                          Open Spatial Review
                        </Button>
                      </div>
                    )}
                    {isAdmin && !pkg.dryRun && (
                      <div className="flex flex-wrap gap-1.5">
                        {pkg.status === 'PENDING_VERIFICATION' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<ShieldCheck className="w-3 h-3 text-[#34D399]" aria-hidden="true" />}
                            onClick={() => void handleDecision(pkg, 'verify')}
                          >
                            Verify
                          </Button>
                        )}
                        {pkg.status === 'VERIFIED' && (
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={<CheckCircle2 className="w-3 h-3" aria-hidden="true" />}
                            onClick={() => void handleDecision(pkg, 'publish')}
                          >
                            Publish
                          </Button>
                        )}
                        {(pkg.status === 'PENDING_VERIFICATION' || pkg.status === 'VERIFIED') && (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => void handleDecision(pkg, 'reject')}
                          >
                            Reject
                          </Button>
                        )}
                        {(pkg.status === 'VERIFIED' || pkg.status === 'PUBLISHED') && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleDecision(pkg, 'withdraw')}
                          >
                            Withdraw
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard
          tone="default"
          padding="md"
          aria-label="Official seat inventory summary"
          className="space-y-3"
        >
          <SectionHeader title={`Official Seat Inventory (${officialSeats.length})`} />
          {officialSeatsQuery.isLoading ? (
            <SkeletonBlock rows={2} />
          ) : officialSeats.length === 0 ? (
            <StatusBanner
              tone="warning"
              title="No Official Seats Imported"
              message={`No official seats imported for ${effectiveStadium?.code ?? 'this stadium'}. Interactive 3D PREVIEW-* seats remain strictly non-bookable visual references.`}
              action={<AlertTriangle className="w-4 h-4 text-[#FFD796]" aria-hidden="true" />}
            />
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {officialSeats.slice(0, 25).map((seat) => (
                <SurfaceCard
                  key={seat.id}
                  tone="subtle"
                  padding="sm"
                  className="flex items-center justify-between gap-2 font-mono text-[11px]"
                >
                  <div>
                    <div className="font-bold text-text-primary">{seat.officialSeatCode}</div>
                    <div className="text-[10px] text-text-secondary">
                      Sec {seat.sectionCode} • Row {seat.rowCode} • #{seat.seatNumber}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <VenueProvenanceBadge status={seat.provenanceStatus} compact />
                    <span className="text-[10px] text-text-secondary">
                      {seat.availabilityStatus}
                    </span>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>

      {effectiveStadiumId && (
        <SpatialMappingGovernancePanel
          stadiumId={effectiveStadiumId}
          stadiumCode={effectiveStadium?.code ?? 'NMS-AHM'}
          authState={authState}
        />
      )}
    </div>
  );
}
