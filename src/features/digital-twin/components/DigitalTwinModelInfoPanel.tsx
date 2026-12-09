import { Box, CheckCircle2, Compass, Layers, ShieldCheck } from 'lucide-react';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import type { StadiumLevelDto } from '@/shared/types/venue';
import { formatBytes, formatTimestamp } from '../governance/governanceUtils';
import type {
  DigitalTwinAssetValidationResult,
  Venue3DModelManifestDto,
} from '../types/digitalTwin';

export interface DigitalTwinModelInfoPanelProps {
  validation: DigitalTwinAssetValidationResult;
  backendManifest?: Venue3DModelManifestDto | null;
  levels: readonly StadiumLevelDto[];
}

/**
 * Displays verified model metadata and integrity details without exposing
 * private storage internals or operator-only notes to public viewers.
 */
export function DigitalTwinModelInfoPanel({
  validation,
  backendManifest = null,
  levels,
}: DigitalTwinModelInfoPanelProps) {
  if (!validation.canRenderCanvas) {
    return null;
  }

  const levelMap = new Map(levels.map((l) => [l.id, l]));
  const supportedIds =
    backendManifest?.supportedLevelIds ?? validation.supportedLevelIds ?? [];
  const supportedLevelLabels =
    supportedIds.length === 0
      ? 'Full-Stadium Asset (No Per-Level Split Declared)'
      : supportedIds
          .map((id) => {
            const lvl = levelMap.get(id);
            return lvl ? `L${lvl.levelIndex}: ${lvl.name}` : id;
          })
          .join(', ');

  const integrityLabel =
    backendManifest?.activeAsset?.integrityStatus ??
    (validation.checksumSha256 ? 'CHECKSUM_PRESENT' : 'UNDECLARED');

  const publicationStatusLabel = backendManifest
    ? backendManifest.withdrawn
      ? 'WITHDRAWN'
      : backendManifest.active
        ? 'ACTIVE_PUBLIC'
        : 'INACTIVE'
    : validation.isPublicVerified
      ? 'PUBLIC_VERIFIED'
      : 'OPERATOR_PREVIEW';

  return (
    <section
      aria-label="Published 3D model information"
      data-testid="digital-twin-model-info-panel"
      className="rounded-xl border border-white/10 bg-black/45 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Box className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          <div>
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
              {validation.modelName ?? 'Published 3D Model'}
              {validation.manifestVersion ? ` • v${validation.manifestVersion}` : ''}
            </h3>
            <p className="font-mono text-[10px] text-zinc-400">
              Technical file integrity and real-world geospatial provenance are verified independently.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <VenueProvenanceBadge status={validation.provenanceStatus} compact />
          <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-200">
            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
            {publicationStatusLabel}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px] font-mono">
        <div className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-cyan-300">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Asset Integrity &amp; Delivery Contract</span>
          </div>
          <dl className="grid grid-cols-3 gap-y-1.5 gap-x-2">
            <dt className="text-zinc-500">Format</dt>
            <dd className="col-span-2 text-white">
              {(validation.format ?? 'GLB').toUpperCase()}
              {validation.dracoVersion ? ` (Draco v${validation.dracoVersion})` : ''}
            </dd>
            <dt className="text-zinc-500">Asset Size</dt>
            <dd className="col-span-2 text-white">
              {formatBytes(validation.assetSizeBytes)}
            </dd>
            <dt className="text-zinc-500">Integrity</dt>
            <dd className="col-span-2 text-emerald-300">{integrityLabel}</dd>
            <dt className="text-zinc-500">SHA-256</dt>
            <dd className="col-span-2 text-zinc-300 break-all">
              {validation.checksumSha256 ?? 'Not provided'}
            </dd>
            <dt className="text-zinc-500">Published</dt>
            <dd className="col-span-2 text-zinc-300">
              {formatTimestamp(validation.publishedAt ?? backendManifest?.publishedAt)}
              {validation.isPublicVerified && backendManifest?.publishedBy
                ? ` • ${backendManifest.publishedBy}`
                : ''}
            </dd>
          </dl>
        </div>

        <div className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-300">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Provenance, Coordinate Frame &amp; Bounds</span>
          </div>
          <dl className="grid grid-cols-3 gap-y-1.5 gap-x-2">
            <dt className="text-zinc-500">Frame / Units</dt>
            <dd className="col-span-2 text-white">
              {validation.coordinateFrame ?? backendManifest?.coordinateFrame ?? 'THREE_JS_Y_UP'} (
              {validation.coordinateUnits ?? backendManifest?.coordinateUnits ?? 'METERS'})
            </dd>
            <dt className="text-zinc-500">Origin</dt>
            <dd className="col-span-2 text-zinc-200">
              {backendManifest?.originMetadata
                ? `(${backendManifest.originMetadata.x ?? 0}, ${backendManifest.originMetadata.y ?? 0}, ${backendManifest.originMetadata.z ?? 0}) ${backendManifest.originMetadata.referencePoint ?? ''}`
                : 'Not specified'}
            </dd>
            <dt className="text-zinc-500">Bounds</dt>
            <dd className="col-span-2 text-zinc-200">
              {backendManifest?.boundsMetadata
                ? `X[${backendManifest.boundsMetadata.minX ?? '—'}, ${backendManifest.boundsMetadata.maxX ?? '—'}] Y[${backendManifest.boundsMetadata.minY ?? '—'}, ${backendManifest.boundsMetadata.maxY ?? '—'}] Z[${backendManifest.boundsMetadata.minZ ?? '—'}, ${backendManifest.boundsMetadata.maxZ ?? '—'}]`
                : 'Derived from model bounding box'}
            </dd>
            <dt className="text-zinc-500 flex items-center gap-1">
              <Layers className="w-3 h-3" aria-hidden="true" />
              Levels
            </dt>
            <dd className="col-span-2 text-zinc-200">{supportedLevelLabels}</dd>
          </dl>
        </div>
      </div>
    </section>
  );
}
