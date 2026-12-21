import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  FileCode2,
  Lock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import type { GovernanceAuthState } from '@/features/digital-twin/governance/governanceUtils';
import { isCommandAdminRole } from '@/features/digital-twin/governance/governanceUtils';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import {
  useCommitSpatialMappingImportMutation,
  useGovernSpatialMappingMutation,
  useOperatorSpatialMappings,
  usePreviewSpatialMappingImportMutation,
} from '@/features/venues/hooks/useVenueExplorer';
import {
  Button,
  FormField,
  SectionHeader,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import type {
  SpatialMappingImportCommand,
  SpatialMappingImportResultDto,
} from '@/shared/types/venue';

function createSpatialMappingImportTemplate(): string {
  const sample: SpatialMappingImportCommand = {
    dryRun: false,
    sourceAttribution: 'Official CAD Survey Surveyed Reference v1',
    defaultProvenanceMode: 'PENDING_VERIFICATION',
    sections: [
      {
        sectionCode: 'SEC-EAST-L1',
        name: 'East Lower Stand Pavilion',
        tier: 'LOWER_TIER',
        standName: 'East Stand',
        blockCode: 'BLK-E1',
        levelIndex: 0,
        capacity: 1200,
        localCenterX: 118,
        localCenterY: 0,
        localCenterZ: 12,
      },
    ],
    gates: [
      {
        gateCode: 'GATE-SURV-E1',
        name: 'East Concourse Surveyed Entrance 1',
        gateType: 'SPECTATOR_ENTRANCE',
        levelIndex: 0,
        localX: 178,
        localY: 0,
        localZ: 8.5,
        turnstileCount: 12,
        accessible: true,
        entryRestrictions: 'East Lower & Club Ticketholders',
        associatedSectionCodes: ['SEC-EAST-L1'],
      },
    ],
    seats: [
      {
        tier: 'LOWER_TIER',
        standName: 'East Stand',
        sectionCode: 'SEC-EAST-L1',
        blockCode: 'BLK-E1',
        rowCode: 'A',
        seatNumber: '1',
        officialSeatCode: 'NMS-EL1-BLK1-A-1',
        localX: 112.4,
        localY: 2.1,
        localZ: 9.4,
      },
    ],
  };
  return JSON.stringify(sample, null, 2);
}

export interface SpatialMappingGovernancePanelProps {
  stadiumId: string;
  stadiumCode: string;
  authState: GovernanceAuthState;
}

export function SpatialMappingGovernancePanel({
  stadiumId,
  stadiumCode,
  authState,
}: SpatialMappingGovernancePanelProps) {
  const isAdmin = isCommandAdminRole(authState);
  const operatorAuth = useMemo(
    () => ({
      backendRole: authState.backendRole,
      isAuthenticated: authState.backendSyncStatus === 'authenticated',
    }),
    [authState.backendRole, authState.backendSyncStatus],
  );

  const mappingsQuery = useOperatorSpatialMappings(stadiumId, {
    auth: operatorAuth,
    enabled: Boolean(stadiumId),
  });
  const previewMutation = usePreviewSpatialMappingImportMutation(stadiumId, operatorAuth);
  const commitMutation = useCommitSpatialMappingImportMutation(stadiumId, operatorAuth);
  const governMutation = useGovernSpatialMappingMutation(stadiumId, operatorAuth);

  const [payloadText, setPayloadText] = useState<string>(() =>
    createSpatialMappingImportTemplate(),
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [validationReport, setValidationReport] =
    useState<SpatialMappingImportResultDto | null>(null);
  const [decisionReason, setDecisionReason] = useState<string>('');
  const [actionError, setActionError] = useState<unknown>(null);

  const parseImportPayload = (): SpatialMappingImportCommand | null => {
    try {
      const parsed = JSON.parse(payloadText) as SpatialMappingImportCommand;
      setParseError(null);
      return parsed;
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON payload');
      return null;
    }
  };

  const handlePreview = async () => {
    setActionError(null);
    const cmd = parseImportPayload();
    if (!cmd) return;
    try {
      const report = await previewMutation.mutateAsync({ ...cmd, dryRun: true });
      setValidationReport(report);
    } catch (err) {
      setActionError(err);
    }
  };

  const handleCommit = async () => {
    setActionError(null);
    const cmd = parseImportPayload();
    if (!cmd) return;
    try {
      const report = await commitMutation.mutateAsync({ ...cmd, dryRun: false });
      setValidationReport(report);
    } catch (err) {
      setActionError(err);
    }
  };

  const handleDecision = async (
    entityType: 'section' | 'gate' | 'seat',
    entityId: string,
    action: 'VERIFY' | 'PUBLISH' | 'REJECT' | 'WITHDRAW',
  ) => {
    setActionError(null);
    const reason =
      decisionReason.trim() ||
      (action === 'REJECT'
        ? 'Rejected during operator spatial mapping review'
        : action === 'WITHDRAW'
          ? 'Withdrawn from public spatial map'
          : `Approved (${action}) by ${authState.backendRole ?? 'COMMAND_ADMIN'}`);
    try {
      await governMutation.mutateAsync({
        entityType,
        entityId,
        command: { action, reason },
      });
    } catch (err) {
      setActionError(err);
    }
  };

  const bundle = mappingsQuery.data;

  return (
    <SurfaceCard
      tone="default"
      padding="md"
      data-testid="spatial-mapping-governance-panel"
      className="space-y-5"
    >
      <SectionHeader
        title="Verified Seat & Gate Spatial Mapping Governance"
        subtitle={`Import, validate, and govern hierarchical sections, entrances/gates, and official seats for ${stadiumCode}`}
        actions={
          <StatusBadge tone={bundle?.hasVerifiedMappings ? 'success' : 'warning'}>
            {bundle?.hasVerifiedMappings
              ? `${bundle.sections.filter((s) => s.provenanceStatus === 'VERIFIED' || s.provenanceStatus === 'PUBLISHED').length} Verified Sections`
              : 'Estimated Fallback Only'}
          </StatusBadge>
        }
      />

      {!isAdmin && (
        <StatusBanner
          tone="info"
          title="Staff Stage & Review Mode"
          message="STAFF operators can validate and stage mapping imports into PENDING_VERIFICATION. Promoting records to VERIFIED or PUBLISHED requires COMMAND_ADMIN."
          action={<Lock className="w-4 h-4 text-[#7DD3FC]" aria-hidden="true" />}
        />
      )}

      {/* Structured Import Form */}
      <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
            <FileCode2 className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
            Structured Section, Gate &amp; Seat Mapping Import (JSON)
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPayloadText(createSpatialMappingImportTemplate())}
          >
            Load Sample Template
          </Button>
        </div>

        <FormField
          id="spatial-mapping-import-json"
          label="Spatial Mapping Package JSON"
          error={parseError ?? undefined}
        >
          <textarea
            id="spatial-mapping-import-json"
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            rows={8}
            spellCheck={false}
            className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-[11px] font-mono text-text-primary focus:outline-none focus:border-[#10B981]/60"
          />
        </FormField>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
            onClick={() => void handlePreview()}
            disabled={previewMutation.isPending}
          >
            {previewMutation.isPending ? 'Validating...' : 'Dry-Run Validate'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Upload className="w-3.5 h-3.5" aria-hidden="true" />}
            onClick={() => void handleCommit()}
            disabled={commitMutation.isPending}
          >
            {commitMutation.isPending ? 'Staging...' : 'Stage Pending Mapping'}
          </Button>
        </div>

        {actionError !== null && (
          <StatusBanner
            tone="error"
            title="Spatial Mapping Action Failed"
            message={formatNavigationError(actionError).message}
          />
        )}

        {validationReport && (
          <SurfaceCard
            tone="subtle"
            padding="sm"
            data-testid="spatial-mapping-validation-report"
            className="space-y-2 border-white/[0.1]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-text-primary">
                {validationReport.dryRun ? 'Dry-Run Validation' : 'Committed Batch'} •{' '}
                {validationReport.valid ? 'PASSED' : 'BLOCKED'}
              </span>
              <span className="font-mono text-[11px] text-text-secondary">
                Provenance: {validationReport.assignedProvenance} • Sections:{' '}
                {validationReport.sectionsProcessed} • Gates:{' '}
                {validationReport.gatesProcessed} • Seats:{' '}
                {validationReport.seatsProcessed} • Errors: {validationReport.errorCount}
              </span>
            </div>
            {validationReport.issues.length > 0 && (
              <ul className="space-y-1 max-h-40 overflow-y-auto text-[11px]">
                {validationReport.issues.map((issue, idx) => (
                  <li
                    key={`${issue.entityType}-${issue.referenceCode}-${issue.errorCode}-${idx}`}
                    className="rounded-lg bg-black/30 px-2.5 py-1.5 flex items-start gap-2"
                  >
                    <AlertTriangle
                      className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-mono text-text-primary">
                        [{issue.severity}] {issue.entityType} {issue.referenceCode} (
                        {issue.errorCode}):
                      </strong>{' '}
                      <span className="text-text-secondary">{issue.message}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        )}
      </div>

      {/* Audit Reason Input for Admin Decisions */}
      {isAdmin && (
        <FormField
          id="spatial-mapping-decision-reason"
          label="Decision / Rejection Audit Reason"
        >
          <input
            id="spatial-mapping-decision-reason"
            type="text"
            value={decisionReason}
            onChange={(e) => setDecisionReason(e.target.value)}
            placeholder="Survey dossier reference or rejection explanation"
            className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs text-text-primary"
          />
        </FormField>
      )}

      {/* Operator Mapping Catalog Summary */}
      {mappingsQuery.isLoading ? (
        <SkeletonBlock rows={3} />
      ) : !bundle ? (
        <StatusBanner
          tone="warning"
          title="Operator Spatial Mapping Registry Unavailable"
          message="Could not load spatial mapping records for this stadium."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Sections Table */}
          <div className="space-y-2">
            <h4 className="font-headline text-xs font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              Sections ({bundle.sections.length})
            </h4>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {bundle.sections.map((section) => (
                <SurfaceCard
                  key={section.id}
                  tone="subtle"
                  padding="sm"
                  className="space-y-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-semibold text-text-primary">
                        {section.sectionCode} • {section.name}
                      </div>
                      <div className="text-[11px] text-text-secondary">
                        Tier: {section.tier}
                        {section.standName ? ` • ${section.standName}` : ''}
                        {section.blockCode ? ` • ${section.blockCode}` : ''}
                        {` • Seats: ${section.mappedSeatCount}`}
                      </div>
                    </div>
                    <VenueProvenanceBadge status={section.provenanceStatus} compact />
                  </div>
                  {isAdmin && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {section.provenanceStatus !== 'VERIFIED' &&
                        section.provenanceStatus !== 'PUBLISHED' &&
                        section.provenanceStatus !== 'ESTIMATED' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<CheckCircle2 className="w-3 h-3 text-[#34D399]" aria-hidden="true" />}
                            onClick={() => void handleDecision('section', section.id, 'VERIFY')}
                          >
                            Verify
                          </Button>
                        )}
                      {section.provenanceStatus === 'VERIFIED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => void handleDecision('section', section.id, 'PUBLISH')}
                        >
                          Publish
                        </Button>
                      )}
                      {section.provenanceStatus !== 'REJECTED' && (
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={<XCircle className="w-3 h-3" aria-hidden="true" />}
                          onClick={() => void handleDecision('section', section.id, 'REJECT')}
                        >
                          Reject
                        </Button>
                      )}
                    </div>
                  )}
                </SurfaceCard>
              ))}
            </div>
          </div>

          {/* Gates Table */}
          <div className="space-y-2">
            <h4 className="font-headline text-xs font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
              <DoorOpen className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
              Gates &amp; Entrances ({bundle.gates.length})
            </h4>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {bundle.gates.map((gate) => (
                <SurfaceCard
                  key={gate.id}
                  tone="subtle"
                  padding="sm"
                  className="space-y-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-semibold text-text-primary">
                        {gate.gateCode} • {gate.name}
                      </div>
                      <div className="text-[11px] text-text-secondary">
                        Type: {gate.gateType} • Turnstiles: {gate.turnstileCount} •{' '}
                        {gate.accessible ? 'Accessible' : 'Standard'}
                      </div>
                      {gate.associatedSectionCodes.length > 0 && (
                        <div className="text-[10px] font-mono text-[#7DD3FC]">
                          Sections: {gate.associatedSectionCodes.join(', ')}
                        </div>
                      )}
                    </div>
                    <VenueProvenanceBadge status={gate.provenanceStatus} compact />
                  </div>
                  {isAdmin && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {gate.provenanceStatus !== 'VERIFIED' &&
                        gate.provenanceStatus !== 'PUBLISHED' &&
                        gate.provenanceStatus !== 'ESTIMATED' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<CheckCircle2 className="w-3 h-3 text-[#34D399]" aria-hidden="true" />}
                            onClick={() => void handleDecision('gate', gate.id, 'VERIFY')}
                          >
                            Verify
                          </Button>
                        )}
                      {gate.provenanceStatus === 'VERIFIED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => void handleDecision('gate', gate.id, 'PUBLISH')}
                        >
                          Publish
                        </Button>
                      )}
                      {gate.provenanceStatus !== 'REJECTED' && (
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={<ShieldAlert className="w-3 h-3" aria-hidden="true" />}
                          onClick={() => void handleDecision('gate', gate.id, 'REJECT')}
                        >
                          Reject
                        </Button>
                      )}
                    </div>
                  )}
                </SurfaceCard>
              ))}
            </div>
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}
