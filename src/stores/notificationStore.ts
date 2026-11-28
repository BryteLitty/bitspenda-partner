import { create } from 'zustand';
import * as messagingApi from '@/api/messaging';

interface NotificationState {
  unreadCount: number;
  refreshUnread: () => Promise<void>;
  markedRead: () => void;
}

/** Shared unread count so the bell and the Notifications page stay in sync. */
export const useNotificationStore = create<NotificationState>((set) => ({
  unreadCount: 0,
  refreshUnread: async () => {
    try {
      set({ unreadCount: await messagingApi.getUnreadCount() });
    } catch {
      // Keep the last known count; the bell is not critical.
    }
  },
  markedRead: () => set((s) => ({ unreadCount: Math.max(0, s.unreadCount - 1) })),
}));
