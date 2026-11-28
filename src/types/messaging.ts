export type MessageType = 'announcement' | 'alert' | 'maintenance' | 'custom';

export interface PlatformMessage {
  id: string;
  type: MessageType;
  title: string;
  content: string;
  dismissible?: boolean;
  expires_at?: string;
  created_at: string;
  sent_at?: string;
  is_read?: boolean;
  dismissed_banner_at?: string;
}

export interface NotificationListResponse {
  data: PlatformMessage[];
  pagination: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface UnreadCountResponse {
  unread_count: number;
}
