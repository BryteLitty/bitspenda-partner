import { useState } from 'react';
import { toast } from 'sonner';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { StatusBadge } from '@/components/ui/status-badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useAsync } from '@/hooks/useAsync';
import { getErrorMessage } from '@/api/client';
import * as webhooksApi from '@/api/webhooks';
import type { WebhookDelivery } from '@/api/webhooks';
import { responseText } from './deliveryResult';

const PING = 'webhook.test';

/** Sends a test event of the chosen type to the business's webhook URL or one of its extra endpoints, and shows how its server answered. */
export function TestWebhookDialog({ onClose, onSent, endpoints = [], hasPrimary = true, initialEndpoint = '' }: {
  onClose: () => void;
  onSent: () => void;
  /** Extra endpoints the test can go to. */
  endpoints?: { id: string; url: string; description: string }[];
  /** Whether a primary webhook URL is set. */
  hasPrimary?: boolean;
  /** The endpoint to start with; '' is the primary URL. */
  initialEndpoint?: string;
}) {
  const events = useAsync(() => webhooksApi.listTestEventTypes(), 'test-event-types');
  const [eventType, setEventType] = useState(PING);
  const [target, setTarget] = useState(initialEndpoint || (hasPrimary ? '' : endpoints[0]?.id ?? ''));
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<WebhookDelivery | null>(null);

  // An API without typed test events offers only the ping.
  const options = events.data && events.data.length > 0 ? events.data : [{ type: PING, description: 'A ping to check your endpoint and signature check' }];
  const chosen = options.find((e) => e.type === eventType) ?? options[0];

  const send = async () => {
    setSending(true);
    setResult(null);
    try {
      setResult(await webhooksApi.sendTestEvent(chosen.type === PING ? undefined : chosen.type, target || undefined));
      onSent();
    } catch (err) {
      toast.error("Couldn't send the test event", { description: getErrorMessage(err) });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Send a test webhook</DialogTitle>
          <DialogDescription>
            Sends a signed event with sample data. Test events carry <code>"test": true</code> and an id starting with <code>evt_test_</code>: don't act on them as real.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {events.error && !events.data ? (
            <ErrorState inline message={events.error} onRetry={events.reload} />
          ) : (
            <div className="space-y-4">
              {endpoints.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="test-endpoint">Send to</Label>
                  <select
                    id="test-endpoint"
                    value={target}
                    onChange={(e) => { setTarget(e.target.value); setResult(null); }}
                    className="h-9 w-full rounded-md border border-input bg-glass-control px-3 text-sm"
                  >
                    {hasPrimary && <option value="">Primary webhook URL</option>}
                    {endpoints.map((ep) => <option key={ep.id} value={ep.id}>{ep.description ? `${ep.description} (${ep.url})` : ep.url}</option>)}
                  </select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="test-event-type">Event</Label>
                <select
                  id="test-event-type"
                  value={chosen.type}
                  onChange={(e) => { setEventType(e.target.value); setResult(null); }}
                  disabled={events.loading}
                  className="h-9 w-full rounded-md border border-input bg-glass-control px-3 text-sm"
                >
                  {options.map((e) => <option key={e.type} value={e.type}>{e.type}</option>)}
                </select>
                <p className="text-sm text-muted-foreground">{chosen.description}</p>
              </div>

              {result && (
                <section aria-live="polite" className="space-y-3 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-3">
                    <StatusBadge status={result.state} />
                    <span className="text-sm text-muted-foreground">Your server answered {responseText(result)}</span>
                  </div>
                  {result.response_body && (
                    <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-2 text-xs">{result.response_body}</pre>
                  )}
                  <details>
                    <summary className="cursor-pointer text-sm font-medium">Payload sent</summary>
                    <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs">{JSON.stringify(result.payload, null, 2)}</pre>
                  </details>
                </section>
              )}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
          <Button onClick={send} disabled={sending || events.loading}>
            {sending ? <LoadingSpinner size="sm" /> : <><Send aria-hidden="true" className="h-4 w-4" />Send test</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
