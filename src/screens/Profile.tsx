import { useState } from 'react';
import {
  AlertCircle,
  Box,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  Shield,
  ShieldCheck,
  Ticket as TicketIcon,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import { StadiumXLogo } from '@/components/StadiumXLogo';
import { buildSessionDiagnosticsSummary } from '@/features/matchday/matchdayUtils';
import { fetchCurrentSpringUserProfile } from '@/shared/lib/api';
import {
  Button,
  DataList,
  StatusBadge,
  SurfaceCard,
  type StatusTone,
} from '@/shared/components/ui';
import { useAppStore } from '@/shared/store/useAppStore';

interface ProfileProps {
  onLogout: () => Promise<void> | void;
  setCurrentScreen?: (screen: string) => void;
}

const SYNC_STATUS_META: Record<
  'unauthenticated' | 'loading' | 'authenticated' | 'error',
  { label: string; tone: StatusTone }
> = {
  authenticated: {
    label: 'SYNCED WITH SPRING /users/me',
    tone: 'success',
  },
  loading: {
    label: 'SYNCING SESSION',
    tone: 'info',
  },
  error: {
    label: 'BACKEND SYNC UNAVAILABLE',
    tone: 'error',
  },
  unauthenticated: {
    label: 'UNAUTHENTICATED',
    tone: 'neutral',
  },
};

export default function Profile({ onLogout, setCurrentScreen }: ProfileProps) {
  const user = useAppStore((state) => state.user);
  const activeRole = useAppStore((state) => state.activeRole);
  const backendUser = useAppStore((state) => state.backendUser);
  const backendRole = useAppStore((state) => state.backendRole);
  const backendSyncStatus = useAppStore((state) => state.backendSyncStatus);
  const backendSyncError = useAppStore((state) => state.backendSyncError);
  const setBackendUserLoading = useAppStore((state) => state.setBackendUserLoading);
  const setBackendUser = useAppStore((state) => state.setBackendUser);
  const setBackendSyncError = useAppStore((state) => state.setBackendSyncError);
  const [isRetryingSync, setIsRetryingSync] = useState(false);

  const handleRetrySpringSync = async () => {
    try {
      setIsRetryingSync(true);
      setBackendUserLoading();
      const profile = await fetchCurrentSpringUserProfile();
      setBackendUser(profile);
    } catch (err: unknown) {
      setBackendSyncError(
        err instanceof Error ? err.message : 'Unable to synchronize profile from /api/v1/users/me.',
      );
    } finally {
      setIsRetryingSync(false);
    }
  };

  const summary = buildSessionDiagnosticsSummary({
    user,
    activeRole,
    backendUser,
    backendRole,
    backendSyncStatus,
    backendSyncError,
  });

  const syncBadge = SYNC_STATUS_META[summary.backendSyncStatus];

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      {/* Header Banner */}
      <SurfaceCard tone="default" padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 flex items-center justify-center overflow-hidden shrink-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={summary.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserCircle2 className="w-8 h-8 text-[#34D399]" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <StadiumXLogo variant="icon" size="xs" decorative />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#34D399]">
                  Identity &amp; Session Diagnostics
                </span>
                <StatusBadge tone={syncBadge.tone}>{syncBadge.label}</StatusBadge>
              </div>
              <h1 className="font-headline font-bold text-2xl sm:text-4xl tracking-tight text-text-primary">
                {summary.displayName}
              </h1>
              <div className="text-xs sm:text-sm text-text-secondary flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-text-primary">
                  <Mail className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                  {summary.email}
                </span>
                {summary.backendStatus && (
                  <StatusBadge tone="neutral">
                    Account Status: {summary.backendStatus}
                  </StatusBadge>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {setCurrentScreen && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setCurrentScreen('tickets')}
                  leftIcon={<TicketIcon className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                >
                  My Tickets
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setCurrentScreen('venues')}
                  leftIcon={<Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                >
                  Venue Explorer
                </Button>
              </>
            )}
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                void onLogout();
              }}
              leftIcon={<LogOut className="w-4 h-4" aria-hidden="true" />}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </SurfaceCard>

      {/* Authentication & Backend Error Alert */}
      {summary.backendSyncStatus === 'error' && (
        <div
          role="alert"
          className="rounded-2xl p-5 border border-[#FF5D73]/40 bg-[#FF5D73]/10 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-[#FF5D73] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-headline text-sm font-bold text-[#FFD7DD]">
              Spring Boot Profile Sync Error
            </h2>
            <p className="text-xs text-text-primary leading-relaxed">
              {summary.backendSyncError ||
                'Unable to synchronize authoritative profile from /api/v1/users/me.'}
            </p>
            <p className="font-mono text-xs text-text-secondary">
              Firebase sign-in session remains active for standard fan views while backend-protected actions require sync.
            </p>
            <div className="pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={isRetryingSync}
                onClick={() => {
                  void handleRetrySpringSync();
                }}
                leftIcon={!isRetryingSync ? <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> : undefined}
              >
                {isRetryingSync ? 'Retrying Sync...' : 'Retry Spring /users/me Sync'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Diagnostics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SurfaceCard tone="default" padding="md" className="space-y-5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-5 h-5 text-[#34D399]" aria-hidden="true" />
              <h2 className="font-headline font-bold text-base text-text-primary">
                Firebase Authentication Session
              </h2>
            </div>
            <StatusBadge tone="neutral">Client Auth Provider</StatusBadge>
          </div>

          <DataList
            columns={2}
            items={[
              { id: 'name', label: 'Display Name', value: summary.displayName },
              {
                id: 'email',
                label: 'Email Address',
                value: <span className="font-mono text-xs">{summary.email}</span>,
              },
              {
                id: 'uid',
                label: 'Firebase UID',
                value: <span className="font-mono text-xs text-[#6EE7B7]">{summary.firebaseUid}</span>,
              },
              {
                id: 'ui-role',
                label: 'UI Session View Mode',
                value: <span className="font-mono uppercase">{summary.uiRole}</span>,
              },
            ]}
          />
        </SurfaceCard>

        <SurfaceCard tone="default" padding="md" className="space-y-5">
          <div className="flex items-center justify-between border-b border-[rgba(130,144,168,0.16)] pb-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#16C784]" aria-hidden="true" />
              <h2 className="font-headline font-bold text-base text-text-primary">
                Spring Boot Authority (/api/v1/users/me)
              </h2>
            </div>
            {summary.backendSyncStatus === 'loading' ? (
              <RefreshCw className="w-4 h-4 text-[#34D399] animate-spin" aria-hidden="true" />
            ) : summary.backendSyncStatus === 'authenticated' ? (
              <CheckCircle2 className="w-4 h-4 text-[#16C784]" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#FFB547]" aria-hidden="true" />
            )}
          </div>

          <DataList
            columns={2}
            items={[
              {
                id: 'role',
                label: 'Authoritative Backend Role',
                value: (
                  <span className="font-mono text-[#34D399]">
                    {summary.backendRole ?? 'Unavailable'}
                  </span>
                ),
              },
              {
                id: 'status',
                label: 'Account Status',
                value: (
                  <span className="font-mono">
                    {summary.backendStatus ?? 'Unavailable'}
                  </span>
                ),
              },
              {
                id: 'id',
                label: 'Backend User ID',
                value: (
                  <span className="font-mono text-xs">
                    {summary.backendUserId ?? 'Unavailable'}
                  </span>
                ),
              },
              {
                id: 'created',
                label: 'Profile Created',
                value: (
                  <span className="font-mono text-xs">
                    {summary.backendCreatedAt
                      ? new Date(summary.backendCreatedAt).toLocaleString()
                      : 'Unavailable'}
                  </span>
                ),
              },
            ]}
          />

          <div className="rounded-xl border border-white/[0.08] bg-surface-primary/80 p-4 flex items-start gap-3">
            <Shield className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs text-text-secondary leading-relaxed">
              {summary.roleAlignmentNote}
            </p>
          </div>
        </SurfaceCard>
      </div>

      {/* Security & Token Hygiene Notice */}
      <SurfaceCard tone="default" padding="sm" className="flex items-start gap-3">
        <KeyRound className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h3 className="font-headline text-xs font-bold uppercase tracking-wider text-text-primary">
            Credential &amp; Token Protection
          </h3>
          <p className="text-xs text-text-secondary leading-relaxed">
            StadiumX never prints Firebase ID tokens, OAuth bearer strings, or service-account credentials in Session Diagnostics. Bearer authorization headers are attached automatically inside <code className="font-mono text-[#34D399]">springFetch()</code> during authenticated requests.
          </p>
        </div>
      </SurfaceCard>
    </div>
  );
}
