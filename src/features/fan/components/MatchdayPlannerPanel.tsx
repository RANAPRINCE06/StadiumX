import { useState } from 'react';
import {
  Box,
  CalendarClock,
  CheckSquare,
  Plus,
  Square,
} from 'lucide-react';
import type { MatchdayPlanDto } from '../fanTypes';
import type { MatchSummaryDto } from '@/features/matches/matchApi';
import type { CustomerTicketDto } from '@/features/tickets/ticketWalletApi';
import { FanProvenanceBadge } from './FanProvenanceBadge';
import {
  Button,
  EmptyState,
  FormField,
  SectionHeader,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';

interface MatchdayPlannerPanelProps {
  stadiumId: string | null;
  plan: MatchdayPlanDto | null;
  matches: MatchSummaryDto[];
  tickets: CustomerTicketDto[];
  defaultAccessible: boolean;
  onSavePlan: (payload: {
    stadiumId: string;
    matchId?: string | null;
    ticketId?: string | null;
    planTitle?: string;
    accessibleRoutePreferred?: boolean;
    notes?: string;
  }) => Promise<unknown>;
  onToggleItem: (planId: string, itemId: string, completed: boolean) => Promise<unknown>;
  onAddItem: (planId: string, label: string, category: string) => Promise<unknown>;
  onOpen3DTwin: (focus?: { gateCode?: string | null; sectionCode?: string | null; seatCode?: string | null }) => void;
}

export function MatchdayPlannerPanel({
  stadiumId,
  plan,
  matches,
  tickets,
  defaultAccessible,
  onSavePlan,
  onToggleItem,
  onAddItem,
  onOpen3DTwin,
}: MatchdayPlannerPanelProps) {
  const [title, setTitle] = useState(plan?.planTitle ?? '');
  const [matchId, setMatchId] = useState(plan?.matchId ?? matches[0]?.id ?? '');
  const [ticketId, setTicketId] = useState(plan?.ticketId ?? tickets[0]?.id ?? '');
  const [accessible, setAccessible] = useState(plan?.accessibleRoutePreferred ?? defaultAccessible);
  const [notes, setNotes] = useState(plan?.notes ?? '');
  const [newItemLabel, setNewItemLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!stadiumId) {
    return (
      <EmptyState
        icon={<CalendarClock className="w-5 h-5" aria-hidden="true" />}
        title="Select a Stadium First"
        description="Choose a venue above to create your personalized matchday itinerary and checklist."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <SurfaceCard padding="md" className="lg:col-span-5 space-y-4">
        <SectionHeader eyebrow="Itinerary Builder" title="Create or Update Plan" />
        <div className="space-y-3">
          <FormField id="planner-title" label="Plan Title">
            <input
              id="planner-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Ahmedabad Matchday Itinerary"
              className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
            />
          </FormField>

          <FormField id="planner-match" label="Linked Match">
            <select
              id="planner-match"
              value={matchId}
              onChange={(e) => setMatchId(e.target.value)}
              className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
            >
              <option value="">No specific match selected</option>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="planner-ticket" label="Linked Ticket (Wallet)">
            <select
              id="planner-ticket"
              value={ticketId}
              onChange={(e) => setTicketId(e.target.value)}
              className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
            >
              <option value="">No ticket linked</option>
              {tickets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.ticketCode} — {t.sectionLabel ?? 'Section TBA'}
                </option>
              ))}
            </select>
          </FormField>

          <label className="flex items-center gap-2 text-xs text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={accessible}
              onChange={(e) => setAccessible(e.target.checked)}
              className="accent-[#10B981]"
            />
            Prefer wheelchair-accessible &amp; step-free routes
          </label>

          <FormField id="planner-notes" label="Personal Notes">
            <textarea
              id="planner-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Entry notes, parking bay, or group meeting reminders..."
              className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
            />
          </FormField>

          <Button
            variant="primary"
            fullWidth
            loading={saving}
            onClick={() => {
              setSaving(true);
              setFeedback(null);
              void onSavePlan({
                stadiumId,
                matchId: matchId || null,
                ticketId: ticketId || null,
                planTitle: title || undefined,
                accessibleRoutePreferred: accessible,
                notes: notes || undefined,
              })
                .then(() => setFeedback('Matchday plan saved cleanly.'))
                .catch((e: Error) => setFeedback(e.message))
                .finally(() => setSaving(false));
            }}
          >
            Save Matchday Plan
          </Button>
          {feedback && <StatusBanner tone="info" title="Planner" message={feedback} />}
        </div>
      </SurfaceCard>

      <div className="lg:col-span-7 space-y-5">
        {!plan ? (
          <EmptyState
            icon={<CalendarClock className="w-5 h-5" aria-hidden="true" />}
            title="No Saved Plan Yet"
            description="Save a matchday plan on the left to unlock your personalized checklist, arrival timeline, and gate context."
          />
        ) : (
          <>
            <SurfaceCard padding="md" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline font-bold text-base text-text-primary">{plan.planTitle}</h3>
                  <p className="text-xs text-text-secondary">{plan.walkingEstimateNote}</p>
                </div>
                <FanProvenanceBadge origin={plan.provenanceStatus} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5">
                  <span className="text-text-secondary block">Entry Gate</span>
                  <span className="font-mono font-semibold text-text-primary">
                    {plan.recommendedGateCode ?? 'Not Mapped'}
                  </span>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5">
                  <span className="text-text-secondary block">Section / Seat</span>
                  <span className="font-mono font-semibold text-text-primary">
                    {plan.mappedSectionCode ?? 'TBA'} / {plan.mappedSeatLabel ?? 'TBA'}
                  </span>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5">
                  <span className="text-text-secondary block">Route Mode</span>
                  <span className="font-semibold text-text-primary">
                    {plan.accessibleRoutePreferred ? 'Step-Free Preferred' : 'Standard'}
                  </span>
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                onClick={() =>
                  onOpen3DTwin({
                    gateCode: plan.recommendedGateCode,
                    sectionCode: plan.mappedSectionCode,
                    seatCode: plan.mappedSeatLabel,
                  })
                }
              >
                Open Gate &amp; Seat in 3D Twin
              </Button>
            </SurfaceCard>

            <SurfaceCard padding="md" className="space-y-3">
              <SectionHeader eyebrow="Checklist" title="Matchday Readiness Checklist" />
              <div className="space-y-2">
                {plan.checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void onToggleItem(plan.id, item.id, !item.completed)}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3 py-2.5 flex items-center justify-between gap-2 text-left text-xs hover:border-[#10B981]/40 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-text-primary">
                      {item.completed ? (
                        <CheckSquare className="w-4 h-4 text-[#10B981] shrink-0" aria-hidden="true" />
                      ) : (
                        <Square className="w-4 h-4 text-text-secondary shrink-0" aria-hidden="true" />
                      )}
                      <span className={item.completed ? 'line-through text-text-secondary' : ''}>
                        {item.label}
                      </span>
                    </span>
                    <StatusBadge tone="neutral">{item.category}</StatusBadge>
                  </button>
                ))}
              </div>

              <div className="flex gap-2 pt-2 border-t border-white/[0.08]">
                <input
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  placeholder="Add custom checklist item..."
                  className="flex-1 rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                  onClick={() => {
                    if (!newItemLabel.trim()) return;
                    void onAddItem(plan.id, newItemLabel.trim(), 'PREPARATION').then(() =>
                      setNewItemLabel(''),
                    );
                  }}
                >
                  Add
                </Button>
              </div>
            </SurfaceCard>

            {plan.timeline.length > 0 && (
              <SurfaceCard padding="md" className="space-y-3">
                <SectionHeader eyebrow="Timeline" title="Matchday Schedule" />
                <div className="space-y-2">
                  {plan.timeline.map((t) => (
                    <div key={t.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-text-primary">{t.title}</p>
                        <p className="text-text-secondary">{t.detail}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-text-secondary">
                          {new Date(t.timestamp).toLocaleString()}
                        </span>
                        <FanProvenanceBadge origin={t.dataOrigin} />
                      </div>
                    </div>
                  ))}
                </div>
              </SurfaceCard>
            )}
          </>
        )}
      </div>
    </div>
  );
}
