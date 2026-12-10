import {
  AlertCircle,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  ShieldCheck,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import { buildSessionDiagnosticsSummary } from '@/features/matchday/matchdayUtils';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';

interface ProfileProps {
  onLogout: () => Promise<void> | void;
  setCurrentScreen?: (screen: string) => void;
}

const SYNC_STATUS_BADGES: Record<
  'unauthenticated' | 'loading' | 'authenticated' | 'error',
  { label: string; className: string }
> = {
  authenticated: {
    label: 'SYNCED WITH SPRING /users/me',
    className: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  },
  loading: {
    label: 'SYNCING SESSION',
    className: 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200',
  },
  error: {
    label: 'BACKEND SYNC UNAVAILABLE',
    className: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
  },
  unauthenticated: {
    label: 'UNAUTHENTICATED',
    className: 'border-white/15 bg-white/5 text-zinc-300',
  },
};

export default function Profile({ onLogout, setCurrentScreen }: ProfileProps) {
  const user = useAppStore((state) => state.user);
  const activeRole = useAppStore((state) => state.activeRole);
  const backendUser = useAppStore((state) => state.backendUser);
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const backendSyncError = useAppStore((state) => state.backendSyncError);

  const summary = buildSessionDiagnosticsSummary({
    user,
    activeRole,
    backendUser,
    backendRole,
    backendSyncStatus,
    backendSyncError,
  });

  const syncBadge = SYNC_STATUS_BADGES[summary.backendSyncStatus];

  return (
    <div className="max-w-[1360px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Header Banner */}
      <section className="sx-surface rounded-3xl p-6 md:p-8 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 flex items-center justify-center overflow-hidden shrink-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={summary.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserCircle2 className="w-8 h-8 text-cyan-300" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <StadiumXLogo variant="icon" size="xs" decorative />
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-300">
                  Identity &amp; Session Diagnostics
                </span>
                <span
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider',
                    syncBadge.className,
                  )}
                >
                  {syncBadge.label}
                </span>
              </div>
              <h1 className="font-headline font-black text-2xl md:text-4xl uppercase tracking-tight text-white">
                {summary.displayName}
              </h1>
              <p className="text-xs md:text-sm text-zinc-400 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-zinc-300">
                  <Mail className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                  {summary.email}
                </span>
                {summary.backendStatus && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-200">
                    Account Status: {summary.backendStatus}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {setCurrentScreen && (
              <>
                <button
                  type="button"
                  onClick={() => setCurrentScreen('tickets')}
                  className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 transition-colors"
                >
                  My Tickets
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentScreen('venues')}
                  className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 transition-colors"
                >
                  Venue Explorer
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                void onLogout();
              }}
              className="px-4 py-2.5 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-xs font-mono font-bold uppercase tracking-wider text-rose-100 transition-colors inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </section>

      {/* Authentication & Backend Error Alert */}
      {summary.backendSyncStatus === 'error' && (
        <div
          role="alert"
          className="sx-surface rounded-2xl p-5 border-rose-400/35 bg-rose-950/20 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-rose-200">
              Spring Boot Profile Sync Error
            </h2>
            <p className="text-xs text-rose-100/90 leading-relaxed">
              {summary.backendSyncError ||
                'Unable to synchronize authoritative profile from /api/v1/users/me.'}
            </p>
            <p className="font-mono text-[11px] text-zinc-400">
              Firebase sign-in session remains readable for non-privileged UI, while Spring Boot protected actions stay disabled until sync succeeds.
            </p>
          </div>
        </div>
      )}

      {/* Diagnostics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Firebase Identity Card */}
        <section className="sx-surface rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-5 h-5 text-cyan-300" aria-hidden="true" />
              <h2 className="font-headline font-bold text-base uppercase tracking-wide text-white">
                Firebase Authentication Session
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Client Auth Provider
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Display Name
              </dt>
              <dd className="mt-1 font-semibold text-white">{summary.displayName}</dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Email Address
              </dt>
              <dd className="mt-1 font-mono text-zinc-200 break-all">{summary.email}</dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 sm:col-span-2">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Firebase UID
              </dt>
              <dd className="mt-1 font-mono text-cyan-200 break-all">{summary.firebaseUid}</dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 sm:col-span-2">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                UI Session View Mode (Non-Authoritative)
              </dt>
              <dd className="mt-1 font-mono text-zinc-200 uppercase">{summary.uiRole}</dd>
            </div>
          </dl>
        </section>

        {/* Spring Boot /users/me Card */}
        <section className="sx-surface rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-300" aria-hidden="true" />
              <h2 className="font-headline font-bold text-base uppercase tracking-wide text-white">
                Spring Boot Authority (/api/v1/users/me)
              </h2>
            </div>
            {summary.backendSyncStatus === 'loading' ? (
              <RefreshCw className="w-4 h-4 text-cyan-300 animate-spin" aria-hidden="true" />
            ) : summary.backendSyncStatus === 'authenticated' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-300" aria-hidden="true" />
            )}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Authoritative Backend Role
              </dt>
              <dd className="mt-1 font-mono font-bold text-cyan-300">
                {summary.backendRole ?? 'Unavailable'}
              </dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Account Status
              </dt>
              <dd className="mt-1 font-mono text-white">
                {summary.backendStatus ?? 'Unavailable'}
              </dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Backend User ID
              </dt>
              <dd className="mt-1 font-mono text-zinc-200 break-all">
                {summary.backendUserId ?? 'Unavailable'}
              </dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
              <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                <Clock className="w-3 h-3" aria-hidden="true" /> Profile Created
              </dt>
              <dd className="mt-1 font-mono text-zinc-200">
                {summary.backendCreatedAt
                  ? new Date(summary.backendCreatedAt).toLocaleString()
                  : 'Unavailable'}
              </dd>
            </div>
          </dl>

          <div className="rounded-xl border border-white/10 bg-black/30 p-4 flex items-start gap-3">
            <Shield className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs text-zinc-300 leading-relaxed">{summary.roleAlignmentNote}</p>
          </div>
        </section>
      </div>

      {/* Security & Token Hygiene Notice */}
      <section className="sx-surface rounded-2xl p-5 flex items-start gap-3 border-white/10">
        <KeyRound className="w-5 h-5 text-cyan-300 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-white">
            Credential &amp; Token Protection
          </h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            StadiumX never prints Firebase ID tokens, OAuth bearer strings, or service-account credentials in Session Diagnostics. Bearer authorization headers are attached automatically inside <code className="font-mono text-cyan-300">springFetch()</code> during authenticated requests.
          </p>
        </div>
      </section>
    </div>
  );
}
