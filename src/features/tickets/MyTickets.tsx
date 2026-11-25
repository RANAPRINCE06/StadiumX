import { useState } from 'react';
import { Ticket } from '@/shared/types';
import { useAppStore } from '@/shared/store/useAppStore';
import { QrCode, Ticket as TicketIcon, Calendar, MapPin, CheckCircle, Download } from 'lucide-react';

const DEMO_CUSTOMER_TICKETS: Ticket[] = [
  {
    id: 'TKT_BK_001_A14',
    bookingId: 'BK_90812_CHAMPIONS',
    userId: 'user_123',
    eventId: 'evt_champions_final',
    eventTitle: 'Champions League Final',
    seatNumber: 'SEC 7G - Seat A14',
    tier: 'VIP',
    qrCodeSignature: 'a89c021f8792b0c1e459',
    qrData: JSON.stringify({ tId: 'TKT_BK_001_A14', sig: 'a89c021f8792b0c1e459', gate: 'GATE_A14' }),
    status: 'valid',
    createdAt: new Date(),
  },
  {
    id: 'TKT_BK_002_B08',
    bookingId: 'BK_41029_IPL',
    userId: 'user_123',
    eventId: 'evt_ipl_derby',
    eventTitle: 'IPL Super Derby',
    seatNumber: 'SEC 2B - Seat B08',
    tier: 'CAT1',
    qrCodeSignature: 'f78104e12c8901b54a',
    qrData: JSON.stringify({ tId: 'TKT_BK_002_B08', sig: 'f78104e12c8901b54a', gate: 'GATE_B2' }),
    status: 'valid',
    createdAt: new Date(),
  },
];

export default function MyTickets() {
  const { user } = useAppStore();
  const [tickets] = useState<Ticket[]>(DEMO_CUSTOMER_TICKETS);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(tickets[0] || null);

  return (
    <div className="flex-1 w-full h-full p-6 md:p-10 bg-background text-white overflow-y-auto">
      <div className="max-w-6xl mx-auto flex flex-col gap-8">
        {/* Header */}
        <div className="border-b border-white/10 pb-6">
          <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest block mb-1">
            DIGITAL PASS WALLET
          </span>
          <h1 className="text-4xl font-headline font-black uppercase tracking-tight">
            My Digital Tickets
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Ticket List */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {tickets.map((tkt) => (
              <div
                key={tkt.id}
                onClick={() => setSelectedTicket(tkt)}
                className={`p-6 rounded-2xl border cursor-pointer transition-all duration-300 ${
                  selectedTicket?.id === tkt.id
                    ? 'bg-cyan-500/10 border-cyan-400 shadow-[0_0_20px_rgba(0,210,255,0.2)]'
                    : 'bg-surface-container-lowest border-white/10 hover:border-white/20'
                }`}
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="bg-yellow-500/20 text-yellow-400 border border-yellow-500/40 text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full uppercase">
                    {tkt.tier} ACCESS
                  </span>
                  <span className="font-mono text-xs text-cyan-400 font-bold uppercase">
                    {tkt.status}
                  </span>
                </div>
                <h3 className="font-headline font-black text-xl text-white mb-1">{tkt.eventTitle}</h3>
                <p className="font-mono text-xs text-zinc-400">{tkt.seatNumber}</p>
              </div>
            ))}
          </div>

          {/* Holographic Digital Pass Card */}
          {selectedTicket && (
            <div className="lg:col-span-7 bg-surface-container-lowest border border-white/15 rounded-3xl p-8 relative overflow-hidden flex flex-col justify-between shadow-2xl">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-400 via-yellow-400 to-cyan-400"></div>

              <div>
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest block mb-1">
                      AUTHENTICATED PASS
                    </span>
                    <h2 className="font-headline font-black text-3xl text-white uppercase tracking-tight">
                      {selectedTicket.eventTitle}
                    </h2>
                  </div>
                  <div className="p-3 bg-black/60 border border-cyan-400/30 rounded-xl flex flex-col items-center">
                    <QrCode className="w-12 h-12 text-cyan-400" />
                    <span className="text-[8px] font-mono text-cyan-400 mt-1 uppercase tracking-widest">
                      GATE QR
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-black/50 border border-white/10 p-4 rounded-2xl font-mono text-xs mb-6">
                  <div>
                    <span className="text-zinc-500 block text-[9px] uppercase">SEAT LOCATION</span>
                    <span className="font-bold text-white text-sm">{selectedTicket.seatNumber}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[9px] uppercase">ACCESS TIER</span>
                    <span className="font-bold text-yellow-400 text-sm">{selectedTicket.tier}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[9px] uppercase">TICKET ID</span>
                    <span className="text-zinc-300 truncate block">{selectedTicket.id}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[9px] uppercase">CRYPTOGRAPHIC SIG</span>
                    <span className="text-green-400 truncate block font-bold">
                      {selectedTicket.qrCodeSignature}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex justify-between items-center border-t border-white/10 pt-4">
                <span className="text-[10px] font-mono text-zinc-500 uppercase">
                  PRESENT QR AT GATE ENTRY SCANNER
                </span>
                <button
                  onClick={() => alert(`Downloaded pass for ticket: ${selectedTicket.id}`)}
                  className="px-4 py-2 bg-white/10 border border-white/15 rounded-xl font-mono text-xs font-bold text-white hover:bg-cyan-400 hover:text-black transition-all flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" /> Save Pass
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
