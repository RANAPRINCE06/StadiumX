import { useState } from 'react';
import {
  Box,
  Copy,
  KeyRound,
  LogOut,
  MapPin,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  CreatedGroupInvitationDto,
  GroupDetailDto,
  GroupMeetingPointDto,
  GroupSummaryDto,
} from '../fanTypes';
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

interface GroupCoordinationPanelProps {
  stadiumId: string | null;
  groups: GroupSummaryDto[];
  activeGroup: GroupDetailDto | null;
  tickets: CustomerTicketDto[];
  onSelectGroup: (groupId: string) => void;
  onCreateGroup: (payload: { stadiumId: string; name: string; meetingPointLabel?: string }) => Promise<GroupDetailDto>;
  onCreateInvite: (groupId: string) => Promise<CreatedGroupInvitationDto>;
  onRevokeInvite: (groupId: string, invitationId: string) => Promise<unknown>;
  onJoinByToken: (token: string) => Promise<GroupDetailDto>;
  onLeaveGroup: (groupId: string) => Promise<unknown>;
  onToggleSeatSharing: (groupId: string, share: boolean, ticketId?: string | null) => Promise<unknown>;
  onUpdateMeetingPoint: (groupId: string, label: string, zone?: string) => Promise<unknown>;
  onPostUpdate: (groupId: string, message: string) => Promise<unknown>;
  onInspectMeetingPointIn3D?: (mp: GroupMeetingPointDto) => void;
}

export function GroupCoordinationPanel({
  stadiumId,
  groups,
  activeGroup,
  tickets,
  onSelectGroup,
  onCreateGroup,
  onCreateInvite,
  onRevokeInvite,
  onJoinByToken,
  onLeaveGroup,
  onToggleSeatSharing,
  onUpdateMeetingPoint,
  onPostUpdate,
  onInspectMeetingPointIn3D,
}: GroupCoordinationPanelProps) {
  const [groupName, setGroupName] = useState('');
  const [meetingLabel, setMeetingLabel] = useState('');
  const [joinToken, setJoinToken] = useState('');
  const [createdInvite, setCreatedInvite] = useState<CreatedGroupInvitationDto | null>(null);
  const [updateMsg, setUpdateMsg] = useState('');
  const [newMpLabel, setNewMpLabel] = useState('');
  const [newMpZone, setNewMpZone] = useState('');
  const [shareTicketId, setShareTicketId] = useState(tickets[0]?.id ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <StatusBanner
        tone="info"
        title="Privacy & Security Guarantee"
        message="Invitation tokens are hashed with SHA-256 server-side and shown only once. Seat locations are shared strictly by explicit opt-in with authorized group members — ticket QR credentials and payment secrets are never exposed."
      />

      {feedback && <StatusBanner tone="info" title="Group Notice" message={feedback} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Create, Join & Group List */}
        <div className="lg:col-span-4 space-y-4">
          <SurfaceCard padding="md" className="space-y-3">
            <SectionHeader eyebrow="Create Crew" title="New Matchday Group" />
            <FormField id="grp-name" label="Group Name">
              <input
                id="grp-name"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g., Motera Friends Crew"
                className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
              />
            </FormField>
            <FormField id="grp-mp" label="Initial Meeting Point (optional)">
              <input
                id="grp-mp"
                value={meetingLabel}
                onChange={(e) => setMeetingLabel(e.target.value)}
                placeholder="e.g., Gate 2 North Plaza"
                className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
              />
            </FormField>
            <Button
              variant="primary"
              fullWidth
              disabled={!stadiumId || !groupName.trim()}
              leftIcon={<Users className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={() => {
                if (!stadiumId) return;
                void onCreateGroup({
                  stadiumId,
                  name: groupName.trim(),
                  meetingPointLabel: meetingLabel.trim() || undefined,
                })
                  .then((detail) => {
                    setGroupName('');
                    setMeetingLabel('');
                    onSelectGroup(detail.summary.id);
                    setFeedback(`Created group '${detail.summary.name}'.`);
                  })
                  .catch((e: Error) => setFeedback(e.message));
              }}
            >
              Create Group
            </Button>
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-3">
            <SectionHeader eyebrow="Join via Token" title="Accept Invitation" />
            <input
              aria-label="Invitation token"
              value={joinToken}
              onChange={(e) => setJoinToken(e.target.value)}
              placeholder="Paste secure invite token..."
              className="w-full rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs font-mono text-text-primary"
            />
            <Button
              variant="secondary"
              fullWidth
              disabled={joinToken.trim().length < 16}
              leftIcon={<UserPlus className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
              onClick={() => {
                void onJoinByToken(joinToken.trim())
                  .then((detail) => {
                    setJoinToken('');
                    onSelectGroup(detail.summary.id);
                    setFeedback(`Joined '${detail.summary.name}'.`);
                  })
                  .catch((e: Error) => setFeedback(e.message));
              }}
            >
              Join Group
            </Button>
          </SurfaceCard>

          <SurfaceCard padding="md" className="space-y-2.5">
            <SectionHeader eyebrow="Your Groups" title={`Active (${groups.length})`} />
            {groups.length === 0 ? (
              <p className="text-xs text-text-secondary">You have not joined any groups yet.</p>
            ) : (
              groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSelectGroup(g.id)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition-colors cursor-pointer ${
                    activeGroup?.summary.id === g.id
                      ? 'border-[#10B981] bg-[#10B981]/12'
                      : 'border-white/[0.08] bg-[#0B0E14] hover:border-white/[0.2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary truncate">{g.name}</span>
                    <StatusBadge tone="neutral">{g.activeMemberCount}</StatusBadge>
                  </div>
                  <p className="text-text-secondary mt-0.5 truncate">
                    {g.meetingPoint ? g.meetingPoint.label : 'No meeting point set'}
                  </p>
                </button>
              ))
            )}
          </SurfaceCard>
        </div>

        {/* Right: Active Group Detail */}
        <div className="lg:col-span-8 space-y-4">
          {!activeGroup ? (
            <EmptyState
              icon={<ShieldCheck className="w-5 h-5" aria-hidden="true" />}
              title="Select a Matchday Group"
              description="Choose a group on the left to manage members, opt-in seat sharing, invitations, meeting points, and audit history."
            />
          ) : (
            <>
              <SurfaceCard padding="md" className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-headline font-bold text-lg text-text-primary">
                      {activeGroup.summary.name}
                    </h3>
                    <p className="text-xs text-text-secondary">
                      {activeGroup.summary.activeMemberCount} active member(s) •{' '}
                      {activeGroup.summary.currentUserIsOwner ? 'You are Owner' : 'Member'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeGroup.summary.meetingPoint && onInspectMeetingPointIn3D && (
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Box className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />}
                        onClick={() => onInspectMeetingPointIn3D(activeGroup.summary.meetingPoint!)}
                      >
                        Show in 3D
                      </Button>
                    )}
                    {!activeGroup.summary.currentUserIsOwner && (
                      <Button
                        variant="danger"
                        size="sm"
                        leftIcon={<LogOut className="w-3.5 h-3.5" aria-hidden="true" />}
                        onClick={() =>
                          void onLeaveGroup(activeGroup.summary.id).then(() =>
                            setFeedback('Left group and revoked seat sharing.'),
                          )
                        }
                      >
                        Leave Group
                      </Button>
                    )}
                  </div>
                </div>

                {/* Meeting Point */}
                <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                      <MapPin className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      Meeting Point: {activeGroup.summary.meetingPoint?.label ?? 'Not set'}
                    </span>
                    <FanProvenanceBadge
                      origin={activeGroup.summary.meetingPoint?.provenanceStatus ?? 'UNAVAILABLE_DATA'}
                    />
                  </div>
                  {activeGroup.summary.currentUserIsOwner && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        value={newMpLabel}
                        onChange={(e) => setNewMpLabel(e.target.value)}
                        placeholder="New meeting point label"
                        className="flex-1 min-w-[160px] rounded-xl bg-[#07090D] border border-white/[0.12] px-3 py-1.5 text-xs text-text-primary"
                      />
                      <input
                        value={newMpZone}
                        onChange={(e) => setNewMpZone(e.target.value)}
                        placeholder="Zone (opt.)"
                        className="w-32 rounded-xl bg-[#07090D] border border-white/[0.12] px-3 py-1.5 text-xs font-mono text-text-primary"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          if (!newMpLabel.trim()) return;
                          void onUpdateMeetingPoint(
                            activeGroup.summary.id,
                            newMpLabel.trim(),
                            newMpZone.trim() || undefined,
                          ).then(() => {
                            setNewMpLabel('');
                            setNewMpZone('');
                            setFeedback('Meeting point updated and members notified in-app.');
                          });
                        }}
                      >
                        Update
                      </Button>
                    </div>
                  )}
                </div>

                {/* Members & Opt-in Seat Sharing */}
                <div className="space-y-2">
                  <h4 className="font-mono text-[11px] uppercase tracking-wider text-text-secondary">
                    Members (Opt-In Seat Sharing Only)
                  </h4>
                  <div className="space-y-2">
                    {activeGroup.members.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-text-primary">{m.displayName}</span>{' '}
                          <StatusBadge tone={m.memberRole === 'OWNER' ? 'info' : 'neutral'}>
                            {m.memberRole}
                          </StatusBadge>
                        </div>
                        {m.shareSeatLocation ? (
                          <div className="flex items-center gap-2 font-mono text-[11px] text-[#A7F3D0]">
                            <span>
                              {m.sharedSectionCode ?? 'Sec'} • {m.sharedSeatLabel ?? 'Seat'}
                            </span>
                            <FanProvenanceBadge origin={m.seatProvenance} />
                          </div>
                        ) : (
                          <span className="text-[11px] text-text-secondary">Seat hidden (private)</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {tickets.length > 0 && (
                      <select
                        aria-label="Ticket to share seat label from"
                        value={shareTicketId}
                        onChange={(e) => setShareTicketId(e.target.value)}
                        className="rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-1.5 text-xs text-text-primary"
                      >
                        {tickets.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.ticketCode} ({t.seatLabel ?? 'TBA'})
                          </option>
                        ))}
                      </select>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const next = !activeGroup.summary.currentUserSharingSeat;
                        void onToggleSeatSharing(
                          activeGroup.summary.id,
                          next,
                          next ? shareTicketId || null : null,
                        )
                          .then(() =>
                            setFeedback(
                              next
                                ? 'Seat label shared with authorized group members (QR secret never exposed).'
                                : 'Seat-location sharing disabled.',
                            ),
                          )
                          .catch((e: Error) => setFeedback(e.message));
                      }}
                    >
                      {activeGroup.summary.currentUserSharingSeat
                        ? 'Stop Sharing My Seat'
                        : 'Share My Seat Label'}
                    </Button>
                  </div>
                </div>
              </SurfaceCard>

              {/* Owner Invitations */}
              {activeGroup.summary.currentUserIsOwner && (
                <SurfaceCard padding="md" className="space-y-3">
                  <SectionHeader
                    eyebrow="Secure Tokens"
                    title="Group Invitations"
                    actions={
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
                        onClick={() =>
                          void onCreateInvite(activeGroup.summary.id)
                            .then((inv) => {
                              setCreatedInvite(inv);
                              setFeedback('One-time invite token generated. Copy it now — it will not be shown again.');
                            })
                            .catch((e: Error) => setFeedback(e.message))
                        }
                      >
                        Generate Token
                      </Button>
                    }
                  />

                  {createdInvite && (
                    <div className="rounded-xl border border-[#10B981]/45 bg-[#10B981]/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <code className="font-mono text-[#A7F3D0] break-all">
                        {createdInvite.rawInviteToken}
                      </code>
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                        onClick={() => {
                          void navigator.clipboard?.writeText(createdInvite.rawInviteToken);
                          setFeedback('Copied invite token to clipboard.');
                        }}
                      >
                        Copy
                      </Button>
                    </div>
                  )}

                  {activeGroup.invitations.length === 0 ? (
                    <p className="text-xs text-text-secondary">No invitations generated yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {activeGroup.invitations.map((inv) => (
                        <div key={inv.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                          <span>
                            {inv.tokenPrefix}… • {inv.useCount}/{inv.maxUses} uses • {inv.status}
                          </span>
                          {inv.status === 'ACTIVE' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                void onRevokeInvite(activeGroup.summary.id, inv.id).then(() =>
                                  setFeedback(`Revoked invite ${inv.tokenPrefix}….`),
                                )
                              }
                            >
                              Revoke
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </SurfaceCard>
              )}

              {/* Updates Feed */}
              <SurfaceCard padding="md" className="space-y-3">
                <SectionHeader eyebrow="Coordination Feed" title="Group Updates" />
                <div className="flex gap-2">
                  <input
                    value={updateMsg}
                    onChange={(e) => setUpdateMsg(e.target.value)}
                    placeholder="Post an arrival or coordination update..."
                    className="flex-1 rounded-xl bg-[#0B0E14] border border-white/[0.12] px-3 py-2 text-xs text-text-primary"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Send className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => {
                      if (!updateMsg.trim()) return;
                      void onPostUpdate(activeGroup.summary.id, updateMsg.trim()).then(() => {
                        setUpdateMsg('');
                      });
                    }}
                  >
                    Post
                  </Button>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {activeGroup.updates.map((u) => (
                    <div key={u.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-text-primary">{u.authorDisplayName}</span>
                        <span className="font-mono text-[10px] text-text-secondary">
                          {new Date(u.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-text-secondary mt-0.5">{u.message}</p>
                    </div>
                  ))}
                </div>
              </SurfaceCard>

              {/* Audit Trail (Owner Only) */}
              {activeGroup.summary.currentUserIsOwner && activeGroup.recentAuditLogs.length > 0 && (
                <SurfaceCard padding="md" className="space-y-2">
                  <SectionHeader eyebrow="Security Trail" title="Group Audit History" />
                  <div className="space-y-1.5 max-h-40 overflow-y-auto font-mono text-[11px] text-text-secondary">
                    {activeGroup.recentAuditLogs.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 border-b border-white/[0.05] pb-1">
                        <span>
                          <strong className="text-text-primary">{a.actionType}</strong> — {a.summary}
                        </span>
                        <span className="shrink-0">{new Date(a.createdAt).toLocaleTimeString()}</span>
                      </div>
                    ))}
                  </div>
                </SurfaceCard>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
