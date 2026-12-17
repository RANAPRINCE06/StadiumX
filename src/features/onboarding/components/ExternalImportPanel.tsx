import { useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
  Lock,
  Upload,
  XCircle,
} from 'lucide-react';
import { NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { VenueProvenanceBadge } from '@/features/venues/components/VenueProvenanceBadge';
import {
  usePreviewExternalImportMutation,
  useSubmitExternalImportMutation,
} from '../hooks/useOnboardingData';
import type {
  CsvTargetEntityType,
  ExternalImportCrs,
  ExternalImportFormat,
  ExternalImportPreviewDto,
  OnboardingPackageDto,
} from '../types/onboarding';
import {
  CSV_CANONICAL_FIELDS,
  SUPPORTED_IMPORT_CRS_OPTIONS,
  extractCsvHeaderLine,
  validateSelectedImportFile,
} from '../utils/externalImportClientUtils';

export interface ExternalImportPanelProps {
  stadiumId: string;
  stadiumCode: string;
  onImportStaged?: (pkg: OnboardingPackageDto) => void;
}

export function ExternalImportPanel({
  stadiumId,
  stadiumCode,
  onImportStaged,
}: ExternalImportPanelProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [detectedFormat, setDetectedFormat] = useState<ExternalImportFormat | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const [sourceCrs, setSourceCrs] = useState<ExternalImportCrs>('EPSG:4326');
  const [crsConfirmed, setCrsConfirmed] = useState(false);

  const [csvTarget, setCsvTarget] = useState<CsvTargetEntityType>('GATES');
  const [delimiter, setDelimiter] = useState<',' | ';' | '\t' | '|'>(',');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [rawCsvPreviewText, setRawCsvPreviewText] = useState<string>('');
  const [columnMappings, setColumnMappings] = useState<Record<string, string>>({});

  const [packageName, setPackageName] = useState<string>('');
  const [sourceAttribution, setSourceAttribution] = useState<string>('');
  const [stagingConfirmed, setStagingConfirmed] = useState(false);

  const [previewData, setPreviewData] = useState<ExternalImportPreviewDto | null>(null);
  const [apiError, setApiError] = useState<unknown>(null);
  const [stagedSuccess, setStagedSuccess] = useState<OnboardingPackageDto | null>(null);

  const previewMutation = usePreviewExternalImportMutation();
  const submitMutation = useSubmitExternalImportMutation(stadiumId);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setPreviewData(null);
    setStagedSuccess(null);
    setApiError(null);
    setStagingConfirmed(false);

    if (!file) {
      setSelectedFile(null);
      setDetectedFormat(null);
      setCsvHeaders([]);
      setRawCsvPreviewText('');
      return;
    }

    const check = validateSelectedImportFile(file);
    if (!check.valid || !check.detectedFormat) {
      setSelectedFile(null);
      setDetectedFormat(null);
      setFileError(check.error);
      setCsvHeaders([]);
      return;
    }

    setFileError(null);
    setSelectedFile(file);
    setDetectedFormat(check.detectedFormat);
    if (!packageName.trim()) {
      setPackageName(file.name.replace(/\.(geojson|json|csv)$/i, ''));
    }

    if (check.detectedFormat === 'CSV') {
      try {
        const text = await file.slice(0, 65536).text();
        setRawCsvPreviewText(text);
        setCsvHeaders(extractCsvHeaderLine(text, delimiter));
      } catch {
        setCsvHeaders([]);
      }
    } else {
      setRawCsvPreviewText('');
      setCsvHeaders([]);
    }
  };

  const handleDelimiterChange = (next: ',' | ';' | '\t' | '|') => {
    setDelimiter(next);
    if (rawCsvPreviewText) {
      setCsvHeaders(extractCsvHeaderLine(rawCsvPreviewText, next));
    }
  };

  const buildPayload = () => {
    if (!selectedFile || !detectedFormat) return null;
    return {
      file: selectedFile,
      stadiumCode,
      packageName: packageName.trim() || undefined,
      packageVersion: '1.0.0',
      format: detectedFormat,
      sourceCrs,
      targetEntityType: detectedFormat === 'CSV' ? csvTarget : ('MIXED' as const),
      delimiter: detectedFormat === 'CSV' ? delimiter : undefined,
      columnMappings: detectedFormat === 'CSV' ? columnMappings : undefined,
      sourceAttribution: sourceAttribution.trim() || undefined,
    };
  };

  const handlePreview = async () => {
    setApiError(null);
    setStagedSuccess(null);
    setStagingConfirmed(false);
    const input = buildPayload();
    if (!input) return;
    try {
      const result = await previewMutation.mutateAsync(input);
      setPreviewData(result);
    } catch (err) {
      setApiError(err);
    }
  };

  const handleSubmit = async () => {
    setApiError(null);
    const input = buildPayload();
    if (!input) return;
    try {
      const created = await submitMutation.mutateAsync(input);
      setStagedSuccess(created);
      setStagingConfirmed(false);
      onImportStaged?.(created);
    } catch (err) {
      setApiError(err);
    }
  };

  const crsMeta = SUPPORTED_IMPORT_CRS_OPTIONS.find((o) => o.value === sourceCrs);
  const canonicalFields = CSV_CANONICAL_FIELDS[csvTarget];

  return (
    <section
      aria-label="External spatial data import interoperability"
      data-testid="external-spatial-import-panel"
      className="sx-surface rounded-3xl border border-[#10B981]/25 p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <FileUp className="w-4 h-4 text-[#34D399]" />
            <h2 className="font-headline text-base font-bold text-white">
              Import External GeoJSON / CSV Spatial Dataset
            </h2>
          </div>
          <p className="text-xs text-zinc-400 max-w-3xl">
            Upload external GeoJSON (Point, LineString, Polygon, MultiPoint, MultiLineString,
            MultiPolygon) or UTF-8 CSV tables with explicit coordinate system declaration. All
            imported records remain in{' '}
            <span className="font-mono text-amber-300">PENDING_VERIFICATION</span>.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
          <span className="rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[#A7F3D0]">
            .geojson / .json (RFC 7946)
          </span>
          <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-200">
            .csv (UTF-8, max 5 MB)
          </span>
        </div>
      </div>

      {/* File Upload + Metadata Inputs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="space-y-2">
          <label
            htmlFor="external-import-file-input"
            className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400"
          >
            1. Dataset File (.geojson, .json, .csv)
          </label>
          <input
            id="external-import-file-input"
            type="file"
            accept=".geojson,.json,.csv"
            onChange={(e) => void handleFileChange(e)}
            className="block w-full rounded-xl border border-white/15 bg-black/50 p-2 text-xs text-zinc-200 file:mr-3 file:rounded-full file:border-0 file:bg-[#10B981]/20 file:px-3.5 file:py-1 file:font-mono file:text-[11px] file:font-bold file:text-[#A7F3D0]"
          />
          {selectedFile && detectedFormat && (
            <div className="font-mono text-[11px] text-emerald-300">
              Ready: {selectedFile.name} ({detectedFormat},{' '}
              {(selectedFile.size / 1024).toFixed(1)} KB)
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="external-import-crs-select"
            className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400"
          >
            2. Explicit Source Coordinate System
          </label>
          <select
            id="external-import-crs-select"
            value={sourceCrs}
            onChange={(e) => {
              setSourceCrs(e.target.value as ExternalImportCrs);
              setPreviewData(null);
            }}
            className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 font-mono text-xs text-white"
          >
            {SUPPORTED_IMPORT_CRS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {crsMeta && <p className="text-[11px] text-zinc-400">{crsMeta.description}</p>}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="external-import-attribution"
            className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400"
          >
            3. Source Attribution &amp; Package Label
          </label>
          <input
            id="external-import-attribution"
            type="text"
            value={sourceAttribution}
            onChange={(e) => setSourceAttribution(e.target.value)}
            placeholder="Survey / CAD / Official export reference..."
            className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs text-white placeholder:text-zinc-500"
          />
          <input
            type="text"
            aria-label="Import package name"
            value={packageName}
            onChange={(e) => setPackageName(e.target.value)}
            placeholder="Optional package label..."
            className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500"
          />
        </div>
      </div>

      {/* CSV Configuration & Explicit Column Mapping */}
      {detectedFormat === 'CSV' && (
        <div
          data-testid="csv-import-mapping-section"
          className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-white">
              <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
              <span>CSV Entity Target &amp; Column Mapping</span>
            </div>
            <div className="flex flex-wrap gap-3">
              <div>
                <label
                  htmlFor="csv-target-entity"
                  className="mr-2 font-mono text-[10px] uppercase text-zinc-400"
                >
                  Target Entity:
                </label>
                <select
                  id="csv-target-entity"
                  value={csvTarget}
                  onChange={(e) => {
                    setCsvTarget(e.target.value as CsvTargetEntityType);
                    setColumnMappings({});
                    setPreviewData(null);
                  }}
                  className="rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 font-mono text-xs text-white"
                >
                  <option value="LEVELS">Levels</option>
                  <option value="GATES">Gates</option>
                  <option value="FACILITIES">Facilities</option>
                  <option value="SECTIONS">Sections</option>
                  <option value="OFFICIAL_SEATS">Official Seat Inventory</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="csv-delimiter-select"
                  className="mr-2 font-mono text-[10px] uppercase text-zinc-400"
                >
                  Delimiter:
                </label>
                <select
                  id="csv-delimiter-select"
                  value={delimiter}
                  onChange={(e) =>
                    handleDelimiterChange(e.target.value as ',' | ';' | '\t' | '|')
                  }
                  className="rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 font-mono text-xs text-white"
                >
                  <option value=",">Comma (,)</option>
                  <option value=";">Semicolon (;)</option>
                  <option value={'\t'}>Tab (\t)</option>
                  <option value="|">Pipe (|)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {canonicalFields.map((field) => (
              <div key={field.key} className="space-y-1">
                <label
                  htmlFor={`csv-map-${field.key}`}
                  className="block font-mono text-[10px] text-zinc-400"
                >
                  {field.label} {field.required ? '*' : ''}
                </label>
                {csvHeaders.length > 0 ? (
                  <select
                    id={`csv-map-${field.key}`}
                    value={columnMappings[field.key] ?? ''}
                    onChange={(e) =>
                      setColumnMappings((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 font-mono text-[11px] text-white"
                  >
                    <option value="">Auto ({field.key})</option>
                    {csvHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`csv-map-${field.key}`}
                    type="text"
                    value={columnMappings[field.key] ?? ''}
                    onChange={(e) =>
                      setColumnMappings((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={`Column for ${field.key}`}
                    className="w-full rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 font-mono text-[11px] text-white"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CRS Confirmation & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/35 p-3">
        <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            checked={crsConfirmed}
            onChange={(e) => setCrsConfirmed(e.target.checked)}
            className="rounded border-white/30 bg-black"
          />
          <span>
            I confirm source CRS is <strong className="font-mono text-[#6EE7B7]">{sourceCrs}</strong>{' '}
            (never guessed automatically).
          </span>
        </label>

        <button
          type="button"
          disabled={!selectedFile || !crsConfirmed || previewMutation.isPending}
          onClick={() => void handlePreview()}
          className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/40 bg-[#10B981]/15 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#A7F3D0] hover:bg-[#10B981]/25 disabled:opacity-50"
        >
          Preview &amp; Validate Import
        </button>
      </div>

      {fileError && (
        <NavigationStatusBanner title="Invalid Import File" message={fileError} tone="error" />
      )}
      {Boolean(apiError) && (
        <NavigationStatusBanner
          title="Import Processing Failed"
          message={formatNavigationError(apiError).message}
          tone="error"
        />
      )}
      {stagedSuccess && (
        <NavigationStatusBanner
          title="External Dataset Staged as PENDING_VERIFICATION"
          message={`Package ${stagedSuccess.packageName} (${stagedSuccess.totalRecords} records) staged cleanly. Proceed to Spatial Review & COMMAND_ADMIN verification before publication.`}
          tone="success"
        />
      )}

      {/* Import Preview Summary */}
      {previewData && (
        <div
          data-testid="external-import-preview-card"
          className={`rounded-2xl border p-4 space-y-3 ${
            previewData.valid
              ? 'border-emerald-400/35 bg-emerald-950/15'
              : 'border-red-400/35 bg-red-950/15'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-white">
              {previewData.valid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              ) : (
                <XCircle className="w-4 h-4 text-red-300" />
              )}
              <span>
                {previewData.filename} ({previewData.format}) • CRS {previewData.sourceCrs}
                {previewData.declaredGeoJsonCrs
                  ? ` (GeoJSON declared: ${previewData.declaredGeoJsonCrs})`
                  : ''}
              </span>
            </div>
            <VenueProvenanceBadge status="PENDING_VERIFICATION" compact />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-[11px]">
            <div className="rounded-lg border border-white/10 bg-black/40 p-2">
              <div className="text-[10px] text-zinc-500 uppercase">Total Features</div>
              <div className="font-bold text-white">{previewData.totalFeaturesOrRows}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 p-2">
              <div className="text-[10px] text-zinc-500 uppercase">Parsed Valid</div>
              <div className="font-bold text-emerald-300">{previewData.parsedValidRecords}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 p-2">
              <div className="text-[10px] text-zinc-500 uppercase">Invalid</div>
              <div className="font-bold text-red-300">{previewData.invalidRecords}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 p-2">
              <div className="text-[10px] text-zinc-500 uppercase">Duplicates</div>
              <div className="font-bold text-amber-300">{previewData.duplicateIdentifiers}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 p-2">
              <div className="text-[10px] text-zinc-500 uppercase">Warnings</div>
              <div className="font-bold text-amber-200">{previewData.geometryWarningCount}</div>
            </div>
          </div>

          {/* Entity & Geometry Type Distributions */}
          <div className="flex flex-wrap gap-2 font-mono text-[10px]">
            {Object.entries(previewData.entityTypeDistribution)
              .filter(([, cnt]) => cnt > 0)
              .map(([k, cnt]) => (
                <span
                  key={k}
                  className="rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[#A7F3D0]"
                >
                  {k}: {cnt}
                </span>
              ))}
            {Object.entries(previewData.geometryTypeDistribution).map(([k, cnt]) => (
              <span
                key={k}
                className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-zinc-300"
              >
                {k}: {cnt}
              </span>
            ))}
          </div>

          {/* Coordinate Preservation Samples */}
          {previewData.coordinateSamples.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-1.5">
              <div className="font-mono text-[10px] font-bold uppercase text-zinc-400">
                Sample Original → Normalized Coordinates
              </div>
              <div className="space-y-1 max-h-32 overflow-y-auto font-mono text-[11px]">
                {previewData.coordinateSamples.slice(0, 5).map((s, idx) => (
                  <div key={`${s.identifier}-${idx}`} className="text-zinc-300">
                    <span className="text-[#6EE7B7]">{s.identifier}</span> [{s.sourceCrs}]{' '}
                    {s.originalCoordinates} →{' '}
                    <span className="text-emerald-300">
                      [{s.normalizedFrame}] {s.normalizedCoordinates}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Row/Geometry Issues */}
          {previewData.issues.length > 0 && (
            <ul className="space-y-1 max-h-44 overflow-y-auto pr-1 font-mono text-[11px]">
              {previewData.issues.map((iss) => (
                <li
                  key={`${iss.issueIndex}-${iss.errorCode}`}
                  className="rounded-lg border border-white/10 bg-black/45 px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        iss.severity === 'ERROR'
                          ? 'text-red-300 font-bold'
                          : 'text-amber-300 font-bold'
                      }
                    >
                      [{iss.severity}]
                    </span>
                    <span className="text-zinc-200">{iss.message}</span>
                  </div>
                  <span className="text-[10px] text-zinc-500">{iss.errorCode}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Explicit Staging Confirmation */}
          {previewData.valid ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stagingConfirmed}
                  onChange={(e) => setStagingConfirmed(e.target.checked)}
                  className="rounded border-white/30 bg-black"
                />
                <span>
                  I confirm staging {previewData.parsedValidRecords} records into{' '}
                  <strong className="font-mono text-amber-300">PENDING_VERIFICATION</strong>.
                </span>
              </label>
              <button
                type="button"
                disabled={!stagingConfirmed || submitMutation.isPending}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#03140D] hover:bg-[#34D399] disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                Stage Dataset (Pending Verification)
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-red-200 font-mono">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Staging disabled until all import and geometry errors are resolved.</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
