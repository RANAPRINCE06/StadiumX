import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Link2,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import { useMatches } from '@/features/matches/hooks/useMatches';
import { formatNavigationError } from '@/features/navigation/navigationUtils';
import { useLinkMatchTicketMutation } from '@/features/tickets/hooks/useTicketWallet';
import type { CustomerTicketDto } from '@/features/tickets/ticketWalletApi';
import {
  Button,
  FormField,
  SectionHeader,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';

export interface LinkTicketPanelProps {
  initialMatchId?: string | null;
  onTicketLinked?: (ticket: CustomerTicketDto) => void;
}

export function LinkTicketPanel({
  initialMatchId,
  onTicketLinked,
}: LinkTicketPanelProps) {
  const backendSyncStatus = useAppStore((s) => s.backendSyncStatus);
  const selectedMatchIdStore = useAppStore((s) => s.selectedMatchId);
  const addToast = useAppStore((s) => s.addToast);

  const matchesQuery = useMatches();
  const matches = matchesQuery.data ?? [];

  const [matchId, setMatchId] = useState<string>(
    () => initialMatchId || selectedMatchIdStore || '',
  );
  const [ticketCredential, setTicketCredential] = useState('');
  const [bookingReference, setBookingReference] = useState('');
  const [providerCode, setProviderCode] = useState('');
  const [officialSeatCode, setOfficialSeatCode] = useState('');
  const [sectionCode, setSectionCode] = useState('');
  const [rowCode, setRowCode] = useState('');
  const [seatNumber, setSeatNumber] = useState('');
  const [lastLinked, setLastLinked] = useState<CustomerTicketDto | null>(null);
  const [linkError, setLinkError] = useState<unknown>(null);

  const effectiveMatchId = useMemo(() => {
    if (matchId && matches.some((m) => m.id === matchId)) {
      return matchId;
    }
    return matches[0]?.id ?? matchId;
  }, [matchId, matches]);

  const linkMutation = useLinkMatchTicketMutation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    if (!effectiveMatchId || !ticketCredential.trim()) {
      return;
    }

    try {
      const created = await linkMutation.mutateAsync({
        matchId: effectiveMatchId,
        ticketCredential: ticketCredential.trim(),
        bookingReference: bookingReference.trim() || null,
        providerCode: providerCode.trim() || null,
        officialSeatCode: officialSeatCode.trim() || null,
        sectionCode: sectionCode.trim() || null,
        rowCode: rowCode.trim() || null,
        seatNumber: seatNumber.trim() || null,
      });
      // Never retain raw ticket credential in client component state after submission
      setTicketCredential('');
      setLastLinked(created);
      addToast({
        title:
          created.validationStatus === 'VERIFIED'
            ? 'Verified Ticket Linked'
            : 'Ticket Linked (Pending Verification)',
        message: `${created.ticketCode} linked (${created.maskedCredential ?? 'protected'}).`,
        type: created.validationStatus === 'VERIFIED' ? 'success' : 'info',
      });
      onTicketLinked?.(created);
    } catch (err) {
      setLinkError(err);
    }
  };

  if (backendSyncStatus !== 'authenticated') {
    return (
      <SurfaceCard tone="default" padding="md" data-testid="link-ticket-auth-required">
        <StatusBanner
          tone="info"
          title="Sign In to Link Match Tickets"
          message="Ticket credential verification and seat-to-gate resolution require an authenticated StadiumX backend session."
        />
      </SurfaceCard>
    );
  }

  return (
    <SurfaceCard
      tone="elevated"
      padding="md"
      data-testid="link-ticket-panel"
      className="space-y-4 border-white/[0.12]"
    >
      <SectionHeader
        eyebrow="Ticket-to-Seat Verification"
        title="Link Match Ticket & Resolve Spatial Gate"
        subtitle="Credentials are fingerprinted server-side to block duplicates and never stored in plaintext. Seat & gate authority strictly respects VERIFIED / PUBLISHED registries."
        actions={
          <StatusBadge tone="info" icon={<KeyRound className="w-3 h-3" aria-hidden="true" />}>
            Backend Validated
          </StatusBadge>
        }
      />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <FormField id="link-ticket-match" label="Match Fixture">
            <select
              id="link-ticket-match"
              value={effectiveMatchId}
              onChange={(e) => setMatchId(e.target.value)}
              disabled={matches.length === 0}
              className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              {matches.length === 0 ? (
                <option value="">No registered backend matches found</option>
              ) : (
                matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.matchCode} — {m.homeTeam} vs {m.awayTeam} ({m.stadiumCode})
                  </option>
                ))
              )}
            </select>
          </FormField>

          <FormField
            id="link-ticket-credential"
            label="Ticket Credential / Barcode Passcode"
            hint="Alphanumeric / '-' / '_' (6-128 chars; preview codes rejected)"
          >
            <input
              id="link-ticket-credential"
              type="password"
              autoComplete="off"
              value={ticketCredential}
              onChange={(e) => setTicketCredential(e.target.value)}
              placeholder="Enter ticket pass credential"
              required
              minLength={6}
              maxLength={128}
              className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            />
          </FormField>

          <FormField id="link-ticket-official-seat" label="Official Seat Code (Optional)">
            <input
              id="link-ticket-official-seat"
              type="text"
              value={officialSeatCode}
              onChange={(e) => setOfficialSeatCode(e.target.value)}
              placeholder="e.g. NMS-EL1-A-1"
              className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            />
          </FormField>

          <FormField id="link-ticket-section" label="Section Code (Optional)">
            <input
              id="link-ticket-section"
              type="text"
              value={sectionCode}
              onChange={(e) => setSectionCode(e.target.value)}
              placeholder="e.g. SEC-EAST-L1"
              className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            />
          </FormField>

          <FormField id="link-ticket-row" label="Row / Seat (Optional)">
            <div className="grid grid-cols-2 gap-2">
              <input
                id="link-ticket-row"
                aria-label="Row Code"
                type="text"
                value={rowCode}
                onChange={(e) => setRowCode(e.target.value)}
                placeholder="Row (e.g. R1)"
                className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              />
              <input
                aria-label="Seat Number"
                type="text"
                value={seatNumber}
                onChange={(e) => setSeatNumber(e.target.value)}
                placeholder="Seat #"
                className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              />
            </div>
          </FormField>

          <FormField id="link-ticket-provider" label="Provider & Booking Ref (Optional)">
            <div className="grid grid-cols-2 gap-2">
              <input
                id="link-ticket-provider"
                aria-label="Provider Code"
                type="text"
                value={providerCode}
                onChange={(e) => setProviderCode(e.target.value)}
                placeholder="Provider"
                className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              />
              <input
                aria-label="Booking Reference"
                type="text"
                value={bookingReference}
                onChange={(e) => setBookingReference(e.target.value)}
                placeholder="Booking Ref"
                className="w-full rounded-xl border border-white/[0.12] bg-[#0B0E14] px-3 py-2 text-xs font-mono text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              />
            </div>
          </FormField>
        </div>

        {linkError !== null && (
          <StatusBanner
            tone="error"
            title="Ticket Linking Rejected"
            message={formatNavigationError(linkError).message}
          />
        )}

        {lastLinked && (
          <div
            data-testid="link-ticket-success-banner"
            className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-start gap-2.5">
              {lastLinked.validationStatus === 'VERIFIED' ? (
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="space-y-0.5">
                <div className="font-semibold text-text-primary">
                  Pass {lastLinked.ticketCode} ({lastLinked.maskedCredential ?? 'Protected'}) • Validation:{' '}
                  <span className="font-mono">{lastLinked.validationStatus ?? 'PENDING_VALIDATION'}</span>
                </div>
                <div className="text-text-secondary">
                  {lastLinked.recommendedGateCode
                    ? `Recommended Gate: ${lastLinked.recommendedGateCode}`
                    : 'No verified gate mapped yet; unverified seat details are not marked verified.'}
                </div>
              </div>
            </div>
            <StatusBadge
              tone={lastLinked.validationStatus === 'VERIFIED' ? 'success' : 'warning'}
              icon={<ShieldCheck className="w-3 h-3" aria-hidden="true" />}
            >
              {lastLinked.spatialProvenanceStatus ?? lastLinked.provenanceStatus}
            </StatusBadge>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-text-secondary flex items-center gap-1.5">
            <TicketIcon className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
            Duplicate credentials and preview passcodes (`PREVIEW-*`) are rejected server-side.
          </span>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={linkMutation.isPending || !effectiveMatchId || ticketCredential.trim().length < 6}
            leftIcon={<Link2 className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            {linkMutation.isPending ? 'Validating Pass...' : 'Verify & Link Ticket'}
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}
