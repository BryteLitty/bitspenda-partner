import { apiClient } from './client';
import type {
  PlatformMessage,
  NotificationListResponse,
  UnreadCountResponse,
} from '@/types/messaging';

/**
 * Get active banners for the tenant
 */
export async function getBanners(): Promise<PlatformMessage[]> {
  const response = await apiClient.get('/tenant/banners');
  return response.data.data || [];
}

/**
 * Dismiss a banner
 */
export async function dismissBanner(id: string): Promise<void> {
  await apiClient.post(`/tenant/banners/${id}/dismiss`);
}

/**
 * Get notifications (paginated)
 */
export async function getNotifications(params: { page?: number; per_page?: number } = {}): Promise<NotificationListResponse> {
  const response = await apiClient.get('/tenant/notifications', { params });
  return response.data;
}

/**
 * Mark a notification as read
 */
export async function markRead(id: string): Promise<void> {
  await apiClient.post(`/tenant/notifications/${id}/read`);
}

/**
 * Get unread notification count
 */
export async function getUnreadCount(): Promise<number> {
  const response = await apiClient.get<UnreadCountResponse>('/tenant/notifications/unread-count');
  return response.data.unread_count;
}
