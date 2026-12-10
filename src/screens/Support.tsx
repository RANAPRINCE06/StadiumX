import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Info,
  LifeBuoy,
  Mail,
  MapPin,
  Phone,
  Send,
  UserCircle2,
} from 'lucide-react';
import { useAppStore } from '@/shared/store/useAppStore';

export default function Support() {
  const user = useAppStore((state) => state.user);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Ticketing & QR');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'success'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setStatus('sending');
    timerRef.current = setTimeout(() => {
      setStatus('success');
      setSubject('');
      setMessage('');
    }, 600);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Header Banner */}
      <section className="sx-surface rounded-3xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              <LifeBuoy className="w-3 h-3" aria-hidden="true" />
              Matchday Companion • Support Desk
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
              <Info className="w-3 h-3" aria-hidden="true" />
              Local Form Preview (No Helpdesk Backend Endpoint)
            </span>
          </div>
          <h1 className="font-headline font-black text-3xl md:text-4xl uppercase tracking-tight text-white">
            Support &amp; Engineering Desk
          </h1>
          <p className="text-xs md:text-sm text-zinc-400 leading-relaxed">
            Inspect your session diagnostics or submit a local preview support request while dedicated helpdesk ticket APIs remain outside the Spring backend scope.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCurrentScreen('profile')}
          className="px-4 py-2.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-xs font-mono font-bold uppercase tracking-wider text-cyan-200 transition-colors inline-flex items-center gap-2 self-start lg:self-auto"
        >
          <UserCircle2 className="w-4 h-4" aria-hidden="true" />
          View Session Diagnostics
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Card */}
        <section className="lg:col-span-7 sx-surface rounded-3xl p-6 md:p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="support-category"
                className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400"
              >
                Issue Category
              </label>
              <select
                id="support-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-black/55 border border-white/10 p-3 text-sm text-white font-mono focus:border-cyan-400 outline-none"
              >
                <option value="Ticketing & QR">Ticketing &amp; QR Entry</option>
                <option value="Indoor Wayfinding">Indoor Wayfinding &amp; Gates</option>
                <option value="Digital Canteen">Digital Canteen Orders</option>
                <option value="3D Digital Twin">3D Digital Twin Viewer</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="support-subject"
                className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400"
              >
                Subject
              </label>
              <input
                id="support-subject"
                type="text"
                required
                placeholder="Brief summary of the venue or app issue..."
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (status === 'success') setStatus('idle');
                }}
                className="w-full rounded-xl bg-black/55 border border-white/10 p-3 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="support-message"
                className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400"
              >
                Details
              </label>
              <textarea
                id="support-message"
                required
                rows={5}
                placeholder="Describe stadium, level, gate, or error message observed..."
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (status === 'success') setStatus('idle');
                }}
                className="w-full rounded-xl bg-black/55 border border-white/10 p-3 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 outline-none resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={status === 'sending'}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-black font-headline font-bold uppercase tracking-wider text-xs hover:brightness-110 transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              {status === 'sending' ? 'Recording Preview...' : 'Record Support Preview'}
            </button>

            {status === 'success' && (
              <div
                role="status"
                className="rounded-xl border border-emerald-400/35 bg-emerald-950/25 p-3.5 flex items-center gap-2.5 text-xs text-emerald-100"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                <span>
                  Preview form submission acknowledged locally for {user?.email || 'current user'} (no live helpdesk ticket endpoint configured).
                </span>
              </div>
            )}
          </form>
        </section>

        {/* Diagnostic & Contact Sidebar */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="sx-surface rounded-3xl p-6 space-y-5">
            <h2 className="font-headline font-black text-lg uppercase tracking-wide text-white">
              Session Context Snapshot
            </h2>
            <dl className="space-y-3 text-xs font-mono">
              <div className="flex justify-between gap-2 border-b border-white/10 pb-2">
                <dt className="text-zinc-400">Signed-In Account</dt>
                <dd className="text-white truncate">{user?.email || 'Unavailable'}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-white/10 pb-2">
                <dt className="text-zinc-400">Spring /users/me Sync</dt>
                <dd className="text-cyan-300 uppercase">{backendSyncStatus}</dd>
              </div>
            </dl>

            <div className="space-y-3 pt-2 text-xs font-mono text-zinc-400">
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>StadiumX Venue Operations Desk</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>Concourse Ops Extension (Sample)</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>support@stadiumx.example</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
