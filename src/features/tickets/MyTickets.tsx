import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Box,
  Building2,
  CheckCircle2,
  Compass,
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
  Button,
  DataList,
  EmptyState,
  FilterPillGroup,
  PageHeader,
  SearchField,
  StatusBadge,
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
  },
];

export default function MyTickets() {
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const setNavigationContext = useAppStore((state) => state.setNavigationContext);
  const setVenueExplorerContext = useAppStore((state) => state.setVenueExplorerContext);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
  const addToast = useAppStore((state) => state.addToast);

  const [tickets] = useState<Ticket[]>(DEMO_CUSTOMER_TICKETS);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    DEMO_CUSTOMER_TICKETS[0]?.id ?? null,
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [passActionFeedback, setPassActionFeedback] = useState<string | null>(null);

  const filteredTickets = useMemo(
    () => filterTickets(tickets, { searchTerm, status: statusFilter }),
    [tickets, searchTerm, statusFilter],
  );

  const selectedTicket =
    filteredTickets.find((t) => t.id === selectedTicketId) ??
    filteredTickets[0] ??
    null;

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
      highlightGateCode: eligibility.gateCode,
      companionTicketId: selectedTicket?.id ?? null,
      companionSeatLabel: selectedTicket
        ? `${selectedTicket.seatNumber} (${selectedTicket.tier})`
        : null,
      sourceScreen: 'tickets',
    });
    setCurrentScreen('venues');
  };

  const handleSavePass = () => {
    if (!selectedTicket) return;
    const msg = `Sample pass ${selectedTicket.id} prepared for offline wallet inspection (demo showcase).`;
    setPassActionFeedback(msg);
    addToast({
      title: 'Pass Saved (Demo)',
      message: msg,
      type: 'info',
    });
  };

  const canOpen3DTwin = Boolean(
    eligibility.stadium || selectedTicket?.stadiumCode === 'NMS-AHM',
  );

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="Matchday Companion • Pass Wallet"
        title="My Digital Tickets"
        description="Inspect entry passes, review assigned stadium gates and seats, and jump straight into the 3D Digital Twin or indoor wayfinding."
        badge={
          <StatusBadge tone="warning" icon={<Info className="w-3 h-3" aria-hidden="true" />}>
            Sample Wallet Passes + Live Spring Gate Lookup
          </StatusBadge>
        }
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setCurrentScreen('events')}
          >
            Browse Events
          </Button>
        }
      />

      {/* Search & Filter Controls */}
      <SurfaceCard
        tone="default"
        padding="sm"
        className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between"
      >
        <SearchField
          id="ticket-wallet-search"
          label="Search tickets by match, seat, gate, or stadium"
          placeholder="Search tickets by match, seat, gate, or venue..."
          value={searchTerm}
          onChange={setSearchTerm}
          className="sm:max-w-md"
        />

        <FilterPillGroup
          ariaLabel="Filter ticket status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { id: 'all', label: 'All Passes' },
            { id: 'valid', label: 'Valid' },
            { id: 'used', label: 'Used' },
          ]}
        />
      </SurfaceCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ticket List */}
        <section className="lg:col-span-5 space-y-3" aria-label="Ticket pass list">
          {filteredTickets.length === 0 ? (
            <EmptyState
              title="No Matching Tickets Found"
              description="Try clearing your search or status filter."
              icon={<TicketIcon className="w-5 h-5" aria-hidden="true" />}
            />
          ) : (
            filteredTickets.map((ticket) => {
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
                    'w-full text-left p-5 rounded-2xl border transition-all flex flex-col gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer',
                    isSelected
                      ? 'sx-surface border-[#00D9FF]/55 bg-[#00D9FF]/[0.06]'
                      : 'sx-surface-interactive',
                  )}
                >
                  <div className="flex justify-between items-start gap-3">
                    <StatusBadge tone={ticket.status === 'valid' ? 'info' : 'neutral'}>
                      {ticket.status === 'valid' ? 'DEMO ENTRY PASS' : 'USED SAMPLE PASS'}
                    </StatusBadge>
                    <span className="font-mono text-xs text-text-secondary">
                      #{ticket.bookingId}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-headline font-bold text-lg text-text-primary leading-tight">
                      {ticket.eventTitle}
                    </h2>
                    <div className="flex flex-wrap gap-3 text-xs font-mono text-text-secondary mt-1.5">
                      <span>
                        Seat: <strong className="text-text-primary">{ticket.seatNumber}</strong>
                      </span>
                      <span>
                        Tier: <strong className="text-[#00D9FF]">{ticket.tier}</strong>
                      </span>
                      {ticket.gateCode && (
                        <span>
                          Gate: <strong className="text-[#7AE8BE]">{ticket.gateCode}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {ticket.venueName && (
                    <div className="text-xs text-text-secondary flex items-center gap-1.5 border-t border-[rgba(130,144,168,0.16)] pt-2.5">
                      <MapPin className="w-3.5 h-3.5 text-[#00D9FF] shrink-0" aria-hidden="true" />
                      <span>{ticket.venueName}</span>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </section>

        {/* Right: Active Pass Details + QR + 3D & Gate Integration */}
        <section className="lg:col-span-7">
          {selectedTicket ? (
            <SurfaceCard tone="elevated" padding="none" className="overflow-hidden flex flex-col">
              {/* Top Pass Header */}
              <div className="bg-gradient-to-br from-[#00D9FF]/12 via-surface-secondary to-surface-primary p-6 md:p-7 border-b border-[rgba(130,144,168,0.16)] flex flex-wrap justify-between items-start gap-4">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#00D9FF] flex items-center gap-1.5 mb-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Sample QR Digital Pass Preview
                  </span>
                  <h2 className="font-headline font-bold text-2xl text-text-primary tracking-tight">
                    {selectedTicket.eventTitle}
                  </h2>
                  {selectedTicket.venueName && (
                    <p className="text-xs sm:text-sm text-text-secondary mt-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
                      {selectedTicket.venueName}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[rgba(130,144,168,0.24)] bg-surface-primary/90 px-3.5 py-2 font-mono text-xs text-text-primary text-right">
                  <span className="text-[10px] text-text-secondary block uppercase">Seat &amp; Tier</span>
                  <strong>
                    {selectedTicket.seatNumber} • {selectedTicket.tier}
                  </strong>
                </div>
              </div>

              {/* QR & Pass Metadata */}
              <div className="p-6 md:p-7 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-5 flex flex-col items-center">
                    <div className="bg-white p-4 rounded-2xl border-2 border-[#00D9FF]/45 relative">
                      <QrCode className="w-40 h-40 text-black" aria-label="Sample pass QR graphic" />
                      {selectedTicket.status === 'used' && (
                        <div className="absolute inset-0 bg-[#080D18]/80 backdrop-blur-xs flex items-center justify-center rounded-xl">
                          <span className="font-mono text-base font-black text-[#FF5D73] border-2 border-[#FF5D73] px-3 py-1 -rotate-12 uppercase">
                            USED
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="md:col-span-7 space-y-3">
                    <DataList
                      columns={2}
                      items={[
                        { id: 'pass-id', label: 'Pass Reference', value: selectedTicket.id },
                        { id: 'booking-ref', label: 'Booking Ref', value: selectedTicket.bookingId },
                        {
                          id: 'gate-tag',
                          label: 'Entry Gate Tag',
                          value: (
                            <span className="text-[#00D9FF]">
                              {selectedTicket.gateCode || 'Not Assigned'}
                            </span>
                          ),
                        },
                        {
                          id: 'sig',
                          label: 'Signature Preview',
                          value: `${selectedTicket.qrCodeSignature.slice(0, 8)}... (Demo)`,
                        },
                      ]}
                    />

                    <p className="text-xs text-text-secondary leading-relaxed">
                      Demo wallet passes showcase QR structure and live gate-to-wayfinding checks without exposing private signing keys or claiming live turnstile admission.
                    </p>
                  </div>
                </div>

                {/* Live Spring Boot Indoor Wayfinding & 3D Stadium Link */}
                <div className="border-t border-[rgba(130,144,168,0.16)] pt-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-xs font-semibold uppercase tracking-wider text-text-primary flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />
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
                      {eligibility.kind !== 'unavailable' && eligibility.actionLabel && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleOpenNavigation}
                          leftIcon={<Compass className="w-3.5 h-3.5" aria-hidden="true" />}
                        >
                          {eligibility.actionLabel}
                        </Button>
                      )}

                      {canOpen3DTwin && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenVenueExplorer('3d')}
                          leftIcon={<Box className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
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
                          leftIcon={<Building2 className="w-3.5 h-3.5 text-[#00D9FF]" aria-hidden="true" />}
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
                    className="rounded-xl border border-[#00D9FF]/35 bg-[#00D9FF]/10 px-3.5 py-2.5 text-xs text-[#D7F7FF] flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#00D9FF] shrink-0" aria-hidden="true" />
                    <span>{passActionFeedback}</span>
                  </div>
                )}

                {/* Bottom Footer */}
                <div className="flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-[rgba(130,144,168,0.16)]">
                  <span className="font-mono text-xs uppercase text-text-secondary flex items-center gap-1.5">
                    {selectedTicket.status === 'valid' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[#16C784]" aria-hidden="true" />
                        Demo Pass Active
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 text-text-secondary" aria-hidden="true" />
                        Demo Pass Used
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
              description="Select a ticket from the list to inspect its QR pass and gate eligibility."
            />
          )}
        </section>
      </div>

      {/* Intelligent Matchday Companion Briefing */}
      <MatchdayCompanionPanel ticket={selectedTicket} />
    </div>
  );
}
