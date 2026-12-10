import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Compass,
  Download,
  Info,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import { filterTickets } from '@/features/matchday/matchdayUtils';
import { resolveTicketNavigationEligibility } from '@/features/navigation/navigationContext';
import {
  useNavigationGraphNodes,
  useStadiumStructure,
  useStadiums,
} from '@/features/navigation/hooks/useNavigationData';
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

  const handleOpenVenueExplorer = () => {
    if (!eligibility.stadium) return;
    setVenueExplorerContext({
      stadiumId: eligibility.stadium.id,
      stadiumCode: eligibility.stadium.code,
      initialViewMode: '2d',
      sourceScreen: 'direct',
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

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Header Banner */}
      <section className="sx-surface rounded-3xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Matchday Companion • Pass Wallet
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
              <Info className="w-3 h-3" aria-hidden="true" />
              Sample Wallet Passes + Live Spring Gate Lookup
            </span>
          </div>
          <h1 className="font-headline font-black text-3xl md:text-4xl uppercase tracking-tight text-white">
            My Digital Tickets
          </h1>
          <p className="text-xs md:text-sm text-zinc-400 leading-relaxed">
            Inspect sample entry passes and verify whether a stadium gate links to a published indoor wayfinding graph in Spring Boot.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCurrentScreen('events')}
          className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 transition-colors self-start lg:self-auto"
        >
          Browse Events
        </button>
      </section>

      {/* Search & Filter Controls */}
      <section className="sx-surface rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search tickets by match, seat, gate, or stadium"
            placeholder="Search tickets by match, seat, gate, or venue..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl bg-black/50 border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'valid', 'used'] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-mono font-bold uppercase tracking-wider border transition-colors',
                statusFilter === status
                  ? 'border-cyan-300 bg-cyan-400 text-black'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25',
              )}
            >
              {status === 'all' ? 'All Passes' : status}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ticket List */}
        <section className="lg:col-span-5 space-y-3" aria-label="Ticket pass list">
          {filteredTickets.length === 0 ? (
            <div className="sx-surface rounded-2xl p-8 text-center space-y-3">
              <TicketIcon className="w-8 h-8 text-zinc-500 mx-auto" aria-hidden="true" />
              <p className="font-headline font-bold text-base text-white">
                No Matching Tickets Found
              </p>
              <p className="text-xs text-zinc-400">
                Try clearing your search or status filter.
              </p>
            </div>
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
                    'w-full text-left p-5 rounded-2xl border transition-all flex flex-col gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400',
                    isSelected
                      ? 'sx-surface border-cyan-400/50 shadow-[0_0_24px_rgba(0,210,255,0.14)]'
                      : 'sx-surface-interactive border-white/10',
                  )}
                >
                  <div className="flex justify-between items-start gap-3">
                    <span
                      className={cn(
                        'font-mono text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full border',
                        ticket.status === 'valid'
                          ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35'
                          : 'bg-white/5 text-zinc-400 border-white/15',
                      )}
                    >
                      {ticket.status === 'valid' ? 'DEMO ENTRY PASS' : 'USED SAMPLE PASS'}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">#{ticket.bookingId}</span>
                  </div>

                  <div>
                    <h2 className="font-headline font-black text-lg text-white leading-tight">
                      {ticket.eventTitle}
                    </h2>
                    <div className="flex flex-wrap gap-3 text-xs font-mono text-zinc-400 mt-1.5">
                      <span>
                        Seat: <strong className="text-white">{ticket.seatNumber}</strong>
                      </span>
                      <span>
                        Tier: <strong className="text-cyan-300">{ticket.tier}</strong>
                      </span>
                      {ticket.gateCode && (
                        <span>
                          Gate: <strong className="text-emerald-300">{ticket.gateCode}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {ticket.venueName && (
                    <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5 border-t border-white/10 pt-2.5">
                      <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                      <span>{ticket.venueName}</span>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </section>

        {/* Right: Active Pass Details + QR + Gate Verification */}
        <section className="lg:col-span-7">
          {selectedTicket ? (
            <div className="sx-surface rounded-3xl overflow-hidden flex flex-col">
              {/* Top Pass Header */}
              <div className="bg-gradient-to-br from-cyan-950/60 via-[#0e1522] to-[#0a0f18] p-6 md:p-8 border-b border-white/10 flex flex-wrap justify-between items-start gap-4">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300 flex items-center gap-1.5 mb-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Sample QR Digital Pass Preview
                  </span>
                  <h2 className="font-headline font-black text-2xl md:text-3xl text-white uppercase tracking-tight">
                    {selectedTicket.eventTitle}
                  </h2>
                  {selectedTicket.venueName && (
                    <p className="text-xs font-mono text-zinc-400 mt-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                      {selectedTicket.venueName}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 font-mono text-xs text-white text-right">
                  <span className="text-[10px] text-zinc-400 block uppercase">Seat &amp; Tier</span>
                  <strong>
                    {selectedTicket.seatNumber} • {selectedTicket.tier}
                  </strong>
                </div>
              </div>

              {/* QR & Pass Metadata */}
              <div className="p-6 md:p-8 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-5 flex flex-col items-center">
                    <div className="bg-white p-5 rounded-2xl border-4 border-cyan-400/35 shadow-[0_0_30px_rgba(0,210,255,0.12)] relative">
                      <QrCode className="w-40 h-40 text-black" aria-label="Sample pass QR graphic" />
                      {selectedTicket.status === 'used' && (
                        <div className="absolute inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center rounded-xl">
                          <span className="font-mono text-base font-black text-rose-400 border-2 border-rose-400 px-3 py-1 -rotate-12 uppercase">
                            USED
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="md:col-span-7 space-y-3">
                    <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-2 text-xs font-mono">
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-400">Pass Reference</span>
                        <span className="text-white">{selectedTicket.id}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-400">Booking Ref</span>
                        <span className="text-white">{selectedTicket.bookingId}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-400">Entry Gate Tag</span>
                        <span className="text-cyan-300">
                          {selectedTicket.gateCode || 'Not Assigned'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-400">Signature Preview</span>
                        <span className="text-zinc-300">
                          {selectedTicket.qrCodeSignature.slice(0, 8)}... (Demo)
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Demo wallet passes showcase QR structure and live gate-to-wayfinding eligibility checks without revealing private signing keys or claiming live venue turnstile admission.
                    </p>
                  </div>
                </div>

                {/* Live Spring Boot Indoor Wayfinding Eligibility */}
                <div className="border-t border-white/10 pt-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-300 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                      Indoor Wayfinding
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      {eligibility.gateCode
                        ? `Gate: ${eligibility.gateCode}`
                        : 'No Gate Assigned'}
                    </span>
                  </div>

                  {navigationLookupError && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Spring Boot spatial catalog unavailable right now. Wayfinding eligibility cannot be confirmed offline.
                      </span>
                    </div>
                  )}

                  <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-3">
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {isCheckingNavigation
                        ? 'Checking verified Spring Boot stadium and gate graph availability...'
                        : eligibility.reason}
                    </p>

                    <div className="flex flex-wrap gap-2.5">
                      {eligibility.kind !== 'unavailable' && eligibility.actionLabel && (
                        <button
                          type="button"
                          onClick={handleOpenNavigation}
                          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-black font-headline font-bold text-xs uppercase tracking-wider hover:brightness-110 transition-all inline-flex items-center gap-2"
                        >
                          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                          {eligibility.actionLabel}
                        </button>
                      )}

                      {eligibility.stadium && (
                        <button
                          type="button"
                          onClick={handleOpenVenueExplorer}
                          className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-zinc-200 font-mono text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center gap-2"
                        >
                          <Building2 className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                          Open in Venue Explorer
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {passActionFeedback && (
                  <div
                    role="status"
                    className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-100 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                    <span>{passActionFeedback}</span>
                  </div>
                )}

                {/* Bottom Footer */}
                <div className="flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-white/10">
                  <span className="font-mono text-xs uppercase text-zinc-400 flex items-center gap-1.5">
                    {selectedTicket.status === 'valid' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-cyan-400" aria-hidden="true" /> Demo Pass Active
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 text-zinc-400" aria-hidden="true" /> Demo Pass Used
                      </>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={handleSavePass}
                    className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/10 hover:bg-cyan-400 hover:text-black hover:border-cyan-300 font-mono text-xs font-bold text-white transition-all inline-flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" /> Save Pass
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="sx-surface rounded-3xl p-10 text-center text-zinc-400 text-xs font-mono uppercase tracking-widest">
              Select a ticket from the list to inspect its QR pass and gate eligibility.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
