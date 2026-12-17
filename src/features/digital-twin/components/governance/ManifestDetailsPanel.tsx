import {
  Ban,
  CheckCircle2,
  Compass,
  Edit3,
  ExternalLink,
  FileCheck2,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import type { StadiumDto, StadiumLevelDto } from '@/shared/types/venue';
import {
  canPerformGovernanceAction,
  formatBytes,
  formatTimestamp,
  isActionEligibleForManifest,
  type GovernanceAuthState,
} from '../../governance/governanceUtils';
import type {
  Venue3DModelManifestDto,
  Venue3DModelValidationResultDto,
} from '../../types/digitalTwin';
import { DraftAssetUploadPanel } from './DraftAssetUploadPanel';
import {
  AssetIntegrityBadge,
  LifecycleStateBadges,
  ValidationStatusBadge,
} from './GovernanceStatusBadges';
import type { GovernanceTransitionKind } from './ManifestTransitionDialog';

export interface ManifestDetailsPanelProps {
  stadium: StadiumDto;
  levels: readonly StadiumLevelDto[];
  manifest: Venue3DModelManifestDto | null;
  auth: GovernanceAuthState;
  latestValidationResult?: Venue3DModelValidationResultDto | null;
  isActionPending: boolean;
  isUploadPending?: boolean;
  uploadProgress?: number | null;
  uploadError?: unknown;
  onEditDraft: (manifest: Venue3DModelManifestDto) => void;
  onValidate: (manifest: Venue3DModelManifestDto) => void;
  onUploadAsset?: (
    manifest: Venue3DModelManifestDto,
    file: File,
    replace: boolean,
  ) => Promise<void>;
  onRequestTransition: (
    action: GovernanceTransitionKind,
    manifest: Venue3DModelManifestDto,
  ) => void;
  onOpenDigitalTwinViewer: (stadium: StadiumDto) => void;
}

export function ManifestDetailsPanel({
  stadium,
  levels,
  manifest,
  auth,
  latestValidationResult = null,
  isActionPending,
  isUploadPending = false,
  uploadProgress = null,
  uploadError = null,
  onEditDraft,
  onValidate,
  onUploadAsset,
  onRequestTransition,
  onOpenDigitalTwinViewer,
}: ManifestDetailsPanelProps) {
  if (!manifest) {
    return (
      <section
        aria-label="Manifest Details"
        className="sx-surface rounded-2xl border border-[rgba(130,144,168,0.2)] p-5"
      >
        <NavigationStatusBanner
          tone="info"
          title="Select a Manifest Record"
          message="Select any manifest row from the registry or version history to inspect full technical validation, provenance status, origin/bounds metadata, and authorized lifecycle controls."
        />
      </section>
    );
  }

  const levelMap = new Map(levels.map((l) => [l.id, l]));
  const canEditDraft =
    canPerformGovernanceAction(auth, 'update_draft') &&
    isActionEligibleForManifest(manifest, 'update_draft');
  const canValidate =
    canPerformGovernanceAction(auth, 'validate') &&
    isActionEligibleForManifest(manifest, 'validate');
  const showAdminControls = canPerformGovernanceAction(auth, 'verify');

  const canVerify =
    showAdminControls && isActionEligibleForManifest(manifest, 'verify');
  const canPublish =
    showAdminControls && isActionEligibleForManifest(manifest, 'publish');
  const canReject =
    showAdminControls && isActionEligibleForManifest(manifest, 'reject');
  const canWithdraw =
    showAdminControls && isActionEligibleForManifest(manifest, 'withdraw');

  const matchingValidation =
    latestValidationResult && latestValidationResult.modelId === manifest.id
      ? latestValidationResult
      : null;

  return (
    <section
      aria-label={`Manifest details for ${manifest.modelName} v${manifest.modelVersion}`}
      className="sx-surface rounded-2xl border border-[rgba(130,144,168,0.2)] p-5 space-y-5"
    >
      {/* Title & Status Strip */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline font-black text-lg uppercase tracking-tight text-white">
              {manifest.modelName}
            </h2>
            <span className="rounded-full bg-[#10B981]/15 border border-[#10B981]/40 px-2.5 py-0.5 font-mono text-xs font-bold text-[#A7F3D0]">
              v{manifest.modelVersion}
            </span>
          </div>
          {manifest.description && (
            <p className="text-xs text-zinc-300 max-w-2xl">{manifest.description}</p>
          )}
          <p className="font-mono text-[10px] text-zinc-500">
            Manifest ID: {manifest.id}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <VenueProvenanceBadge status={manifest.provenanceStatus} />
          <ValidationStatusBadge status={manifest.validationStatus} />
          <AssetIntegrityBadge status={manifest.activeAsset?.integrityStatus ?? 'NO_ASSET'} />
          <LifecycleStateBadges active={manifest.active} withdrawn={manifest.withdrawn} />
        </div>
      </div>

      {/* Explicit Three-Stage Separation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              1. Technical Validation
            </span>
            <ValidationStatusBadge status={manifest.validationStatus} />
          </div>
          <p className="text-[11px] text-zinc-300">
            {manifest.validationNotes ??
              'Checks URL safety, GLB/GLTF extension, SHA-256 checksum, frame, and bounds. Never promotes provenance.'}
          </p>
          <p className="font-mono text-[10px] text-zinc-500">
            Validated: {formatTimestamp(manifest.validatedAt)}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              2. Provenance Verification
            </span>
            <VenueProvenanceBadge status={manifest.provenanceStatus} compact />
          </div>
          <p className="text-[11px] text-zinc-300">
            {manifest.verifiedAt
              ? `Verified by ${manifest.verifiedBy ?? 'COMMAND_ADMIN'}`
              : 'Requires successful technical validation and explicit COMMAND_ADMIN verification.'}
          </p>
          <p className="font-mono text-[10px] text-zinc-500">
            Verified: {formatTimestamp(manifest.verifiedAt)}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#6EE7B7]" aria-hidden="true" />
              3. Publication Approval
            </span>
            <LifecycleStateBadges active={manifest.active} withdrawn={manifest.withdrawn} />
          </div>
          <p className="text-[11px] text-zinc-300">
            {manifest.withdrawn
              ? `Withdrawn by ${manifest.withdrawnBy ?? 'COMMAND_ADMIN'}: ${manifest.withdrawalReason ?? 'No reason'}`
              : manifest.publishedAt
                ? `Published by ${manifest.publishedBy ?? 'COMMAND_ADMIN'}`
                : 'Not published to public Digital Twin discovery.'}
          </p>
          <p className="font-mono text-[10px] text-zinc-500">
            {manifest.withdrawn
              ? `Withdrawn: ${formatTimestamp(manifest.withdrawnAt)}`
              : `Published: ${formatTimestamp(manifest.publishedAt)}`}
          </p>
        </div>
      </div>

      {matchingValidation && (
        <div className="space-y-2">
          <NavigationStatusBanner
            tone={matchingValidation.valid ? 'info' : 'error'}
            title={
              matchingValidation.valid
                ? `Technical Validation Passed (${matchingValidation.provenanceStatus} Unchanged)`
                : 'Technical Validation Failed'
            }
            message={
              matchingValidation.errors.length > 0
                ? matchingValidation.errors.join('; ')
                : matchingValidation.note
            }
          />
          {Array.isArray(matchingValidation.warnings) &&
            matchingValidation.warnings.length > 0 && (
              <NavigationStatusBanner
                tone="warning"
                title="Technical Validation Warnings"
                message={matchingValidation.warnings.join('; ')}
              />
            )}
        </div>
      )}

      <DraftAssetUploadPanel
        manifest={manifest}
        auth={auth}
        isUploadPending={isUploadPending}
        isValidatePending={isActionPending}
        uploadProgress={uploadProgress}
        uploadError={uploadError}
        onUploadAsset={onUploadAsset}
        onValidateStoredAsset={onValidate}
      />

      {/* Role-Gated Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/10 bg-black/45 p-3.5">
        {canPerformGovernanceAction(auth, 'update_draft') && (
          <button
            type="button"
            disabled={!canEditDraft || isActionPending}
            onClick={() => onEditDraft(manifest)}
            title={
              canEditDraft
                ? 'Edit draft manifest metadata'
                : 'Only non-withdrawn DRAFT manifests can be edited'
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 font-mono text-xs uppercase tracking-wider text-white"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
            Edit Draft
          </button>
        )}

        {canPerformGovernanceAction(auth, 'validate') && (
          <button
            type="button"
            disabled={!canValidate || isActionPending}
            onClick={() => onValidate(manifest)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/15 hover:bg-[#10B981]/25 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 font-mono text-xs uppercase tracking-wider text-[#A7F3D0]"
          >
            <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
            Validate Metadata
          </button>
        )}

        {showAdminControls && (
          <>
            <button
              type="button"
              disabled={!canVerify || isActionPending}
              onClick={() => onRequestTransition('verify', manifest)}
              title={
                canVerify
                  ? 'Verify surveyed provenance (COMMAND_ADMIN)'
                  : 'Requires validationStatus = VALIDATED on a non-published candidate'
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 font-mono text-xs uppercase tracking-wider text-emerald-200"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Verify
            </button>

            <button
              type="button"
              disabled={!canPublish || isActionPending}
              onClick={() => onRequestTransition('publish', manifest)}
              title={
                canPublish
                  ? 'Publish VERIFIED model as active public Digital Twin'
                  : 'Requires provenanceStatus = VERIFIED before publication'
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] hover:bg-[#34D399] disabled:opacity-40 disabled:cursor-not-allowed text-[#03140D] font-headline font-bold text-xs uppercase tracking-wider px-4 py-2"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Publish
            </button>

            <button
              type="button"
              disabled={!canReject || isActionPending}
              onClick={() => onRequestTransition('reject', manifest)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-500/10 hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 font-mono text-xs uppercase tracking-wider text-red-200"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              Reject
            </button>

            <button
              type="button"
              disabled={!canWithdraw || isActionPending}
              onClick={() => onRequestTransition('withdraw', manifest)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/50 bg-red-950/50 hover:bg-red-900/60 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 font-mono text-xs uppercase tracking-wider text-red-200"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              Withdraw
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onOpenDigitalTwinViewer(stadium)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 hover:bg-white/10 px-3 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
          Open in Venue Explorer
        </button>
      </div>

      {/* Metadata Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-white/10 bg-black/35 p-4 space-y-2">
          <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
            Asset &amp; Spatial Reference
          </h3>
          <dl className="grid grid-cols-3 gap-y-1.5 gap-x-2 font-mono text-[11px]">
            <dt className="text-zinc-500">Asset URL</dt>
            <dd className="col-span-2 text-[#A7F3D0] break-all">{manifest.assetUrl}</dd>
            <dt className="text-zinc-500">Format / Draco</dt>
            <dd className="col-span-2 text-white">
              {manifest.assetFormat}
              {manifest.dracoVersion ? ` (Draco v${manifest.dracoVersion})` : ''}
            </dd>
            <dt className="text-zinc-500">Asset Size</dt>
            <dd className="col-span-2 text-white">{formatBytes(manifest.assetSizeBytes)}</dd>
            <dt className="text-zinc-500">SHA-256</dt>
            <dd className="col-span-2 text-zinc-300 break-all">{manifest.checksumSha256}</dd>
            <dt className="text-zinc-500">Frame / Units</dt>
            <dd className="col-span-2 text-white">
              {manifest.coordinateFrame} ({manifest.coordinateUnits})
            </dd>
            <dt className="text-zinc-500">Linked CRS ID</dt>
            <dd className="col-span-2 text-zinc-300">
              {manifest.coordinateReferenceId ?? 'None'}
            </dd>
          </dl>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/35 p-4 space-y-3">
          <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
            Origin, Bounds &amp; Supported Levels
          </h3>
          <dl className="grid grid-cols-3 gap-y-1.5 gap-x-2 font-mono text-[11px]">
            <dt className="text-zinc-500">Origin</dt>
            <dd className="col-span-2 text-zinc-200">
              {manifest.originMetadata
                ? `(${manifest.originMetadata.x ?? 0}, ${manifest.originMetadata.y ?? 0}, ${manifest.originMetadata.z ?? 0}) ${manifest.originMetadata.referencePoint ?? ''}`
                : 'Not specified'}
            </dd>
            <dt className="text-zinc-500">Bounds</dt>
            <dd className="col-span-2 text-zinc-200">
              {manifest.boundsMetadata
                ? `X[${manifest.boundsMetadata.minX}, ${manifest.boundsMetadata.maxX}] Y[${manifest.boundsMetadata.minY}, ${manifest.boundsMetadata.maxY}] Z[${manifest.boundsMetadata.minZ}, ${manifest.boundsMetadata.maxZ}] • R=${manifest.boundsMetadata.boundingSphereRadius ?? '—'}m`
                : 'Not specified'}
            </dd>
            <dt className="text-zinc-500">Levels ({manifest.supportedLevelIds.length})</dt>
            <dd className="col-span-2 text-zinc-200">
              {manifest.supportedLevelIds.length === 0
                ? 'None specified'
                : manifest.supportedLevelIds
                    .map((id) => {
                      const lvl = levelMap.get(id);
                      return lvl ? `L${lvl.levelIndex}: ${lvl.name}` : id;
                    })
                    .join(', ')}
            </dd>
            <dt className="text-zinc-500">Created</dt>
            <dd className="col-span-2 text-zinc-300">
              {formatTimestamp(manifest.createdAt)} by {manifest.createdBy ?? 'SYSTEM'}
            </dd>
            <dt className="text-zinc-500">Last Updated</dt>
            <dd className="col-span-2 text-zinc-300">
              {formatTimestamp(manifest.updatedAt)} by {manifest.updatedBy ?? 'SYSTEM'}
            </dd>
            {manifest.rejectionReason && (
              <>
                <dt className="text-red-300">Rejected</dt>
                <dd className="col-span-2 text-red-200">
                  {manifest.rejectionReason} ({manifest.rejectedBy ?? 'COMMAND_ADMIN'} •{' '}
                  {formatTimestamp(manifest.rejectedAt)})
                </dd>
              </>
            )}
          </dl>
        </div>
      </div>
    </section>
  );
}
