import { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import * as auditApi from '@/api/audit';
import { getErrorMessage } from '@/api/client';
import type { AuditLog } from '@/types/audit';
import { format } from 'date-fns';
import { ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';

const ACTION_STYLES: Record<string, string> = {
  login: 'bg-positive-subtle text-positive-subtle-foreground',
  logout: 'bg-muted text-muted-foreground',
  login_failed: 'bg-negative-subtle text-negative-subtle-foreground',
  password_changed: 'bg-info-subtle text-info-subtle-foreground',
  mfa_enabled: 'bg-info-subtle text-info-subtle-foreground',
  mfa_disabled: 'bg-warning-subtle text-warning-subtle-foreground',
};

const ACTION_LABELS: Record<string, string> = {
  login: 'Login',
  logout: 'Logout',
  login_failed: 'Failed Login',
  password_changed: 'Password Changed',
  mfa_enabled: 'MFA Enabled',
  mfa_disabled: 'MFA Disabled',
};

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await auditApi.listAuditLogs({ page, per_page: 50 });
      setLogs(res.data);
      setTotalPages(res.pagination.total_pages);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getActionLabel = (action: string) => {
    return ACTION_LABELS[action] || action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const getActionStyle = (action: string) => {
    return ACTION_STYLES[action] || 'bg-muted text-muted-foreground';
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Audit Logs" description="Account activity history" />

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <Card>
        <CardContent className="pt-6">
          {loading && logs.length === 0 ? (
            <div className="flex justify-center py-8">
              <LoadingSpinner />
            </div>
          ) : logs.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No activity yet</p>
          ) : (
            <>
              <div className="space-y-3">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between p-3 rounded-lg border"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                      <span className={`text-xs font-medium px-2 py-1 rounded ${getActionStyle(log.action)}`}>
                        {getActionLabel(log.action)}
                      </span>
                      {(log.actor_name || log.actor_email) && (
                        <span className="text-sm" title={log.actor_email}>
                          {log.actor_name || log.actor_email}
                        </span>
                      )}
                      {log.ip_address && (
                        <code className="text-xs text-muted-foreground font-mono" title={log.user_agent}>
                          {log.ip_address}
                        </code>
                      )}
                      {typeof log.details?.reason === 'string' && log.details.reason && (
                        <span className="w-full text-xs text-negative">Refused: {log.details.reason}</span>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(log.created_at), 'MMM d, yyyy HH:mm')}
                    </span>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-6 flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1 || loading}
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages || loading}
                    >
                      Next
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
