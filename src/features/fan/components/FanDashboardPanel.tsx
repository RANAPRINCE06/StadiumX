import {
  Bell,
  Box,
  Calendar,
  CheckCircle2,
  Compass,
  MapPin,
  Sparkles,
  Ticket as TicketIcon,
  Users,
} from 'lucide-react';
import type { FanDashboardDto } from '../fanTypes';
import { FanProvenanceBadge } from './FanProvenanceBadge';
import {
  Button,
  EmptyState,
  SectionHeader,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';

interface FanDashboardPanelProps {
  dashboard: FanDashboardDto;
  onNavigateTab: (tab: string) => void;
  onOpen3DTwin: (focus?: { gateCode?: string | null; sectionCode?: string | null; seatCode?: string | null }) => void;
  onOpenScreen: (screen: string) => void;
}

export function FanDashboardPanel({
  dashboard,
  onNavigateTab,
  onOpen3DTwin,
  onOpenScreen,
}: FanDashboardPanelProps) {
  const completedCount = dashboard.activePlan?.checklist.filter((i) => i.completed).length ?? 0;
  const totalChecklist = dashboard.activePlan?.checklist.length ?? 0;

  return (
    <div className="space-y-5">
      <StatusBanner
        tone={dashboard.preferences.consentPersonalization ? 'info' : 'warning'}
        title="Transparent Personalization Notice"
        message={dashboard.personalizationNotice}
      />

      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <SurfaceCard padding="md" className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" /> Matches
          </p>
          <p className="font-headline font-bold text-xl text-text-primary">
            {dashboard.upcomingAndActiveMatches.length}
          </p>
          <p className="text-[11px] text-text-secondary">Upcoming &amp; active fixtures</p>
        </SurfaceCard>
        <SurfaceCard padding="md" className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
            <TicketIcon className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" /> Linked Tickets
          </p>
          <p className="font-headline font-bold text-xl text-text-primary">
            {dashboard.linkedTickets.length}
          </p>
          <p className="text-[11px] text-text-secondary">From authenticated wallet</p>
        </SurfaceCard>
        <SurfaceCard padding="md" className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" /> Checklist
          </p>
          <p className="font-headline font-bold text-xl text-text-primary">
            {totalChecklist > 0 ? `${completedCount} / ${totalChecklist}` : 'No Plan'}
          </p>
          <p className="text-[11px] text-text-secondary">Matchday readiness tasks</p>
        </SurfaceCard>
        <SurfaceCard padding="md" className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" /> Groups &amp; Alerts
          </p>
          <p className="font-headline font-bold text-xl text-text-primary">
            {dashboard.groups.length} / {dashboard.notifications.unreadCount} unread
          </p>
          <p className="text-[11px] text-text-secondary">Active crews &amp; notifications</p>
        </SurfaceCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Matches, Tickets & Timeline */}
        <div className="lg:col-span-7 space-y-5">
          <SurfaceCard padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="Live Schedule"
              title="Upcoming & Active Matches"
              actions={
                <Button variant="secondary" size="sm" onClick={() => onOpenScreen('events')}>
                  Browse Events
                </Button>
              }
            />
            {dashboard.upcomingAndActiveMatches.length === 0 ? (
              <EmptyState
                icon={<Calendar className="w-5 h-5" aria-hidden="true" />}
                title="No Upcoming Matches Returned"
                description="StadiumX never fabricates fixture schedules. Check Match Center once fixtures are published."
              />
            ) : (
              <div className="space-y-2.5">
                {dashboard.upcomingAndActiveMatches.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-headline font-semibold text-sm text-text-primary truncate">{m.title}</p>
                      <p className="text-xs text-text-secondary">
                        {m.venueName} • {new Date(m.scheduledStartAt).toLocaleString()}
                      </p>
                    </div>
                    <StatusBadge tone={m.matchStatus === 'LIVE' ? 'success' : 'info'}>
                      {m.matchStatus}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="Ticket Wallet"
              title="Linked Tickets & Entry Context"
              actions={
                <Button variant="secondary" size="sm" onClick={() => onOpenScreen('tickets')}>
                  Open Wallet
                </Button>
              }
            />
            {dashboard.linkedTickets.length === 0 ? (
              <EmptyState
                icon={<TicketIcon className="w-5 h-5" aria-hidden="true" />}
                title="No Persisted Tickets Found"
                description="Tickets linked to your authenticated StadiumX account will appear here with gate & 3D seat links."
              />
            ) : (
              <div className="space-y-2.5">
                {dashboard.linkedTickets.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-headline font-semibold text-sm text-text-primary truncate">{t.eventTitle}</p>
                      <p className="font-mono text-[11px] text-text-secondary">
                        {t.ticketCode} • {t.sectionLabel ?? 'Section TBA'} • {t.seatLabel ?? 'Seat TBA'} • Gate{' '}
                        {t.recommendedGateCode ?? t.gateCode ?? 'TBA'}
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Box className="w-3.5 h-3.5" aria-hidden="true" />}
                      onClick={() =>
                        onOpen3DTwin({
                          gateCode: t.recommendedGateCode ?? t.gateCode,
                          sectionCode: t.sectionCode ?? t.sectionLabel,
                          seatCode: t.seatLabel,
                        })
                      }
                    >
                      View in 3D
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="Recent Routes"
              title="Recent Navigation Activity"
              actions={
                <Button variant="secondary" size="sm" onClick={() => onOpenScreen('nav')}>
                  Open Navigation
                </Button>
              }
            />
            {dashboard.recentNavigation.length === 0 ? (
              <p className="text-xs text-text-secondary">No recent routes recorded for this venue.</p>
            ) : (
              <div className="space-y-2">
                {dashboard.recentNavigation.slice(0, 4).map((n) => (
                  <div key={n.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-text-primary">
                      <Compass className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      {n.originLabel} → {n.destinationLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      {n.accessibleRoute && <StatusBadge tone="info">Step-Free</StatusBadge>}
                      <FanProvenanceBadge origin={n.dataOrigin} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>

        {/* Right: Recommendations, Facilities, Announcements & Groups */}
        <div className="lg:col-span-5 space-y-5">
          <SurfaceCard padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="Explainable Rules"
              title="Personalized Suggestions"
              actions={
                <Button variant="secondary" size="sm" onClick={() => onNavigateTab('recommendations')}>
                  View All
                </Button>
              }
            />
            <div className="space-y-2.5">
              {dashboard.recommendations.slice(0, 3).map((r) => (
                <div key={r.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                      <Sparkles className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" /> {r.title}
                    </span>
                    <FanProvenanceBadge origin={r.dataOrigin} />
                  </div>
                  <p className="text-xs text-text-secondary">{r.whyThisAppears}</p>
                </div>
              ))}
            </div>
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="Coordination"
              title="Matchday Groups"
              actions={
                <Button variant="secondary" size="sm" onClick={() => onNavigateTab('groups')}>
                  Manage
                </Button>
              }
            />
            {dashboard.groups.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No active matchday groups yet. Create one to coordinate meeting points with opt-in seat sharing.
              </p>
            ) : (
              <div className="space-y-2">
                {dashboard.groups.slice(0, 3).map((g) => (
                  <div key={g.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-text-primary">{g.name}</span>
                      <StatusBadge tone="neutral">{g.activeMemberCount} members</StatusBadge>
                    </div>
                    {g.meetingPoint && (
                      <p className="text-text-secondary inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                        {g.meetingPoint.label}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="Venue Services"
              title="Recommended Facilities"
              actions={
                <Button variant="secondary" size="sm" onClick={() => onNavigateTab('facilities')}>
                  Explore
                </Button>
              }
            />
            {dashboard.recommendedFacilities.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No verified stadium facilities published yet for this venue.
              </p>
            ) : (
              <div className="space-y-2">
                {dashboard.recommendedFacilities.slice(0, 3).map((f) => (
                  <div key={f.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-text-primary truncate">{f.name}</p>
                      <p className="text-text-secondary">{f.category.replace(/_/g, ' ')}</p>
                    </div>
                    <FanProvenanceBadge origin={f.dataOrigin} />
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          {dashboard.announcements.length > 0 && (
            <SurfaceCard padding="md" className="space-y-2.5">
              <SectionHeader eyebrow="Official Notices" title="Matchday Announcements" />
              {dashboard.announcements.slice(0, 2).map((a) => (
                <div key={a.id} className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/8 p-3 text-xs space-y-1">
                  <p className="font-semibold text-text-primary inline-flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" /> {a.title}
                  </p>
                  <p className="text-text-secondary">{a.message}</p>
                </div>
              ))}
            </SurfaceCard>
          )}
        </div>
      </div>
    </div>
  );
}
