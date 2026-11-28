import { useState } from 'react';
import { Bell, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Pagination } from '@/components/shared/Pagination';
import * as messagingApi from '@/api/messaging';
import type { PlatformMessage } from '@/types/messaging';
import { useAsync } from '@/hooks/useAsync';
import { useNotificationStore } from '@/stores/notificationStore';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { messageMeta, TONE_SURFACE } from './messageMeta';

const PER_PAGE = 20;

export function NotificationsPage() {
  const [page, setPage] = useState(1);
  const markedRead = useNotificationStore((s) => s.markedRead);
  const { data, error, loading, refreshing, reload, setData } = useAsync(
    () => messagingApi.getNotifications({ page, per_page: PER_PAGE }),
    `notifications:${page}`,
  );

  const handleMarkRead = async (notification: PlatformMessage) => {
    if (notification.is_read) return;
    try {
      await messagingApi.markRead(notification.id);
      setData((prev) => prev && { ...prev, data: prev.data.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)) });
      markedRead();
    } catch {
      // Leave it unread.
    }
  };

  const notifications = data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Platform announcements, alerts and updates. Select one to mark it as read."
        actions={
          <Button variant="outline" onClick={reload} disabled={loading || refreshing}>
            <RefreshCw aria-hidden="true" className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      <Card className="overflow-hidden shadow-card">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading ? (
          <ul className="divide-y" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex gap-4 p-5">
                <Skeleton className="h-9 w-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3.5 w-3/4" />
                </div>
              </li>
            ))}
          </ul>
        ) : notifications.length === 0 ? (
          <EmptyState icon={<Bell />} title="No notifications yet" description="Announcements and alerts from BitSpenda will appear here." />
        ) : (
          <ul className={cn('divide-y', refreshing && 'opacity-60')}>
            {notifications.map((n) => {
              const meta = messageMeta(n.type);
              const tone = TONE_SURFACE[meta.tone];
              const Icon = meta.icon;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n)}
                    className={cn('w-full p-5 text-left transition-colors hover:bg-muted/50', !n.is_read && 'bg-muted/30')}
                  >
                    <div className="flex gap-4">
                      <div aria-hidden="true" className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border', tone.surface)}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-medium text-muted-foreground">{meta.label}</span>
                            <h2 className={cn('mt-0.5 text-sm', n.is_read ? 'font-medium' : 'font-semibold')}>{n.title}</h2>
                          </div>
                          {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{n.content}</p>
                        <p className="mt-2 text-xs text-muted-foreground">{formatDateTime(n.sent_at || n.created_at)}</p>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {data && data.pagination.total_pages > 1 && (
          <div className="border-t px-5 py-3">
            <Pagination page={page} totalPages={data.pagination.total_pages} onPageChange={setPage} />
          </div>
        )}
      </Card>
    </div>
  );
}
