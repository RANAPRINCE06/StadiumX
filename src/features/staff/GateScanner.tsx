import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Compass,
  Info,
  Lock,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  VideoOff,
} from 'lucide-react';
import { NavigationSkeletonBlock, NavigationStatusBanner } from '@/features/navigation/components/NavigationStatus';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { useStadiumStructure } from '@/features/navigation/hooks/useNavigationData';
import { OperationsSubNav } from '@/features/staff/OperationsSubNav';
import {
  appendValidationHistoryEntry,
  classifyGateValidationOutcome,
  isStaffOrAdminAuthorized,
  parseTicketQrInput,
  resolveOperationalStadium,
  type GateValidationLogEntry,
  type GateValidationOutcomeKind,
  type StaffAuthSnapshot,
} from '@/features/staff/operationsUtils';
import { VenueStadiumSelector } from '@/features/venues/components/VenueStadiumSelector';
import { useVenueStadiums } from '@/features/venues/hooks/useVenueExplorer';
import { validateGateTicket } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';

type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

interface GateScannerProps {
  authOverride?: StaffAuthSnapshot;
  initialCameraStatus?: CameraStatus;
}

const DEMO_SAMPLE_QR_PAYLOADS = [
  {
    label: 'Sample Valid Payload',
    payload: JSON.stringify({
      tId: 'TKT_VIP_89021',
      gate: 'GATE-A14',
      sig: 'demo_hmac_preview_01',
    }),
  },
  {
    label: 'Sample Unsigned ID',
    payload: 'TKT_UNSIGNED_001',
  },
] as const;

export default function GateScanner({
  authOverride,
  initialCameraStatus = 'idle',
}: GateScannerProps) {
  const storeBackendRole = useAppStore((state) => state.backendRole);
  const storeBackendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const backendSyncError = useAppStore((state) => state.backendSyncError);
  const venueExplorerContext = useAppStore((state) => state.venueExplorerContext);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const addToast = useAppStore((state) => state.addToast);

  const backendRole = authOverride ? authOverride.backendRole : storeBackendRole;
  const backendSyncStatus = authOverride
    ? authOverride.backendSyncStatus
    : storeBackendSyncStatus;

  const isAuthorized = isStaffOrAdminAuthorized({ backendRole, backendSyncStatus });

  const [selectedStadiumId, setSelectedStadiumId] = useState<string | null>(
    venueExplorerContext?.stadiumId ?? null,
  );
  const [selectedGateCode, setSelectedGateCode] = useState<string>('');
  const [ticketInput, setTicketInput] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<{
    outcome: GateValidationOutcomeKind;
    headline: string;
    detail: string;
    ticketId: string;
    gate: string;
    validatedAt: string;
  } | null>(null);
  const [sessionHistory, setSessionHistory] = useState<GateValidationLogEntry[]>([]);

  // Camera state
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>(initialCameraStatus);
  const [cameraNote, setCameraNote] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const stadiumsQuery = useVenueStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const effectiveStadium = useMemo(
    () => resolveOperationalStadium(stadiums, selectedStadiumId),
    [stadiums, selectedStadiumId],
  );
  const structureQuery = useStadiumStructure(isAuthorized ? effectiveStadium?.id ?? null : null);
  const verifiedGates = structureQuery.gates;

  const parsedInput = useMemo(() => parseTicketQrInput(ticketInput), [ticketInput]);

  useEffect(() => {
    setSelectedGateCode(verifiedGates[0]?.gateCode ?? '');
  }, [effectiveStadium?.id, verifiedGates]);

  const stopCameraStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStatus('idle');
    setCameraNote(null);
  };

  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleStartCamera = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unavailable');
      setCameraNote(
        'Camera mediaDevices API is unavailable in this browser or context. Use manual QR/JSON entry below.',
      );
      return;
    }

    setCameraStatus('requesting');
    setCameraNote(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraStatus('active');
      const hasBarcodeDetector =
        typeof window !== 'undefined' && 'BarcodeDetector' in window;
      setCameraNote(
        hasBarcodeDetector
          ? 'Camera stream active. Frame a ticket QR code or paste payload directly below.'
          : 'Camera preview active; browser BarcodeDetector API unavailable here, so paste scanned QR payload below for server check.',
      );
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraStatus('denied');
        setCameraNote(
          'Camera permission was denied. Enable camera access in browser site settings or paste QR payload manually.',
        );
      } else {
        setCameraStatus('unavailable');
        setCameraNote(
          'No accessible camera device detected. Continue with manual QR JSON or Ticket ID:Signature entry.',
        );
      }
    }
  };

  const handleSelectStadium = (stadiumId: string) => {
    setSelectedStadiumId(stadiumId);
    const match = stadiums.find((s) => s.id === stadiumId);
    if (match) {
      setVenueExplorerContext({
        stadiumId: match.id,
        stadiumCode: match.code,
        sourceScreen: 'direct',
      });
      setNavigationContext({
        stadiumId: match.id,
        stadiumCode: match.code,
        sourceScreen: 'venues',
      });
    }
  };

  const handleValidateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorized) return;
    setValidationError(null);

    if (!parsedInput.ticketId || !parsedInput.signature || parsedInput.parseError) {
      setValidationError(
        parsedInput.parseError ||
          'Provide both a valid ticket ID and explicit HMAC signature before server validation.',
      );
      return;
    }

    setIsValidating(true);
    setScanResult(null);

    try {
      const res = await validateGateTicket({
        ticketId: parsedInput.ticketId,
        signature: parsedInput.signature,
      });

      const classification = classifyGateValidationOutcome(res);
      const gateLabel =
        res.gate ||
        selectedGateCode ||
        parsedInput.gateHint ||
        'Express Endpoint Default';
      const validatedAt = res.validatedAt || new Date().toISOString();
      const ticketId = res.ticketId || parsedInput.ticketId;

      setScanResult({
        outcome: classification.kind,
        headline: classification.headline,
        detail: classification.detail,
        ticketId,
        gate: gateLabel,
        validatedAt,
      });

      setSessionHistory((prev) =>
        appendValidationHistoryEntry(prev, {
          id: `${ticketId}-${Date.now()}`,
          ticketId,
          stadiumLabel: effectiveStadium?.code ?? 'UNSPECIFIED',
          gateLabel,
          outcome: classification.kind,
          gateStatus: classification.headline,
          validatedAt,
        }),
      );

      addToast({
        title:
          classification.kind === 'valid'
            ? 'GATE CHECK PASSED'
            : `GATE CHECK: ${classification.headline}`,
        message: `${ticketId} (${gateLabel})`,
        type: classification.kind === 'valid' ? 'success' : 'error',
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Express gate-validation endpoint unreachable or returned an error.';
      setValidationError(message);
      addToast({
        title: 'Server Validation Unavailable',
        message,
        type: 'error',
      });
    } finally {
      setIsValidating(false);
    }
  };

  if (backendSyncStatus === 'loading') {
    return (
      <div className="max-w-5xl mx-auto px-4 md:px-8 pt-6 pb-14 space-y-4">
        <NavigationSkeletonBlock rows={4} />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-4xl mx-auto px-4 md:px-8 pt-8 pb-16 space-y-6">
        <section className="sx-surface rounded-3xl p-6 md:p-8 border border-rose-500/35 space-y-5">
          <div className="flex items-start gap-3 text-rose-200">
            <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h1 className="font-headline font-black text-2xl uppercase tracking-tight">
                Gate Scanner — Access Restricted
              </h1>
              <p className="font-mono text-xs text-zinc-400 mt-1">
                Backend Role: {backendRole ?? 'UNAUTHENTICATED'} • Sync: {backendSyncStatus}
              </p>
            </div>
          </div>

          <NavigationStatusBanner
            tone="error"
            code={backendSyncStatus === 'authenticated' ? 'FORBIDDEN' : 'UNAUTHORIZED'}
            title="Authenticated STAFF or COMMAND_ADMIN Role Required"
            message={
              backendSyncError ||
              'Turnstile ticket validation is restricted to authenticated STAFF or COMMAND_ADMIN operators verified by Spring Boot.'
            }
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setCurrentScreen('profile')}
              className="px-4 py-2.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-xs font-mono font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/20"
            >
              Inspect Session Diagnostics
            </button>
            <button
              type="button"
              onClick={() => setCurrentScreen('venues')}
              className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 hover:bg-white/10 inline-flex items-center gap-2"
            >
              <Compass className="w-4 h-4 text-cyan-300" aria-hidden="true" />
              Return to Venue Explorer
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Contextual Suite Navigation */}
      <OperationsSubNav activeScreen="scan" selectedStadium={effectiveStadium} />

      {/* Header */}
      <section className="sx-surface rounded-3xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <StadiumXLogo variant="icon" size="sm" decorative />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Staff Operations • Gate Scanner
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
              <Info className="w-3 h-3" aria-hidden="true" />
              Server Endpoint: /api/tickets/validate-gate (Stateless Prototype)
            </span>
          </div>
          <h1 className="font-headline font-black text-3xl md:text-4xl uppercase tracking-tight text-white">
            Staff Gate Validation Terminal
          </h1>
          <p className="text-xs md:text-sm text-zinc-400 leading-relaxed">
            Inspect decoded QR payloads and submit them explicitly to the backend validation endpoint. Locally decoded QR text is never treated as valid turnstile authorization.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/45 px-4 py-3 text-right shrink-0">
          <span className="text-[10px] font-mono text-zinc-400 block uppercase">
            Selected Gate Context
          </span>
          <span className="text-cyan-300 font-mono font-bold text-sm">
            {effectiveStadium?.code ?? 'NO VENUE'} //{' '}
            {selectedGateCode || 'NO VERIFIED GATE ASSIGNED'}
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Stadium/Gate Selector + Camera Status + Manual QR Input */}
        <div className="lg:col-span-6 space-y-6">
          {/* Stadium & Gate Context */}
          <section className="sx-surface rounded-3xl p-5 space-y-4">
            <VenueStadiumSelector
              stadiums={stadiums}
              selectedStadiumId={effectiveStadium?.id ?? null}
              onSelectStadium={handleSelectStadium}
              isLoading={stadiumsQuery.isLoading}
              error={stadiumsQuery.error}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="scanner-gate-select"
                className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400"
              >
                Assigned Verified Gate ({effectiveStadium?.code ?? 'N/A'})
              </label>
              {verifiedGates.length > 0 ? (
                <select
                  id="scanner-gate-select"
                  value={selectedGateCode}
                  onChange={(e) => setSelectedGateCode(e.target.value)}
                  className="w-full rounded-xl bg-black/55 border border-white/15 px-3 py-2.5 text-xs font-mono text-white focus:border-cyan-400 outline-none"
                >
                  {verifiedGates.map((g) => (
                    <option key={g.id} value={g.gateCode}>
                      {g.gateCode} — {g.name} ({g.provenanceStatus})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100">
                  No verified public gates returned for{' '}
                  <strong>{effectiveStadium?.name ?? 'this stadium'}</strong>. Gate context remains unassigned rather than fabricated.
                </div>
              )}
            </div>
          </section>

          {/* Optical Camera Controls */}
          <section className="sx-surface rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline font-bold text-base uppercase tracking-wide text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-cyan-300" aria-hidden="true" />
                Optical Camera Reader
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-white/15 bg-black/45 text-zinc-300">
                Status: {cameraStatus}
              </span>
            </div>

            {cameraStatus === 'active' ? (
              <div className="space-y-3">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Live QR camera feed"
                  className="w-full h-48 rounded-2xl bg-black border border-cyan-400/35 object-cover"
                />
                <button
                  type="button"
                  onClick={stopCameraStream}
                  className="px-4 py-2 rounded-xl border border-rose-400/40 bg-rose-500/15 text-xs font-mono font-bold uppercase text-rose-100 inline-flex items-center gap-2"
                >
                  <VideoOff className="w-4 h-4" aria-hidden="true" />
                  Stop Camera
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/15 bg-black/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  {cameraStatus === 'denied' || cameraStatus === 'unavailable' ? (
                    <CameraOff className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <Camera className="w-5 h-5 text-zinc-400 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {cameraNote ||
                      'Camera preview is on standby. Activate optical reader or paste scanned QR JSON below.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={cameraStatus === 'requesting'}
                  onClick={() => {
                    void handleStartCamera();
                  }}
                  className="px-4 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/25 text-xs font-mono font-bold uppercase text-cyan-200 shrink-0"
                >
                  {cameraStatus === 'requesting' ? 'Requesting...' : 'Enable Camera'}
                </button>
              </div>
            )}

            {cameraStatus === 'active' && cameraNote && (
              <p className="text-xs text-zinc-400">{cameraNote}</p>
            )}
          </section>

          {/* QR Payload Input Form */}
          <section className="sx-surface rounded-3xl p-6 space-y-5">
            <h2 className="font-headline font-bold text-base uppercase tracking-wide text-white flex items-center gap-2">
              <QrCode className="w-4 h-4 text-cyan-300" aria-hidden="true" />
              Ticket QR / Signature Input
            </h2>

            <form onSubmit={handleValidateTicket} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="scanner-qr-input"
                  className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400"
                >
                  QR JSON Payload or TICKET_ID:SIGNATURE
                </label>
                <textarea
                  id="scanner-qr-input"
                  rows={4}
                  value={ticketInput}
                  onChange={(e) => {
                    setTicketInput(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder='{"tId":"TKT_VIP_89021","sig":"<hmac_sha256>"}'
                  className="w-full rounded-xl bg-black/55 border border-white/15 p-3.5 text-cyan-300 font-mono text-xs focus:border-cyan-400 outline-none resize-none"
                />
              </div>

              {ticketInput.trim().length > 0 && (
                <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-[11px] font-mono space-y-1">
                  <div className="text-zinc-400">
                    Local Parse Preview (Not Validated):{' '}
                    <span className="text-white">
                      Ticket = {parsedInput.ticketId || 'None'}
                    </span>{' '}
                    •{' '}
                    <span
                      className={
                        parsedInput.hasExplicitSignature ? 'text-cyan-300' : 'text-amber-300'
                      }
                    >
                      {parsedInput.hasExplicitSignature ? 'Signature Present' : 'No Signature'}
                    </span>
                  </div>
                  {parsedInput.parseError && (
                    <p className="text-amber-200">{parsedInput.parseError}</p>
                  )}
                </div>
              )}

              {validationError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/40 bg-rose-950/30 p-3 flex items-start gap-2.5 text-xs text-rose-100"
                >
                  <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{validationError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isValidating || !ticketInput.trim()}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-black font-headline font-bold uppercase tracking-wider text-xs hover:brightness-110 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isValidating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Validating with Backend...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    Verify Ticket with Server
                  </>
                )}
              </button>
            </form>

            <div className="border-t border-white/10 pt-4 space-y-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 block">
                Load Demo Input String (Does Not Auto-Approve)
              </span>
              <div className="flex flex-wrap gap-2">
                {DEMO_SAMPLE_QR_PAYLOADS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setTicketInput(sample.payload);
                      setValidationError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:border-cyan-400/35 text-xs font-mono text-zinc-200"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Server Outcome Display + Session-Only Scan Log */}
        <div className="lg:col-span-6 space-y-6">
          <section className="sx-surface rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <h2 className="font-headline font-black text-xl text-white uppercase tracking-tight">
                Gate Clearance Result
              </h2>
              <span className="font-mono text-[10px] uppercase text-zinc-400">
                Server Response Required
              </span>
            </div>

            {scanResult ? (
              <div className="space-y-4">
                <div
                  role="status"
                  className={cn(
                    'p-5 rounded-2xl border flex items-start gap-4',
                    scanResult.outcome === 'valid'
                      ? 'border-emerald-400/45 bg-emerald-950/25 text-emerald-100'
                      : scanResult.outcome === 'used' || scanResult.outcome === 'expired'
                        ? 'border-amber-400/45 bg-amber-950/25 text-amber-100'
                        : 'border-rose-400/45 bg-rose-950/25 text-rose-100',
                  )}
                >
                  {scanResult.outcome === 'valid' ? (
                    <CheckCircle2 className="w-8 h-8 text-emerald-300 shrink-0" aria-hidden="true" />
                  ) : scanResult.outcome === 'used' || scanResult.outcome === 'expired' ? (
                    <Clock className="w-8 h-8 text-amber-300 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertOctagon className="w-8 h-8 text-rose-300 shrink-0" aria-hidden="true" />
                  )}
                  <div className="space-y-1">
                    <h3 className="font-headline font-black text-2xl uppercase tracking-tight">
                      {scanResult.headline}
                    </h3>
                    <p className="font-mono text-xs">Ticket ID: {scanResult.ticketId}</p>
                    <p className="text-xs opacity-90 leading-relaxed">{scanResult.detail}</p>
                  </div>
                </div>

                <dl className="rounded-2xl border border-white/10 bg-black/45 p-4 space-y-2.5 text-xs font-mono">
                  <div className="flex justify-between gap-2">
                    <dt className="text-zinc-400">Gate Context</dt>
                    <dd className="text-white font-bold">{scanResult.gate}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-zinc-400">Validated Timestamp</dt>
                    <dd className="text-cyan-300">{scanResult.validatedAt}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-zinc-400">Backend Persistence Note</dt>
                    <dd className="text-zinc-300 text-right">
                      Stateless Express prototype endpoint (no DB ticket-use mutation)
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-white/15 bg-black/25 space-y-1.5">
                <QrCode className="w-8 h-8 text-zinc-500 mx-auto" aria-hidden="true" />
                <p className="font-mono text-xs uppercase tracking-widest text-zinc-300">
                  Awaiting Explicit Server Validation
                </p>
                <p className="text-xs text-zinc-500">
                  Tickets are never marked valid or consumed locally without an authorized backend response.
                </p>
              </div>
            )}
          </section>

          {/* Session-Only Scan History */}
          <section className="sx-surface rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <h2 className="font-headline font-bold text-base uppercase tracking-wide text-white">
                Session Scan Log (In-Memory Only)
              </h2>
              <span className="font-mono text-[10px] text-zinc-400 uppercase">
                {sessionHistory.length} attempt(s)
              </span>
            </div>

            {sessionHistory.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No server ticket checks executed in this browser session yet. Persistent scan audit history requires backend storage support.
              </p>
            ) : (
              <div className="space-y-2.5">
                {sessionHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-white/10 bg-black/35 px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-white block truncate">{entry.ticketId}</span>
                      <span className="text-[10px] text-zinc-400">
                        {entry.stadiumLabel} • {entry.gateLabel}
                      </span>
                    </div>
                    <span
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase shrink-0',
                        entry.outcome === 'valid'
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                          : entry.outcome === 'used' || entry.outcome === 'expired'
                            ? 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                            : 'border-rose-400/35 bg-rose-500/15 text-rose-200',
                      )}
                    >
                      {entry.gateStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
