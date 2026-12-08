import type { PaginationMeta } from './api';

export interface AuditLog {
  id: string;
  admin_id?: string;
  platform_admin_id?: string;
  action: string;
  resource_type?: string;
  resource_id?: string;
  ip_address?: string;
  user_agent?: string;
  /** "tenant_admin", or "platform_admin" for BitSpenda support (no email then). */
  actor_type?: string;
  actor_name?: string;
  actor_email?: string;
  /** `details.reason` is set on refused actions. */
  details: Record<string, unknown>;
  created_at: string;
}

export interface AuditLogListResponse {
  data: AuditLog[];
  pagination: PaginationMeta;
}
