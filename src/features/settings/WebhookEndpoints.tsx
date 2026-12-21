import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Send, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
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
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { getErrorMessage } from '@/api/client';
import * as webhooksApi from '@/api/webhooks';
import type { WebhookEndpoint, WebhookEndpointList } from '@/api/webhooks';
import { CopyButton } from '@/features/api-keys/KeySecurity';
import { cn } from '@/lib/utils';
import { endpointUrlProblem, eventsLabel } from './endpointRules';

/** A signing secret shown once, after an endpoint is added or its secret regenerated. */
function SecretNotice({ url, secret, onDone }: { url: string; secret: string; onDone: () => void }) {
  return (
    <div role="status" className="space-y-2 rounded-lg border border-warning/25 bg-warning-subtle p-4">
      <p className="text-sm font-medium text-warning-subtle-foreground">Save the signing secret for {url}</p>
      <p className="text-xs text-warning-subtle-foreground">It won't be shown again. Verify this endpoint's webhooks with it, not with your primary secret.</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-card px-2 py-1.5 font-mono text-xs">{secret}</code>
        <CopyButton value={secret} what="signing secret" />
      </div>
      <Button size="sm" variant="outline" onClick={onDone}>Done</Button>
    </div>
  );
}

/** Add or edit an endpoint: URL, label, events and (when editing) on/off and a new secret. */
function EndpointDialog({ endpoint, events, onClose, onSaved, onSecret }: {
  endpoint: WebhookEndpoint | null;
  events: webhooksApi.TestEventType[];
  onClose: () => void;
  onSaved: () => void;
  onSecret: (url: string, secret: string) => void;
}) {
  const [url, setUrl] = useState(endpoint?.url ?? '');
  const [description, setDescription] = useState(endpoint?.description ?? '');
  const [allEvents, setAllEvents] = useState(!endpoint || endpoint.events.length === 0);
  const [chosen, setChosen] = useState<string[]>(endpoint?.events ?? []);
  const [enabled, setEnabled] = useState(endpoint?.enabled ?? true);
  const [saving, setSaving] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [error, setError] = useState('');

  const toggle = (type: string) => setChosen((c) => (c.includes(type) ? c.filter((t) => t !== type) : [...c, type]));

  const save = async () => {
    const problem = endpointUrlProblem(url);
    if (problem) return setError(problem);
    if (!allEvents && chosen.length === 0) return setError('Choose at least one event, or send all events');
    setSaving(true);
    setError('');
    const fields = { url: url.trim(), description: description.trim(), events: allEvents ? [] : chosen };
    try {
      if (endpoint) {
        await webhooksApi.updateEndpoint(endpoint.id, { ...fields, enabled });
        toast.success('Endpoint saved');
      } else {
        const { secret } = await webhooksApi.createEndpoint(fields);
        onSecret(fields.url, secret);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const roll = async () => {
    if (!endpoint) return;
    setRolling(true);
    setError('');
    try {
      onSecret(endpoint.url, await webhooksApi.rollEndpointSecret(endpoint.id));
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRolling(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{endpoint ? 'Edit endpoint' : 'Add an endpoint'}</DialogTitle>
          <DialogDescription>
            {endpoint ? 'Changes apply to new events. Turning it off or changing its URL stops retries still waiting.' : 'It gets its own signing secret and only the events you choose.'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="endpoint-url">URL</Label>
            <Input id="endpoint-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://accounting.example.com/webhooks" autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="endpoint-description">Label <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="endpoint-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g., Accounting system" maxLength={100} />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Events</legend>
            <div role="radiogroup" aria-label="Events" className="inline-flex gap-1 rounded-lg border p-1">
              {([[true, 'All events'], [false, 'Only some']] as const).map(([all, label]) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={allEvents === all}
                  onClick={() => setAllEvents(all)}
                  className={cn('rounded-md px-3 py-1.5 text-sm transition-colors', allEvents === all ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}
                >
                  {label}
                </button>
              ))}
            </div>
            {!allEvents && (
              <div className="grid gap-2 sm:grid-cols-2">
                {events.map((e) => (
                  <label key={e.type} className={cn('flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm', chosen.includes(e.type) && 'border-primary/60 bg-primary/5')}>
                    <input type="checkbox" className="mt-0.5 h-4 w-4" checked={chosen.includes(e.type)} onChange={() => toggle(e.type)} />
                    <span>
                      <span className="block font-mono text-xs">{e.type}</span>
                      <span className="block text-xs text-muted-foreground">{e.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          {endpoint && (
            <>
              <label className="flex cursor-pointer items-center gap-3">
                <input type="checkbox" className="h-4 w-4" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
                <span>
                  <span className="block text-sm font-medium">Send events to this endpoint</span>
                  <span className="block text-xs text-muted-foreground">Untick to pause it without removing it.</span>
                </span>
              </label>
              <div className="space-y-2 rounded-lg border p-3">
                <p className="text-sm font-medium">Signing secret</p>
                <p className="text-xs text-muted-foreground">A new secret works straight away and the old one stops. Update your server first.</p>
                <Button variant="outline" size="sm" onClick={roll} disabled={rolling || saving}>
                  {rolling ? <LoadingSpinner size="sm" /> : 'Generate new secret'}
                </Button>
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          <Button onClick={save} disabled={saving || rolling}>
            {saving ? <LoadingSpinner size="sm" /> : endpoint ? 'Save changes' : 'Add endpoint'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The business's extra webhook endpoints, besides its primary webhook URL. */
export function WebhookEndpoints({ data, onChanged, onTest }: {
  data: WebhookEndpointList;
  onChanged: () => void;
  onTest: (endpointId: string) => void;
}) {
  const [editing, setEditing] = useState<WebhookEndpoint | 'new' | null>(null);
  const [removing, setRemoving] = useState<WebhookEndpoint | null>(null);
  const [secret, setSecret] = useState<{ url: string; secret: string } | null>(null);
  const atMax = data.endpoints.length >= data.max;

  const remove = async () => {
    if (!removing) return;
    const ep = removing;
    setRemoving(null);
    try {
      await webhooksApi.deleteEndpoint(ep.id);
      toast.success('Endpoint removed');
      onChanged();
    } catch (err) {
      toast.error("Couldn't remove the endpoint", { description: getErrorMessage(err) });
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-medium">More endpoints ({data.endpoints.length}/{data.max})</h2>
            <p className="text-sm text-muted-foreground">Send events to other systems too, each with its own secret and events.</p>
          </div>
          <Button size="sm" onClick={() => setEditing('new')} disabled={atMax} title={atMax ? `You can add up to ${data.max} endpoints` : undefined}>
            <Plus className="mr-1 h-4 w-4" />Add endpoint
          </Button>
        </div>

        {secret && <SecretNotice url={secret.url} secret={secret.secret} onDone={() => setSecret(null)} />}

        {data.endpoints.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">No extra endpoints. Your primary webhook URL gets every event.</p>
        ) : (
          <ul className="space-y-2">
            {data.endpoints.map((ep) => (
              <li key={ep.id} className="flex items-center gap-2 rounded-lg border p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={ep.url}>{ep.description || ep.url}</p>
                  {ep.description && <p className="truncate text-xs text-muted-foreground" title={ep.url}>{ep.url}</p>}
                  <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                    <span className="rounded bg-muted px-1.5 py-0.5" title={ep.events.join(', ') || undefined}>{eventsLabel(ep.events)}</span>
                    {!ep.enabled && <span className="rounded bg-warning-subtle px-1.5 py-0.5 text-warning-subtle-foreground">Paused</span>}
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onTest(ep.id)} aria-label={`Send a test to ${ep.url}`} title="Send test">
                  <Send className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setEditing(ep)} aria-label={`Edit endpoint ${ep.url}`} title="Edit">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setRemoving(ep)} aria-label={`Remove endpoint ${ep.url}`} title="Remove">
                  <Trash2 className="h-4 w-4 text-negative" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      {editing && (
        <EndpointDialog
          endpoint={editing === 'new' ? null : editing}
          events={data.events}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
          onSecret={(url, s) => setSecret({ url, secret: s })}
        />
      )}

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this endpoint?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="break-all font-medium">{removing?.url}</span> will get no more events, and retries still waiting stop. Its past deliveries stay in the log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
