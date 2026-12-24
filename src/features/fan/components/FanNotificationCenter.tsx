import { Bell, CheckCheck, Wifi, WifiOff } from 'lucide-react';
import type { FanStreamState } from '../fanApi';
import type { NotificationPageDto } from '../fanTypes';
import { FanProvenanceBadge } from './FanProvenanceBadge';
import {
  Button,
  EmptyState,
  StatusBadge,
  StatusBanner,
  SurfaceCard,
} from '@/shared/components/ui';

interface FanNotificationCenterProps {
  page: NotificationPageDto | null;
  unreadOnly: boolean;
  streamState: FanStreamState;
  onUnreadOnlyChange: (v: boolean) => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
}

export function FanNotificationCenter({
  page,
  unreadOnly,
  streamState,
  onUnreadOnlyChange,
  onMarkRead,
  onMarkAllRead,
}: FanNotificationCenterProps) {
  const items = page?.items ?? [];

  return (
    <div className="space-y-4">
      <StatusBanner
        tone="info"
        title="In-App Notification Delivery Only"
        message={
          page?.deliveryModeNote ??
          'In-app notifications active (SSE + 20s polling fallback). Real SMS, email, and push notifications are disabled until external providers are configured.'
        }
      />

      <SurfaceCard padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            tone={streamState === 'connected' ? 'success' : 'warning'}
            icon={
              streamState === 'connected' ? (
                <Wifi className="w-3 h-3" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3 h-3" aria-hidden="true" />
              )
            }
          >
            {streamState === 'connected' ? 'SSE Live' : 'Polling Fallback'}
          </StatusBadge>
          <StatusBadge tone="neutral">Unread: {page?.unreadCount ?? 0}</StatusBadge>
          <label className="inline-flex items-center gap-1.5 text-xs text-text-primary cursor-pointer ml-2">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => onUnreadOnlyChange(e.target.checked)}
              className="accent-[#10B981]"
            />
            Unread only
          </label>
        </div>

        <Button
          variant="secondary"
          size="sm"
          disabled={!page || page.unreadCount === 0}
          leftIcon={<CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />}
          onClick={onMarkAllRead}
        >
          Mark All Read
        </Button>
      </SurfaceCard>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-5 h-5" aria-hidden="true" />}
          title={unreadOnly ? 'No Unread Notifications' : 'Notification Inbox Empty'}
          description="Matchday reminders, group meeting-point changes, and official announcements will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <SurfaceCard
              key={n.id}
              padding="sm"
              className={n.read ? 'opacity-75' : 'border-[#10B981]/35 bg-[#10B981]/6'}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={n.severity === 'CRITICAL' ? 'error' : n.severity === 'WARNING' ? 'warning' : 'info'}>
                      {n.category.replace(/_/g, ' ')}
                    </StatusBadge>
                    <FanProvenanceBadge origin={n.dataOrigin} />
                    {!n.read && <StatusBadge tone="success">NEW</StatusBadge>}
                  </div>
                  <h4 className="font-headline font-semibold text-sm text-text-primary">{n.title}</h4>
                  <p className="text-xs text-text-secondary">{n.message}</p>
                  <p className="font-mono text-[10px] text-text-secondary">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
                {!n.read && (
                  <Button variant="ghost" size="sm" onClick={() => onMarkRead(n.id)}>
                    Mark Read
                  </Button>
                )}
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}
    </div>
  );
}
