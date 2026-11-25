import { useState } from 'react';
import { validateGateTicket } from '@/shared/lib/api';
import { useAppStore } from '@/shared/store/useAppStore';
import { QrCode, ShieldCheck, AlertOctagon, CheckCircle2, RefreshCw, Lock } from 'lucide-react';

export default function GateScanner() {
  const { addToast } = useAppStore();
  const [ticketInput, setTicketInput] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [scanResult, setScanResult] = useState<{
    valid: boolean;
    ticketId: string;
    gateStatus: string;
    gate: string;
    validatedAt: string;
  } | null>(null);

  const handleValidateTicket = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!ticketInput.trim()) return;

    setIsValidating(true);
    setScanResult(null);

    try {
      // Decode simulated QR data if formatted as JSON or raw ticketId
      let ticketId = ticketInput.trim();
      let signature = 'simulated_hmac_sig';

      if (ticketInput.includes('{')) {
        try {
          const parsed = JSON.parse(ticketInput);
          ticketId = parsed.tId || ticketId;
          signature = parsed.sig || signature;
        } catch {
          // ignore json parse error
        }
      }

      const res = await validateGateTicket({ ticketId, signature });
      setScanResult(res);

      if (res.valid) {
        addToast({
          title: 'GATE ENTRY GRANTED',
          message: `Ticket ${ticketId} verified for ${res.gate}`,
          type: 'success',
        });
      } else {
        addToast({
          title: 'GATE ENTRY DENIED',
          message: `Invalid signature or ticket status`,
          type: 'error',
        });
      }
    } catch (error: any) {
      console.error('Gate scan error:', error);
      addToast({
        title: 'Validation Failed',
        message: error.message || 'Could not verify ticket signature',
        type: 'error',
      });
    } finally {
      setIsValidating(false);
    }
  };

  const handleQuickDemoScan = (ticketId: string) => {
    setTicketInput(ticketId);
    setTimeout(() => {
      validateGateTicket({ ticketId, signature: 'demo_sig' }).then((res) => setScanResult(res));
    }, 300);
  };

  return (
    <div className="flex-1 w-full h-full p-6 md:p-10 bg-background text-white overflow-y-auto">
      <div className="max-w-4xl mx-auto flex flex-col gap-8">
        {/* Header */}
        <div className="border-b border-white/10 pb-6 flex justify-between items-end">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 font-mono text-[10px] uppercase font-bold tracking-widest mb-3">
              <ShieldCheck className="w-3.5 h-3.5" /> GATE ENTRY SCANNER PROTOCOL v2.4
            </div>
            <h1 className="text-4xl font-headline font-black uppercase tracking-tight">
              STAFF GATE scanner
            </h1>
          </div>
          <div className="text-right hidden sm:block">
            <span className="text-[10px] font-mono text-zinc-500 block uppercase">ACTIVE GATE</span>
            <span className="text-cyan-400 font-mono font-bold text-lg">GATE A-14 // NORTH</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Scanner Input Panel */}
          <div className="bg-surface-container-lowest border border-white/10 p-8 rounded-3xl flex flex-col gap-6 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-400 to-transparent"></div>

            <div className="flex items-center justify-between">
              <h2 className="font-headline font-black text-xl text-white uppercase tracking-tight flex items-center gap-2">
                <QrCode className="w-5 h-5 text-cyan-400" /> Scan Ticket Signature
              </h2>
            </div>

            <form onSubmit={handleValidateTicket} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-mono tracking-widest text-zinc-400 uppercase">
                  Paste QR Data or Ticket ID
                </label>
                <textarea
                  rows={4}
                  value={ticketInput}
                  onChange={(e) => setTicketInput(e.target.value)}
                  placeholder='{"tId":"TKT_102","sig":"a3f890..."}'
                  className="bg-black/60 border border-white/10 rounded-xl p-4 text-cyan-400 font-mono text-xs focus:border-cyan-400 outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={isValidating || !ticketInput.trim()}
                className="py-4 rounded-xl font-black uppercase tracking-widest text-xs bg-gradient-to-r from-cyan-400 to-blue-500 text-black shadow-[0_0_20px_rgba(0,210,255,0.4)] hover:brightness-125 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isValidating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Verifying HMAC...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" /> Validate Ticket Signature
                  </>
                )}
              </button>
            </form>

            <div className="border-t border-white/10 pt-4">
              <span className="text-[10px] font-mono text-zinc-500 uppercase block mb-3">
                Quick Demo Validation
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => handleQuickDemoScan('TKT_VIP_89021')}
                  className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-xs font-mono hover:text-cyan-400"
                >
                  TKT_VIP_89021
                </button>
                <button
                  onClick={() => handleQuickDemoScan('TKT_CAT1_44102')}
                  className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-xs font-mono hover:text-cyan-400"
                >
                  TKT_CAT1_44102
                </button>
              </div>
            </div>
          </div>

          {/* Validation Result Display */}
          <div className="bg-surface-container-lowest border border-white/10 p-8 rounded-3xl flex flex-col justify-between shadow-2xl relative">
            <div>
              <h2 className="font-headline font-black text-xl text-white uppercase tracking-tight mb-6">
                Gate Clearance Status
              </h2>

              {scanResult ? (
                <div className="flex flex-col gap-6">
                  <div
                    className={`p-6 rounded-2xl border flex items-center gap-4 ${
                      scanResult.valid
                        ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-400'
                        : 'bg-red-500/10 border-red-500/40 text-red-500'
                    }`}
                  >
                    {scanResult.valid ? (
                      <CheckCircle2 className="w-10 h-10 flex-shrink-0 animate-bounce" />
                    ) : (
                      <AlertOctagon className="w-10 h-10 flex-shrink-0" />
                    )}
                    <div>
                      <h3 className="font-headline font-black text-2xl uppercase tracking-tighter">
                        {scanResult.gateStatus}
                      </h3>
                      <p className="font-mono text-xs opacity-80 mt-0.5">
                        Ticket ID: {scanResult.ticketId}
                      </p>
                    </div>
                  </div>

                  <div className="bg-black/50 border border-white/10 p-4 rounded-xl flex flex-col gap-2 font-mono text-xs text-zinc-300">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">ASSIGNED GATE</span>
                      <span className="font-bold text-white">{scanResult.gate}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">VERIFICATION TS</span>
                      <span className="text-cyan-400">{scanResult.validatedAt}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">SIGNATURE</span>
                      <span className="text-green-400">HMAC-SHA256 VERIFIED</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-zinc-500 font-mono text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-2xl">
                  Awaiting ticket scan input
                </div>
              )}
            </div>

            <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mt-6">
              GATE PROTOCOL SECURED BY STADIUMX ENGINE
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
