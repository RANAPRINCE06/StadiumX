import { Box, Eye, Globe2, Layers, ShieldAlert } from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import type { StadiumDto } from '@/shared/types/venue';
import { NMS_ESTIMATED_REFERENCE_MANIFEST } from '../models/nmsEstimatedReference';
import type {
  DigitalTwinAssetValidationResult,
  DigitalTwinSpatialFrameSummary,
} from '../types/digitalTwin';

export interface DigitalTwinEmptyStateProps {
  stadium: StadiumDto;
  validation: DigitalTwinAssetValidationResult;
  spatialFrame: DigitalTwinSpatialFrameSummary;
  webglSupported: boolean;
  onEnableReferencePreview?: () => void;
}

export function DigitalTwinEmptyState({
  stadium,
  validation,
  spatialFrame,
  webglSupported,
  onEnableReferencePreview,
}: DigitalTwinEmptyStateProps) {
  const supportsEstimatedReference =
    stadium.code?.toUpperCase() === NMS_ESTIMATED_REFERENCE_MANIFEST.stadiumCode &&
    Boolean(onEnableReferencePreview);
  return (
    <div
      data-testid="digital-twin-empty-state"
      className="rounded-2xl border border-dashed border-white/15 bg-black/45 p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-400/30 flex items-center justify-center shrink-0">
            <StadiumXLogo variant="icon" size="sm" decorative />
          </div>
          <div>
            <h3 className="font-headline font-bold text-base uppercase tracking-wider text-white">
              3D Digital Twin Not Yet Published
            </h3>
            <p className="text-[11px] font-mono text-zinc-400">
              {stadium.name} ({stadium.code}) • Provenance Gate Active
            </p>
          </div>
        </div>
        <VenueProvenanceBadge status={validation.provenanceStatus} />
      </div>

      <NavigationStatusBanner
        tone={validation.status === 'unverified_blocked' ? 'warning' : 'info'}
        title="3D Digital Twin Not Yet Published"
        message={
          validation.status === 'unverified_blocked'
            ? `A 3D model candidate is classified as ${validation.provenanceStatus}. Only VERIFIED or PUBLISHED venue models may be rendered publicly. Verified 3D model assets and surveyed venue geometry are required before the actual stadium can be visualized.`
            : `Verified 3D model assets and surveyed venue geometry have not yet been published for ${stadium.name} (${stadium.code}). StadiumX does not substitute synthetic stadium bowls, stands, roofs, or placeholder meshes.`
        }
      />

      {/* Explicit Coordinate & Readiness Metadata (Never promotes CRS presence to a verified 3D model) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl bg-black/40 border border-white/10 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Globe2 className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              Coordinate Reference Readiness
            </span>
            <VenueProvenanceBadge
              status={spatialFrame.crsProvenanceStatus ?? 'UNVERIFIED'}
              compact
            />
          </div>
          {spatialFrame.crsVerified ? (
            <p className="text-xs font-mono text-emerald-300">
              EPSG:{spatialFrame.projectedSrid ?? spatialFrame.geographicSrid} ({spatialFrame.unitOfMeasure}) • v{spatialFrame.coordinateVersion}
            </p>
          ) : (
            <p className="text-xs font-mono text-amber-200">
              No VERIFIED public coordinate reference frame available.
            </p>
          )}
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            {spatialFrame.axisMappingLabel}
          </p>
        </div>

        <div className="rounded-xl bg-black/40 border border-white/10 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              3D Asset Contract Status
            </span>
            {validation.dracoVersion && (
              <span className="font-mono text-[10px] text-zinc-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded">
                Draco v{validation.dracoVersion}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed">{validation.reason}</p>
          {validation.missingContractFields.length > 0 && (
            <p className="font-mono text-[10px] text-zinc-400">
              Missing for live rendering: {validation.missingContractFields.join(', ')}
            </p>
          )}
        </div>
      </div>

      {supportsEstimatedReference && (
        <div
          data-testid="nms-reference-preview-card"
          className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Box className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-200">
                Approximate Visual Reference Available (ESTIMATED)
              </span>
            </div>
            <VenueProvenanceBadge status="ESTIMATED" compact />
          </div>
          <p className="text-xs text-amber-100/90 leading-relaxed">
            An approximate 3D model reconstructed from Populous, Walter P Moore, and Wikimedia Commons visual references (<code className="font-mono">v{NMS_ESTIMATED_REFERENCE_MANIFEST.modelVersion}</code>, {(NMS_ESTIMATED_REFERENCE_MANIFEST.fileSizeBytes / 1024).toFixed(0)} KB GLB) is available strictly as an <strong>ESTIMATED reference visualization</strong>—not a surveyed operational digital twin.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] text-zinc-300">
              SHA-256: {NMS_ESTIMATED_REFERENCE_MANIFEST.checksumSha256.slice(0, 12)}… •{' '}
              {NMS_ESTIMATED_REFERENCE_MANIFEST.triangleCount.toLocaleString()} tris
            </span>
            <button
              type="button"
              disabled={!webglSupported}
              onClick={onEnableReferencePreview}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-400/20 hover:bg-amber-400/30 disabled:opacity-40 disabled:cursor-not-allowed px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-amber-100 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              Launch Reference 3D Model (ESTIMATED)
            </button>
          </div>
        </div>
      )}

      {!webglSupported && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-center gap-2 text-xs text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            WebGL rendering context is unavailable in this environment; 2D Venue Explorer remains active.
          </span>
        </div>
      )}
    </div>
  );
}
