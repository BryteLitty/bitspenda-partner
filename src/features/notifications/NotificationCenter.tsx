import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import * as messagingApi from '@/api/messaging';
import type { PlatformMessage } from '@/types/messaging';
import { useNotificationStore } from '@/stores/notificationStore';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { messageMeta, TONE_SURFACE } from './messageMeta';

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<PlatformMessage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { unreadCount, refreshUnread, markedRead } = useNotificationStore();

  useEffect(() => {
    void refreshUnread();
    const interval = setInterval(() => void refreshUnread(), 60_000);
    return () => clearInterval(interval);
  }, [refreshUnread]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setNotifications(null);
      setFailed(false);
      messagingApi.getNotifications({ per_page: 5 }).then(
        (data) => setNotifications(data.data),
        () => setFailed(true),
      );
    }
  };

  const handleNotificationClick = async (notification: PlatformMessage) => {
    if (notification.is_read) return;
    try {
      await messagingApi.markRead(notification.id);
      setNotifications((prev) => prev?.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)) ?? prev);
      markedRead();
    } catch {
      // Leave it unread; the next open retries.
    }
  };

  const label = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={label}>
          <Bell aria-hidden="true" className="h-[1.15rem] w-[1.15rem]" />
          {unreadCount > 0 && (
            <span aria-hidden="true" className="num absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-negative px-1 text-[10px] font-semibold text-card">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[22rem] p-0" align="end">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-semibold">Notifications</h2>
          {unreadCount > 0 && <span className="text-xs text-muted-foreground">{unreadCount} unread</span>}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {failed ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Couldn't load notifications.</p>
          ) : notifications === null ? (
            <div className="space-y-3 p-4" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-4 w-4 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">You're all caught up.</p>
          ) : (
            <ul className="divide-y">
              {notifications.map((n) => {
                const meta = messageMeta(n.type);
                const Icon = meta.icon;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => handleNotificationClick(n)}
                      className={cn('w-full px-4 py-3 text-left transition-colors hover:bg-muted', !n.is_read && 'bg-muted/40')}
                    >
                      <div className="flex gap-3">
                        <Icon aria-hidden="true" className={cn('mt-0.5 h-4 w-4 shrink-0', TONE_SURFACE[meta.tone].icon)} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className={cn('truncate text-sm', n.is_read ? 'font-medium' : 'font-semibold')}>{n.title}</p>
                            {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.content}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{formatRelative(n.sent_at || n.created_at)}</p>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="border-t p-1.5">
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="flex w-full items-center justify-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            View all notifications
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
