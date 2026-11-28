import { useState, useEffect } from 'react';
import { formatDateTime } from '@/lib/format';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import type { Session } from '@/types/auth';
import { Trash2, Monitor, Smartphone, Globe, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

function getDeviceIcon(deviceName?: string) {
  if (!deviceName) return Globe;
  const lower = deviceName.toLowerCase();
  if (lower.includes('mobile') || lower.includes('iphone') || lower.includes('android')) {
    return Smartphone;
  }
  return Monitor;
}

export function SessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSessions = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await authApi.listSessions();
      setSessions(data.sessions);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const handleRevoke = async (id: string) => {
    if (!confirm('Revoke this session?')) return;
    try {
      await authApi.revokeSession(id);
      toast.success('Session revoked');
      loadSessions();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleRevokeAll = async () => {
    if (!confirm('Revoke all other sessions?')) return;
    try {
      await authApi.revokeAllSessions();
      toast.success('All other sessions revoked');
      loadSessions();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  const otherSessions = sessions.filter(s => !s.is_current);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader title="Sessions" description="Active login sessions" />
        {otherSessions.length > 0 && (
          <Button variant="outline" size="sm" onClick={handleRevokeAll}>
            Revoke All Others
          </Button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <Card>
        <CardContent className="pt-6">
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No active sessions</p>
          ) : (
            <div className="space-y-3">
              {sessions.map((session) => {
                const DeviceIcon = getDeviceIcon(session.device_name);
                return (
                  <div
                    key={session.id}
                    className="flex items-center justify-between p-3 rounded-lg border"
                  >
                    <div className="flex items-center gap-3">
                      <DeviceIcon className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">
                            {session.device_name || 'Unknown Device'}
                          </span>
                          {session.is_current && (
                            <span className="text-xs bg-positive-subtle text-positive px-2 py-0.5 rounded font-medium">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {session.ip_address || 'Unknown IP'} · {formatDateTime(session.created_at)}
                        </p>
                      </div>
                    </div>
                    {!session.is_current && (
                      <Button variant="ghost" size="sm" onClick={() => handleRevoke(session.id)} aria-label={`Sign out session${session.device_name ? ` on ${session.device_name}` : ''}`} title="Sign out this session">
                        <Trash2 className="h-4 w-4 text-negative" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
