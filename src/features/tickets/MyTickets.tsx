import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Box,
  Building2,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Info,
  MapPin,
  QrCode,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import { MatchdayCompanionPanel } from '@/features/matchday/components/MatchdayCompanionPanel';
import { filterTickets } from '@/features/matchday/matchdayUtils';
import { resolveTicketNavigationEligibility } from '@/features/navigation/navigationContext';
import {
  useNavigationGraphNodes,
  useStadiumStructure,
  useStadiums,
} from '@/features/navigation/hooks/useNavigationData';
import {
  useMyTicketWallet,
  useTicketQrCredential,
  useTicketValidationHistory,
} from '@/features/tickets/hooks/useTicketWallet';
import { LinkTicketPanel } from '@/features/tickets/components/LinkTicketPanel';
import { TicketQrMatrix } from '@/features/tickets/components/TicketQrMatrix';
import {
  mapCustomerTicketDtoToTicket,
  toBackendTicketStatusFilter,
} from '@/features/tickets/ticketWalletApi';
import {
  Button,
  DataList,
  EmptyState,
  ErrorState,
  FilterPillGroup,
  PageHeader,
  SearchField,
  SkeletonBlock,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { Ticket, TicketStatus } from '@/shared/types';

export const DEMO_CUSTOMER_TICKETS: Ticket[] = [
  {
    id: 'TKT_BK_DEMO_01',
    bookingId: 'BK_889201',
    userId: 'current_user',
    eventId: 'evt_champions_final',
    eventTitle: 'Champions Final: Zenith Edition',
    seatNumber: 'A-04',
    tier: 'VIP',
    qrCodeSignature: 'a8d93f74b2c1e0981f6e33a4b550892e9f1b4c2d8a',
    qrData: JSON.stringify({
      tId: 'TKT_BK_DEMO_01',
      evt: 'evt_champions_final',
      seat: 'A-04',
      gate: 'GATE-NORTH-A',
      sig: 'a8d93f74',
    }),
    status: 'valid',
    createdAt: new Date(Date.now() - 86400000),
    venueName: 'Wembley Stadium',
    gateCode: 'GATE-NORTH-A',
    source: 'demo_sample',
  },
  {
    id: 'TKT_BK_DEMO_02',
    bookingId: 'BK_889205',
    userId: 'current_user',
    eventId: 'evt_ipl_derby',
    eventTitle: 'Gujarat vs Mumbai: IPL Clash',
    seatNumber: 'C-12',
    tier: 'CAT1',
    qrCodeSignature: '90f12a4b8876d54321c0e7a8f2b1c4d3e5f6a7b8',
    qrData: JSON.stringify({
      tId: 'TKT_BK_DEMO_02',
      evt: 'evt_ipl_derby',
      seat: 'C-12',
      stadiumCode: 'NMS-AHM',
      gate: 'GATE-SOUTH-1',
      sig: '90f12a4b',
    }),
    status: 'valid',
    createdAt: new Date(Date.now() - 43200000),
    stadiumCode: 'NMS-AHM',
    venueName: 'Narendra Modi Stadium',
    gateCode: 'GATE-SOUTH-1',
    source: 'demo_sample',
  },
  {
    id: 'TKT_BK_DEMO_03',
    bookingId: 'BK_774100',
    userId: 'current_user',
    eventId: 'evt_world_athletics',
    eventTitle: 'World Athletics Grand Prix',
    seatNumber: 'E-08',
    tier: 'CAT2',
    qrCodeSignature: '1b2c3d4e5f60718293a4b5c6d7e8f901a2b3c4d5',
    qrData: JSON.stringify({
      tId: 'TKT_BK_DEMO_03',
      evt: 'evt_world_athletics',
      seat: 'E-08',
      sig: '1b2c3d4e',
    }),
    status: 'used',
    createdAt: new Date(Date.now() - 604800000),
    venueName: 'Melbourne Cricket Ground',
    source: 'demo_sample',
  },
];

export default function MyTickets() {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setSelectedTicketIdForMatchday = useAppStore(
    (state) => state.setSelectedTicketIdForMatchday,
  );
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const addToast = useAppStore((state) => state.addToast);

  const [useDemoPreview, setUseDemoPreview] = useState(false);
  const [page, setPage] = useState(0);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [passActionFeedback, setPassActionFeedback] = useState<string | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  const backendStatusFilter = toBackendTicketStatusFilter(statusFilter);
  const walletQuery = useMyTicketWallet(
    {
      status: backendStatusFilter,
      page,
      size: 20,
    },
    { enabled: !useDemoPreview },
  );

  const backendTickets = useMemo(
    () => (walletQuery.data?.items ?? []).map(mapCustomerTicketDtoToTicket),
    [walletQuery.data?.items],
  );

  const activeSourceTickets = useDemoPreview ? DEMO_CUSTOMER_TICKETS : backendTickets;

  const filteredTickets = useMemo(
    () => filterTickets(activeSourceTickets, { searchTerm, status: statusFilter }),
    [activeSourceTickets, searchTerm, statusFilter],
  );

  const selectedTicket =
    filteredTickets.find((t) => t.id === selectedTicketId) ??
    filteredTickets[0] ??
    null;

  const validationHistoryQuery = useTicketValidationHistory(
    selectedTicket?.source === 'backend_wallet' ? selectedTicket.id : null,
  );

  const qrCredentialQuery = useTicketQrCredential(
    selectedTicket?.source === 'backend_wallet' && selectedTicket.status === 'valid'
      ? selectedTicket.id
      : null,
  );

  const stadiumsQuery = useStadiums();
  const stadiums = stadiumsQuery.data ?? [];

  const preliminaryEligibility = resolveTicketNavigationEligibility({
    ticket: selectedTicket,
    backendStadiums: stadiums,
    verifiedGates: [],
    verifiedNodes: [],
    auth: { backendRole, backendSyncStatus },
  });

  const matchedStadiumId = preliminaryEligibility.stadium?.id ?? null;
  const structureQuery = useStadiumStructure(matchedStadiumId);
  const publicNodesQuery = useNavigationGraphNodes(matchedStadiumId, {
    includeUnverified: false,
  });

  const eligibility = resolveTicketNavigationEligibility({
    ticket: selectedTicket,
    backendStadiums: stadiums,
    verifiedGates: structureQuery.gates ?? [],
    verifiedNodes: publicNodesQuery.data ?? [],
    auth: { backendRole, backendSyncStatus },
  });

  const isCheckingNavigation =
    stadiumsQuery.isLoading ||
    (matchedStadiumId !== null &&
      (structureQuery.isLoading || publicNodesQuery.isLoading));

  const navigationLookupError =
    stadiumsQuery.error || structureQuery.error || publicNodesQuery.error;

  const handleOpenNavigation = () => {
    if (!selectedTicket || !eligibility.stadium) return;
    if (eligibility.kind === 'unavailable') return;

    setNavigationContext({
      stadiumId: eligibility.stadium.id,
      stadiumCode: eligibility.stadium.code,
      destinationNodeId:
        eligibility.kind === 'gate' ? eligibility.destinationNode.id : null,
      levelId:
        eligibility.kind === 'gate' ? eligibility.destinationNode.levelId : null,
      includeUnverified: eligibility.kind === 'operator_simulation',
      sourceScreen: 'tickets',
    });
    setCurrentScreen('nav');
  };

  const handleOpenVenueExplorer = (initialViewMode: '2d' | '3d' = '2d') => {
    const stadiumId = eligibility.stadium?.id ?? null;
    const stadiumCode =
      eligibility.stadium?.code ?? selectedTicket?.stadiumCode ?? null;
    if (!stadiumId && stadiumCode !== 'NMS-AHM') return;

    setVenueExplorerContext({
      stadiumId,
      stadiumCode,
      initialViewMode,
      preferArchitectTwin: stadiumCode === 'NMS-AHM' && initialViewMode === '3d',
      highlightGateCode: eligibility.gateCode ?? selectedTicket?.recommendedGateCode ?? null,
      highlightSectionCode: selectedTicket?.sectionCode ?? null,
      highlightSeatCode: selectedTicket?.seatNumber || null,
      companionTicketId: selectedTicket?.id ?? null,
      companionSeatLabel: selectedTicket?.seatNumber
        ? `${selectedTicket.seatNumber} (${selectedTicket.tier})`
        : null,
      sourceScreen: 'tickets',
    });
    setCurrentScreen('venues');
  };

  const handleSavePass = () => {
    if (!selectedTicket) return;
    const msg =
      selectedTicket.source === 'backend_wallet'
        ? `Persisted pass ${selectedTicket.ticketCode ?? selectedTicket.id} details cached locally for offline viewing.`
        : `Sample pass ${selectedTicket.id} prepared for offline wallet inspection (demo showcase).`;
    setPassActionFeedback(msg);
    addToast({
      title: selectedTicket.source === 'backend_wallet' ? 'Pass Summary Saved' : 'Pass Saved (Demo)',
      message: msg,
      type: 'info',
    });
  };

  const canOpen3DTwin = Boolean(
    eligibility.stadium || selectedTicket?.stadiumCode === 'NMS-AHM',
  );

  const isWalletLoading =
    !useDemoPreview && backendSyncStatus === 'authenticated' && walletQuery.isLoading;
  const isWalletError =
    !useDemoPreview && backendSyncStatus === 'authenticated' && walletQuery.isError;
  const totalPages = walletQuery.data?.totalPages ?? 0;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="Matchday Companion • Pass Wallet"
        title="My Digital Tickets"
        description="Inspect persisted wallet passes bound to your authenticated account, review verified gates and seat status, and launch directly into the 3D Digital Twin or indoor wayfinding."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            {useDemoPreview ? (
              <StatusBadge tone="warning" icon={<Info className="w-3 h-3" aria-hidden="true" />}>
                Demo Preview Active (Sample Wallet Passes Only)
              </StatusBadge>
            ) : (
              <StatusBadge tone="success" icon={<ShieldCheck className="w-3 h-3" aria-hidden="true" />}>
                Persisted Spring Ticket Wallet
              </StatusBadge>
            )}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {useDemoPreview && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setUseDemoPreview(false);
                  setSelectedTicketId(null);
                  setPassActionFeedback(null);
                }}
              >
                Return to Persisted Wallet
              </Button>
            )}
            {!useDemoPreview && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void walletQuery.refetch()}
              >
                Refresh Wallet
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (selectedTicket?.id) {
                  setSelectedTicketIdForMatchday?.(selectedTicket.id);
                }
                setCurrentScreen('matchday');
              }}
            >
              Matchday Dashboard
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('events')}
            >
              Browse Events
            </Button>
          </div>
        }
      />

      {useDemoPreview && (
        <StatusBanner
          tone="warning"
          title="Sample Wallet Preview Mode"
          message="Displaying illustrative sample passes only. These demo items are not backed by database inventory and never create live turnstile admission."
        />
      )}

      {/* Link Existing Match Ticket Workflow */}
      {!useDemoPreview && (
        <LinkTicketPanel
          onTicketLinked={(linked) => {
            setSelectedTicketId(linked.id);
          }}
        />
      )}

      {/* Search & Filter Controls */}
      <SurfaceCard
        tone="default"
        padding="sm"
        className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between"
      >
        <SearchField
          id="ticket-wallet-search"
          label="Search tickets by match, seat, gate, or stadium"
          placeholder="Search tickets by match, section, seat, gate, or venue..."
          value={searchTerm}
          onChange={setSearchTerm}
          className="lg:max-w-md"
        />

        <FilterPillGroup
          ariaLabel="Filter ticket status"
          value={statusFilter}
          onChange={(next) => {
            setStatusFilter(next);
            setPage(0);
          }}
          options={[
            { id: 'all', label: 'All Passes' },
            { id: 'valid', label: 'Valid' },
            { id: 'used', label: 'Used' },
            { id: 'expired', label: 'Expired' },
            { id: 'cancelled', label: 'Cancelled' },
          ]}
        />
      </SurfaceCard>

      {!useDemoPreview && backendSyncStatus !== 'authenticated' && (
        <StatusBanner
          tone="warning"
          title="Spring Boot Identity Required"
          message={
            backendSyncStatus === 'loading'
              ? 'Verifying Firebase session with Spring Boot to load your persisted ticket wallet...'
              : 'Persisted ticket wallet requires an authenticated Spring Boot backend session. Offline demo preview remains available strictly as a sample.'
          }
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setUseDemoPreview(true)}
            >
              Preview Sample Passes (Demo)
            </Button>
          }
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ticket List */}
        <section className="lg:col-span-5 space-y-3" aria-label="Ticket pass list">
          {isWalletLoading ? (
            <SkeletonBlock rows={3} />
          ) : isWalletError ? (
            <ErrorState
              title="Persisted Ticket Wallet Unavailable"
              message="Could not retrieve your persisted tickets from Spring Boot. Existing sample passes are kept separate rather than shown as live data."
              onRetry={() => void walletQuery.refetch()}
            />
          ) : filteredTickets.length === 0 ? (
            <EmptyState
              title={
                !useDemoPreview && backendTickets.length === 0 && !searchTerm && statusFilter === 'all'
                  ? 'Your Ticket Wallet Is Empty'
                  : 'No Matching Tickets Found'
              }
              description={
                !useDemoPreview && backendTickets.length === 0 && !searchTerm && statusFilter === 'all'
                  ? 'No persisted event tickets are assigned to your authenticated account yet.'
                  : 'Try clearing your search or status filter.'
              }
              icon={<TicketIcon className="w-5 h-5" aria-hidden="true" />}
              action={
                !useDemoPreview ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setUseDemoPreview(true)}
                  >
                    Preview Sample Passes (Demo Only)
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {filteredTickets.map((ticket) => {
                const isSelected = selectedTicket?.id === ticket.id;
                return (
                  <button
                    key={ticket.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedTicketId(ticket.id);
                      setPassActionFeedback(null);
                    }}
                    className={cn(
                      'w-full text-left p-5 rounded-3xl border transition-all flex flex-col gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer',
                      isSelected
                        ? 'sx-surface border-[#10B981]/50 bg-[#10B981]/[0.07]'
                        : 'sx-surface-interactive',
                    )}
                  >
                    <div className="flex justify-between items-start gap-3">
                      <StatusBadge
                        tone={
                          ticket.status === 'valid'
                            ? ticket.source === 'backend_wallet'
                              ? 'success'
                              : 'info'
                            : ticket.status === 'used' || ticket.status === 'expired'
                              ? 'warning'
                              : 'error'
                        }
                      >
                        {ticket.source === 'backend_wallet'
                          ? `${ticket.status.toUpperCase()} PASS`
                          : `${ticket.status.toUpperCase()} DEMO PASS`}
                      </StatusBadge>
                      <span className="font-mono text-xs text-text-secondary">
                        #{ticket.ticketCode ?? ticket.bookingId}
                      </span>
                    </div>

                    <div>
                      <h2 className="font-headline font-bold text-lg text-text-primary leading-tight">
                        {ticket.eventTitle}
                      </h2>
                      <div className="flex flex-wrap gap-3 text-xs font-mono text-text-secondary mt-1.5">
                        <span>
                          Seat:{' '}
                          <strong className="text-text-primary">
                            {ticket.seatNumber || 'Unassigned'}
                          </strong>
                        </span>
                        <span>
                          Tier: <strong className="text-[#34D399]">{ticket.tier}</strong>
                        </span>
                        {ticket.gateCode && (
                          <span>
                            Gate: <strong className="text-[#7AE8BE]">{ticket.gateCode}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    {(ticket.venueName || ticket.sectionLabel) && (
                      <div className="text-xs text-text-secondary flex items-center gap-1.5 border-t border-white/[0.08] pt-2.5">
                        <MapPin className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                        <span>
                          {[ticket.venueName, ticket.sectionLabel].filter(Boolean).join(' • ')}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}

              {!useDemoPreview && totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="font-mono text-xs text-text-secondary">
                    Page {page + 1} of {totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Right: Perforated Digital Match-Pass Card */}
        <section className="lg:col-span-7">
          {selectedTicket ? (
            <SurfaceCard
              tone="elevated"
              padding="none"
              className="overflow-visible flex flex-col bg-[#101622] border-white/[0.12] rounded-3xl sx-reveal shadow-2xl"
            >
              {/* Top Boarding-Pass Accent Strip */}
              <div
                className={`h-1.5 w-full rounded-t-3xl ${
                  selectedTicket.source === 'backend_wallet'
                    ? 'bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#F59E0B]'
                    : 'bg-gradient-to-r from-[#F59E0B] via-[#FCD34D] to-[#F59E0B]'
                }`}
                aria-hidden="true"
              />

              {/* Top Stub: Match Title & Key Seat / Gate Blocks */}
              <div className="p-6 space-y-5">
                <div className="flex flex-wrap justify-between items-start gap-4">
                  <div>
                    <span
                      className={`font-mono text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 mb-1.5 ${
                        selectedTicket.source === 'backend_wallet' ? 'text-[#34D399]' : 'text-[#FCD34D]'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      {selectedTicket.source === 'backend_wallet'
                        ? 'Persisted Ticket Wallet Record'
                        : 'Sample Preview Ticket — Not Official Admission'}
                    </span>
                    <h2 className="font-headline font-bold text-2xl sm:text-3xl text-[#F8FAFC] tracking-tight">
                      {selectedTicket.eventTitle}
                    </h2>
                    {selectedTicket.venueName && (
                      <p className="text-xs sm:text-sm text-[#94A3B8] mt-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
                        {selectedTicket.venueName}
                      </p>
                    )}
                  </div>
                  <StatusBadge
                    tone={selectedTicket.status === 'valid' ? 'success' : 'warning'}
                    dot={selectedTicket.status === 'valid'}
                  >
                    {selectedTicket.status.toUpperCase()}
                  </StatusBadge>
                </div>

                {/* Boarding-Pass Seat / Tier / Gate / Pass Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151D2E] px-3.5 py-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block">
                      Seat
                    </span>
                    <span className="font-mono text-sm font-bold text-[#F8FAFC] tabular-nums">
                      {selectedTicket.seatNumber || 'Unassigned'}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151D2E] px-3.5 py-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block">
                      Tier
                    </span>
                    <span className="font-mono text-sm font-bold text-[#34D399]">
                      {selectedTicket.tier}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151D2E] px-3.5 py-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block">
                      Gate
                    </span>
                    <span className="font-mono text-sm font-bold text-[#FCD34D]">
                      {selectedTicket.recommendedGateCode || selectedTicket.gateCode || 'TBD'}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151D2E] px-3.5 py-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748B] block">
                      Pass Ref
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#F8FAFC] truncate block">
                      {selectedTicket.ticketCode ?? selectedTicket.id}
                    </span>
                  </div>
                </div>
              </div>

              {/* Perforated Dashed Tear-Off Divider with Side Notches */}
              <div className="sx-ticket-notch mx-0 border-t-2 border-dashed border-white/[0.16]" aria-hidden="true" />

              {/* Bottom QR Tear-Off & Wayfinding Section */}
              <div className="p-6 md:p-7 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-5 flex flex-col items-center space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setIsQrModalOpen(true)}
                      aria-label="Expand QR code"
                      className="group bg-white p-4 rounded-2xl border-2 border-[#10B981]/55 relative overflow-hidden cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] shadow-[0_14px_34px_-18px_rgba(16,185,129,0.55)]"
                    >
                      {qrCredentialQuery.data?.qrPayload ? (
                        <TicketQrMatrix
                          value={qrCredentialQuery.data.qrPayload}
                          sizePx={160}
                          label={`Signed QR entry code for ${selectedTicket.ticketCode ?? selectedTicket.id}`}
                        />
                      ) : (
                        <QrCode className="w-40 h-40 text-black" aria-label="Ticket pass reference graphic" />
                      )}
                      {selectedTicket.status === 'valid' && (
                        <span className="sx-scan-sweep" aria-hidden="true" />
                      )}
                      {selectedTicket.status !== 'valid' && (
                        <div className="absolute inset-0 bg-[#06080D]/85 flex items-center justify-center rounded-xl">
                          <span className="font-mono text-base font-black text-[#EF4444] border-2 border-[#EF4444] px-3 py-1 -rotate-12 uppercase">
                            {selectedTicket.status}
                          </span>
                        </div>
                      )}
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsQrModalOpen(true)}
                      leftIcon={<QrCode className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                    >
                      Expand QR Code
                    </Button>
                    {qrCredentialQuery.data?.qrPayload && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            void navigator.clipboard.writeText(qrCredentialQuery.data!.qrPayload);
                            setPassActionFeedback('Signed QR credential payload copied for turnstile presentation.');
                          }
                        }}
                        leftIcon={<Copy className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                      >
                        Copy Signed QR Payload
                      </Button>
                    )}
                    {qrCredentialQuery.isError && selectedTicket.source === 'backend_wallet' && (
                      <p className="text-[11px] font-mono text-text-secondary text-center max-w-[200px]">
                        External/unverified link: StadiumX cryptographic QR unavailable.
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-7 space-y-3">
                    <DataList
                      columns={2}
                      items={[
                        {
                          id: 'pass-id',
                          label: 'Pass Reference',
                          value: selectedTicket.ticketCode ?? selectedTicket.id,
                        },
                        { id: 'booking-ref', label: 'Booking Ref', value: selectedTicket.bookingId },
                        {
                          id: 'gate-tag',
                          label: 'Recommended Gate',
                          value: (
                            <span className="text-[#34D399]">
                              {selectedTicket.recommendedGateCode ||
                                selectedTicket.gateCode ||
                                'Not Assigned'}
                            </span>
                          ),
                        },
                        {
                          id: 'validation-status',
                          label: 'Validation & Provenance',
                          value: `${selectedTicket.validationStatus ?? 'UNVERIFIED'} (${selectedTicket.spatialProvenanceStatus ?? selectedTicket.provenanceStatus ?? 'UNVERIFIED'})`,
                        },
                        {
                          id: 'payment-issuance',
                          label: 'Payment & Issuance',
                          value: selectedTicket.paymentStatus
                            ? `${selectedTicket.paymentStatus} • ${selectedTicket.issuanceStatus ?? 'ISSUED'}`
                            : selectedTicket.source === 'backend_wallet'
                              ? 'External / Linked Pass'
                              : 'Sample Preview Only',
                        },
                        {
                          id: 'masked-cred',
                          label: 'Credential Protection',
                          value: selectedTicket.maskedCredential
                            ? `${selectedTicket.maskedCredential} (Masked)`
                            : selectedTicket.qrCodeSignature
                              ? `${selectedTicket.qrCodeSignature.slice(0, 8)}... (Demo)`
                              : 'Protected Server-Side',
                        },
                      ]}
                    />

                    {selectedTicket.validatedAt && (
                      <div className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FDE68A]">
                        <strong>Turnstile Scan Recorded:</strong> Gate{' '}
                        {selectedTicket.validatedGateCode || 'Assigned'} •{' '}
                        {new Date(selectedTicket.validatedAt).toLocaleString()}
                      </div>
                    )}

                    {(selectedTicket.standName ||
                      selectedTicket.sectionCode ||
                      selectedTicket.rowCode ||
                      selectedTicket.seatNumber) && (
                      <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3 py-2 text-xs text-text-secondary">
                        <strong className="text-text-primary">Resolved Position:</strong>{' '}
                        {[
                          selectedTicket.standName ?? selectedTicket.sectionLabel,
                          selectedTicket.tier,
                          selectedTicket.sectionCode,
                          selectedTicket.blockCode,
                          selectedTicket.rowCode ? `Row ${selectedTicket.rowCode}` : null,
                          selectedTicket.seatNumber ? `Seat ${selectedTicket.seatNumber}` : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    )}

                    {selectedTicket.source === 'backend_wallet' &&
                      (validationHistoryQuery.data?.length ?? 0) > 0 && (
                        <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3 py-2 text-[11px] space-y-1">
                          <div className="font-mono uppercase text-[10px] text-text-secondary">
                            Recent Validation Audit ({validationHistoryQuery.data!.length})
                          </div>
                          {validationHistoryQuery.data!.slice(0, 2).map((evt) => (
                            <div key={evt.id} className="text-text-secondary">
                              <span className="font-mono text-[#7DD3FC]">{evt.actionType}</span> •{' '}
                              {evt.detailMessage}
                            </div>
                          ))}
                        </div>
                      )}

                    <p className="text-xs text-text-secondary leading-relaxed">
                      {selectedTicket.source === 'backend_wallet'
                        ? 'Persisted wallet passes never expose server QR HMAC digests or internal ownership credentials to client browser storage.'
                        : 'Demo wallet passes showcase QR structure and live gate-to-wayfinding checks without exposing private signing keys or claiming live turnstile admission.'}
                    </p>
                  </div>
                </div>

                {/* Live Spring Boot Indoor Wayfinding & 3D Stadium Link */}
                <div className="border-t border-[rgba(130,144,168,0.16)] pt-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-xs font-semibold uppercase tracking-wider text-text-primary flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      Indoor Wayfinding &amp; 3D Stadium Experience
                    </span>
                    <span className="font-mono text-[11px] text-text-secondary">
                      {eligibility.gateCode
                        ? `Gate: ${eligibility.gateCode}`
                        : 'No Gate Assigned'}
                    </span>
                  </div>

                  {navigationLookupError && (
                    <div className="rounded-xl border border-[#FFB547]/35 bg-[#FFB547]/10 p-3 text-xs text-[#FFE8C2] flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-[#FFB547] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Spring Boot spatial catalog unavailable right now. Wayfinding eligibility cannot be confirmed offline.
                      </span>
                    </div>
                  )}

                  <div className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-4 space-y-3">
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {isCheckingNavigation
                        ? 'Checking verified Spring Boot stadium and gate graph availability...'
                        : eligibility.reason}
                    </p>

                    <div className="flex flex-wrap gap-2.5">
                      {eligibility.kind !== 'unavailable' && eligibility.actionLabel ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleOpenNavigation}
                          leftIcon={<Compass className="w-3.5 h-3.5" aria-hidden="true" />}
                        >
                          {eligibility.actionLabel}
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setCurrentScreen('nav')}
                          leftIcon={<Compass className="w-3.5 h-3.5" aria-hidden="true" />}
                        >
                          Find My Gate
                        </Button>
                      )}

                      {canOpen3DTwin && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenVenueExplorer('3d')}
                          leftIcon={<Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                        >
                          {selectedTicket.stadiumCode === 'NMS-AHM'
                            ? 'Explore 3D Bowl (ESTIMATED)'
                            : 'Open 3D Digital Twin'}
                        </Button>
                      )}

                      {eligibility.stadium && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenVenueExplorer('2d')}
                          leftIcon={<Building2 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                        >
                          Open in Venue Explorer
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {passActionFeedback && (
                  <div
                    role="status"
                    className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0] flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
                    <span>{passActionFeedback}</span>
                  </div>
                )}

                {/* Bottom Footer */}
                <div className="flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-[rgba(130,144,168,0.16)]">
                  <span className="font-mono text-xs uppercase text-text-secondary flex items-center gap-1.5">
                    {selectedTicket.status === 'valid' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[#16C784]" aria-hidden="true" />
                        Pass Status: Valid
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 text-[#FFB547]" aria-hidden="true" />
                        Pass Status: {selectedTicket.status}
                      </>
                    )}
                  </span>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleSavePass}
                    leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Save Pass
                  </Button>
                </div>
              </div>
            </SurfaceCard>
          ) : (
            <EmptyState
              title="No Pass Selected"
              description="Select a ticket from your wallet list to inspect gate access, 3D Digital Twin context, and wayfinding eligibility."
            />
          )}
        </section>
      </div>

      {/* Compact Matchday Companion Briefing */}
      <MatchdayCompanionPanel ticket={selectedTicket} />

      {/* Clean Expanded QR Modal */}
      {isQrModalOpen && selectedTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded ticket QR code"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setIsQrModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-white/[0.14] bg-[#101622] p-6 space-y-4 text-center sx-sheet-up shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-semibold text-[#F8FAFC]">
                {selectedTicket.eventTitle}
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {selectedTicket.source === 'backend_wallet'
                  ? `Seat ${selectedTicket.seatNumber || 'Unassigned'} · Gate ${selectedTicket.gateCode || 'TBD'}`
                  : 'Sample Preview QR — Not Official Admission'}
              </p>
            </div>
            <div className="relative inline-flex bg-white p-4 rounded-2xl mx-auto overflow-hidden border-2 border-[#10B981]/50">
              {qrCredentialQuery.data?.qrPayload ? (
                <TicketQrMatrix
                  value={qrCredentialQuery.data.qrPayload}
                  sizePx={220}
                  label={`Expanded QR code for ${selectedTicket.ticketCode ?? selectedTicket.id}`}
                />
              ) : (
                <QrCode className="w-52 h-52 text-black" aria-label="Sample ticket QR graphic" />
              )}
              {selectedTicket.status === 'valid' && (
                <span className="sx-scan-sweep" aria-hidden="true" />
              )}
            </div>
            <div className="flex justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setIsQrModalOpen(false)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setIsQrModalOpen(false);
                  if (eligibility.kind !== 'unavailable') {
                    handleOpenNavigation();
                  } else {
                    setCurrentScreen('nav');
                  }
                }}
              >
                Find My Gate
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
