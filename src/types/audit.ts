import type { PaginationMeta } from './api';

export interface AuditLog {
  id: string;
  admin_id?: string;
  platform_admin_id?: string;
  action: string;
  resource_type?: string;
  resource_id?: string;
  ip_address?: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AuditLogListResponse {
  data: AuditLog[];
  pagination: PaginationMeta;
}
