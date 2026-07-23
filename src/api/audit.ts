import { apiClient } from './client';
import type { AuditLogListResponse } from '@/types/audit';

export interface AuditLogsParams {
  page?: number;
  per_page?: number;
}

export async function listAuditLogs(params: AuditLogsParams = {}): Promise<AuditLogListResponse> {
  const response = await apiClient.get<AuditLogListResponse>('/tenant/audit-logs', {
    params: {
      page: params.page || 1,
      per_page: params.per_page || 50,
    },
  });
  return response.data;
}
