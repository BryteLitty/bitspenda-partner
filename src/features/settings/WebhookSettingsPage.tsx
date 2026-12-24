import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Copy, Eye, EyeOff, Check, AlertCircle, Send, RefreshCw } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import * as payoutsApi from '@/api/payouts';
import { WebhookDeliveryLog } from './WebhookDeliveryLog';
import { TestWebhookDialog } from './TestWebhookDialog';
import { WebhookEndpoints } from './WebhookEndpoints';
import * as webhooksApi from '@/api/webhooks';
import { useAsync } from '@/hooks/useAsync';
import { getErrorMessage } from '@/api/client';
import type { TenantStatus } from '@/types/payout';

export function WebhookSettingsPage() {
  const [status, setStatus] = useState<TenantStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [confirmRoll, setConfirmRoll] = useState(false);
  const [rolling, setRolling] = useState(false);
  // Which endpoint the test dialog opens on: '' is the primary URL; null is closed.
  const [testTarget, setTestTarget] = useState<string | null>(null);
  const [endpointsKey, setEndpointsKey] = useState(0);
  // Null when the API does not offer extra endpoints yet.
  const endpoints = useAsync(() => webhooksApi.listEndpoints(), `webhook-endpoints:${endpointsKey}`);
  const endpointList = endpoints.data?.endpoints ?? [];
  const [logReload, setLogReload] = useState(0);
  // False when the API does not offer the delivery log yet.
  const [logAvailable, setLogAvailable] = useState(true);
  const hideLog = useCallback(() => setLogAvailable(false), []);

  const [alertEmail, setAlertEmail] = useState('');
  const [alertOnFailure, setAlertOnFailure] = useState(false);
  const [savingAlerts, setSavingAlerts] = useState(false);

  const loadStatus = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await payoutsApi.getTenantStatus();
      setStatus(data);
      setWebhookUrl(data.webhook_url || '');
      setAlertEmail(data.alert_email || '');
      setAlertOnFailure(data.alert_on_failure || false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleSaveWebhook = async () => {
    if (!webhookUrl.trim()) {
      setError('Webhook URL is required');
      return;
    }
    setSavingWebhook(true);
    setError('');
    setSuccess('');
    try {
      const result = await payoutsApi.updateWebhook(webhookUrl);
      const changed = result.secret_changed ?? !!result.webhook_secret;
      setWebhookSecret(changed ? result.webhook_secret ?? '' : '');
      setStatus((prev) => (prev ? { ...prev, webhook_configured: true } : prev));
      setSuccess(changed ? 'Webhook configured. Save your signing secret below.' : 'Webhook URL saved. Your signing secret did not change.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleRollSecret = async () => {
    setRolling(true);
    setError('');
    setSuccess('');
    try {
      const result = await payoutsApi.rollWebhookSecret();
      setWebhookSecret(result.webhook_secret);
      setShowSecret(false);
      setSuccess('New signing secret made. Put it in your server now: deliveries are signed with it from now on.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRolling(false);
    }
  };

  const handleSaveAlerts = async () => {
    setSavingAlerts(true);
    setError('');
    setSuccess('');
    try {
      await payoutsApi.updateAlerts(alertEmail || null, alertOnFailure);
      setSuccess('Alert settings saved');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingAlerts(false);
    }
  };

  const copySecret = () => {
    navigator.clipboard.writeText(webhookSecret).then(
      () => {
        setCopiedSecret(true);
        setTimeout(() => setCopiedSecret(false), 2000);
      },
      () => toast.error("Couldn't copy the signing secret", { description: 'Reveal it and copy it manually.' }),
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Webhooks and notifications" />

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-positive/25 bg-positive-subtle p-3 text-sm text-positive-subtle-foreground">
          <Check className="h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Webhook */}
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-medium">Webhook Endpoint</h2>
                <p className="text-sm text-muted-foreground">Receive payout status updates</p>
              </div>
              {status?.webhook_configured && !webhookSecret && (
                <span className="text-xs font-medium text-positive bg-positive-subtle px-2 py-1 rounded">Active</span>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="webhook-url">URL</Label>
              <Input
                id="webhook-url"
                type="url"
                placeholder="https://api.example.com/webhooks"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
              />
            </div>

            {webhookSecret && (
              <div className="space-y-2 p-4 rounded-lg bg-warning-subtle border border-warning/25">
                <p className="text-sm font-medium text-warning-subtle-foreground">Save your webhook secret</p>
                <p className="text-xs text-warning-subtle-foreground">This won't be shown again.</p>
                <div className="flex gap-2 mt-2">
                  <Input
                    type={showSecret ? 'text' : 'password'}
                    value={webhookSecret}
                    readOnly
                    className="font-mono text-sm bg-card"
                  />
                  <Button variant="outline" size="icon" onClick={() => setShowSecret(!showSecret)} aria-label={showSecret ? 'Hide signing secret' : 'Show signing secret'} aria-pressed={showSecret}>
                    {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                  <Button variant="outline" size="icon" onClick={copySecret} aria-label={copiedSecret ? 'Signing secret copied' : 'Copy signing secret'}>
                    {copiedSecret ? <Check className="h-4 w-4 text-positive" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button onClick={handleSaveWebhook} disabled={savingWebhook}>
                {savingWebhook ? <LoadingSpinner size="sm" /> : 'Save Webhook'}
              </Button>
              {status?.webhook_configured && logAvailable && (
                <Button variant="outline" onClick={() => setTestTarget('')}>
                  <Send aria-hidden="true" className="h-4 w-4" />Send test webhook
                </Button>
              )}
              {status?.webhook_configured && (
                <Button variant="outline" onClick={() => setConfirmRoll(true)} disabled={rolling}>
                  {rolling ? <LoadingSpinner size="sm" /> : <RefreshCw aria-hidden="true" className="h-4 w-4" />}Roll signing secret
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Changing the URL keeps your signing secret. Roll it only if it leaked or you lost it.</p>
            <AlertDialog open={confirmRoll} onOpenChange={setConfirmRoll}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Roll your signing secret?</AlertDialogTitle>
                  <AlertDialogDescription>
                    You get a new secret, shown once. Webhooks are signed with it straight away, so your server rejects them until you update it there. Failed deliveries can be resent from the log below.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void handleRollSecret()}>Roll secret</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>

        {/* Email Alerts */}
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div>
              <h2 className="font-medium">Email Alerts</h2>
              <p className="text-sm text-muted-foreground">Get notified on important events</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="alert-email">Email Address</Label>
              <Input
                id="alert-email"
                type="email"
                placeholder="alerts@company.com"
                value={alertEmail}
                onChange={(e) => setAlertEmail(e.target.value)}
              />
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={alertOnFailure}
                onChange={(e) => setAlertOnFailure(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <div>
                <span className="text-sm font-medium">Alert on failures</span>
                <p className="text-xs text-muted-foreground">Email when a payout fails</p>
              </div>
            </label>

            <Button onClick={handleSaveAlerts} disabled={savingAlerts}>
              {savingAlerts ? <LoadingSpinner size="sm" /> : 'Save Alerts'}
            </Button>
          </CardContent>
        </Card>
      </div>

      {endpoints.data && (
        <WebhookEndpoints
          data={endpoints.data}
          onChanged={() => { setEndpointsKey((n) => n + 1); setLogReload((n) => n + 1); }}
          onTest={(id) => setTestTarget(id)}
        />
      )}

      <WebhookDeliveryLog reloadKey={logReload} onUnavailable={hideLog} endpoints={endpointList} />

      {testTarget !== null && (
        <TestWebhookDialog
          onClose={() => setTestTarget(null)}
          onSent={() => setLogReload((n) => n + 1)}
          endpoints={endpointList}
          hasPrimary={!!status?.webhook_configured}
          initialEndpoint={testTarget}
        />
      )}

      {/* Info */}
      <div className="text-sm text-muted-foreground p-4 rounded-lg border border-dashed">
        <p>
          <strong>Webhook signatures:</strong> Every request carries{' '}
          <code className="text-xs bg-muted px-1 py-0.5 rounded">X-Signature</code>,{' '}
          <code className="text-xs bg-muted px-1 py-0.5 rounded">X-Timestamp</code> and{' '}
          <code className="text-xs bg-muted px-1 py-0.5 rounded">X-Webhook-ID</code>. Compute HMAC-SHA256 with your secret over{' '}
          <code className="text-xs bg-muted px-1 py-0.5 rounded">timestamp.webhook_id.body</code>, compare it with{' '}
          <code className="text-xs bg-muted px-1 py-0.5 rounded">X-Signature</code> (after{' '}
          <code className="text-xs bg-muted px-1 py-0.5 rounded">sha256=</code>), and reject timestamps older than 5 minutes.
          A resent event keeps its <code className="text-xs bg-muted px-1 py-0.5 rounded">id</code> in the body, so use that to skip events you have already handled.
        </p>
      </div>
    </div>
  );
}
