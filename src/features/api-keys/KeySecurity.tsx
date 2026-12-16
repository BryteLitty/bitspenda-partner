import { useState } from 'react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { ErrorState } from '@/components/shared/ErrorState';
import { useAsync } from '@/hooks/useAsync';
import { getErrorMessage } from '@/api/client';
import { isStepUpCancelled } from '@/lib/stepUp';
import * as apiKeysApi from '@/api/api-keys';
import type { APIKey, APIKeyEvent, APIKeyScope, CreateAPIKeyResponse, RotationGrace } from '@/types/api-key';
import { parseIPList, expiryToISO, isoToDateInput } from './keySecurityRules';

/** A secret shown once, hidden until revealed, with a copy button. */
export function SecretField({ label, value }: { label: string; value: string }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(`Couldn't copy the ${label.toLowerCase()}`, { description: 'Reveal it and copy it manually. It is only shown once.' });
    }
  };
  return (
    <div>
      <p className="text-xs text-positive-subtle-foreground mb-1">{label}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 rounded bg-card px-3 py-2 font-mono text-sm border overflow-x-auto">{shown ? value : '•'.repeat(40)}</code>
        <Button size="icon" variant="outline" onClick={() => setShown(!shown)} aria-label={shown ? `Hide ${label}` : `Show ${label}`} aria-pressed={shown}>
          {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
        <Button size="icon" variant="outline" onClick={copy} aria-label={copied ? `${label} copied` : `Copy ${label}`}>
          {copied ? <Check className="h-4 w-4 text-positive" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

/** Secrets just created: the key and/or its signing secret, shown once. */
export function NewSecretsPanel({ title, keyValue, signingSecret, onDone }: { title: string; keyValue?: string; signingSecret?: string; onDone: () => void }) {
  return (
    <div className="rounded-lg border border-positive/25 bg-positive-subtle p-4 space-y-3">
      <div>
        <p className="text-sm font-medium text-positive-subtle-foreground">{title}</p>
        <p className="text-sm text-positive-subtle-foreground">Copy {keyValue && signingSecret ? 'both' : 'it'} now. You won't see {keyValue && signingSecret ? 'them' : 'it'} again.</p>
      </div>
      {keyValue && <SecretField label="API key" value={keyValue} />}
      {signingSecret && (
        <>
          <SecretField label="Signing secret" value={signingSecret} />
          <p className="text-xs text-positive-subtle-foreground">
            Sign each request with it: send <code>X-BitSpenda-Timestamp</code>, a new <code>X-BitSpenda-Nonce</code> and <code>X-BitSpenda-Signature</code>. See the developer docs for the exact steps.
          </p>
        </>
      )}
      <Button variant="outline" size="sm" onClick={onDone}>Done</Button>
    </div>
  );
}

/** Short labels for a key's security, shown on its row. */
export function KeyBadges({ apiKey }: { apiKey: APIKey }) {
  if (apiKey.scopes === undefined) return null; // the API has no per-key security
  const tags: { text: string; tone: 'ok' | 'warn' | 'muted' }[] = [];
  tags.push(apiKey.require_signature ? { text: 'Signed requests', tone: 'ok' } : { text: 'Unsigned allowed', tone: 'warn' });
  const all = apiKey.scopes.length >= 6;
  tags.push({ text: all ? 'Full access' : apiKey.scopes.length === 1 && apiKey.scopes[0] === 'read' ? 'Read-only' : `${apiKey.scopes.length} permissions`, tone: all ? 'muted' : 'ok' });
  if (apiKey.allowed_ips && apiKey.allowed_ips.length > 0) tags.push({ text: `${apiKey.allowed_ips.length} IP${apiKey.allowed_ips.length > 1 ? 's' : ''}`, tone: 'ok' });
  if (apiKey.expires_at) {
    tags.push(apiKey.is_expired
      ? { text: 'Expired', tone: 'warn' }
      : { text: `Expires ${formatDistanceToNow(new Date(apiKey.expires_at), { addSuffix: true })}`, tone: 'muted' });
  }
  const tone = { ok: 'bg-positive-subtle text-positive-subtle-foreground', warn: 'bg-warning-subtle text-warning-subtle-foreground', muted: 'bg-muted text-muted-foreground' };
  return (
    <div className="flex flex-wrap gap-1.5 mt-1.5">
      {tags.map((t) => <span key={t.text} className={`rounded px-1.5 py-0.5 text-xs ${tone[t.tone]}`}>{t.text}</span>)}
    </div>
  );
}

const EVENT_TEXT: Record<APIKeyEvent['kind'], string> = {
  refused_signature: 'Refused: missing or bad signature',
  refused_replay: 'Refused: reused nonce (replay)',
  refused_ip: 'Refused: IP not allowed',
  refused_scope: 'Refused: no permission',
  refused_expired: 'Refused: key expired',
  new_ip: 'First use from a new IP',
};

function KeyActivity({ keyId }: { keyId: string }) {
  const events = useAsync(() => apiKeysApi.listKeyEvents(keyId), `key-events-${keyId}`);
  if (events.error && !events.data) return <ErrorState inline message={events.error} onRetry={events.reload} />;
  if (events.loading) return <LoadingSpinner size="sm" />;
  if (!events.data?.length) return <p className="text-sm text-muted-foreground">No refused calls or new IPs in the last 30 days.</p>;
  return (
    <ul className="max-h-48 space-y-1.5 overflow-auto text-sm">
      {events.data.map((e, i) => (
        <li key={i} className="flex flex-wrap justify-between gap-x-3 rounded border px-2 py-1.5">
          <span className={e.kind === 'new_ip' ? '' : 'text-negative-subtle-foreground'}>{EVENT_TEXT[e.kind] ?? e.kind}</span>
          <span className="text-muted-foreground">
            {[e.ip, e.method && e.path ? `${e.method} ${e.path}` : '', formatDistanceToNow(new Date(e.created_at), { addSuffix: true })].filter(Boolean).join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Everything about one key's security: settings, secrets, rotation, activity. */
export function KeySecurityDialog({ apiKey, scopes, onClose, onChanged, onSecrets }: {
  apiKey: APIKey;
  scopes: APIKeyScope[];
  onClose: () => void;
  onChanged: () => void;
  onSecrets: (s: { title: string; created?: CreateAPIKeyResponse; signingSecret?: string }) => void;
}) {
  const [requireSig, setRequireSig] = useState(!!apiKey.require_signature);
  const [chosen, setChosen] = useState<string[]>(apiKey.scopes ?? []);
  const [ipText, setIpText] = useState((apiKey.allowed_ips ?? []).join('\n'));
  const [expiry, setExpiry] = useState(isoToDateInput(apiKey.expires_at));
  const [grace, setGrace] = useState<RotationGrace>('24h');
  const [busy, setBusy] = useState<'' | 'save' | 'secret' | 'rotate'>('');
  const [error, setError] = useState('');

  const run = async (what: typeof busy, fn: () => Promise<void>) => {
    setBusy(what);
    setError('');
    try {
      await fn();
    } catch (err) {
      if (!isStepUpCancelled(err)) setError(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const save = () => {
    const ips = parseIPList(ipText);
    if (chosen.length === 0) return setError('Choose at least one permission.');
    run('save', async () => {
      await apiKeysApi.updateKeySecurity(apiKey.id, { require_signature: requireSig, allowed_ips: ips, scopes: chosen, expires_at: expiryToISO(expiry) });
      toast.success('Key security saved');
      onChanged();
      onClose();
    });
  };

  const newSecret = () => run('secret', async () => {
    const secret = await apiKeysApi.rollSigningSecret(apiKey.id);
    onChanged();
    onSecrets({ title: `New signing secret for ${apiKey.name}`, signingSecret: secret });
    onClose();
  });

  const rotate = () => run('rotate', async () => {
    const created = await apiKeysApi.rotateKey(apiKey.id, grace);
    onChanged();
    onSecrets({ title: `${apiKey.name} rotated`, created });
    onClose();
  });

  const toggleScope = (s: string) => setChosen((c) => (c.includes(s) ? c.filter((x) => x !== s) : [...c, s]));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Security for {apiKey.name}</DialogTitle>
          <DialogDescription><code>{apiKey.key_prefix}…</code>{apiKey.last_used_ip ? ` · last used from ${apiKey.last_used_ip}` : ''}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-6">
            {error && <p role="alert" className="rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">{error}</p>}

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Request signing</h3>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5" checked={requireSig} disabled={!apiKey.has_signing_secret} onChange={(e) => setRequireSig(e.target.checked)} />
                <span>Require signed requests <span className="text-muted-foreground">(HMAC-SHA256 with a timestamp and one-time nonce). A stolen key alone can't call the API.</span></span>
              </label>
              {!apiKey.has_signing_secret && <p className="text-sm text-muted-foreground">This key has no signing secret yet. Create one, update your server to sign requests, then require them.</p>}
              <Button variant="outline" size="sm" onClick={newSecret} disabled={!!busy}>
                {busy === 'secret' ? <LoadingSpinner size="sm" /> : <><KeyRound aria-hidden="true" className="h-4 w-4" />{apiKey.has_signing_secret ? 'New signing secret' : 'Create signing secret'}</>}
              </Button>
              {apiKey.has_signing_secret && <p className="text-xs text-muted-foreground">A new signing secret replaces the current one at once.</p>}
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Permissions</h3>
              <div className="grid gap-1.5">
                {scopes.map((s) => (
                  <label key={s.scope} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-0.5" checked={chosen.includes(s.scope)} onChange={() => toggleScope(s.scope)} />
                    <span><code>{s.scope}</code> <span className="text-muted-foreground">{s.description}</span></span>
                  </label>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <Label htmlFor="key-ips" className="text-sm font-medium">Allowed IPs</Label>
              <textarea id="key-ips" rows={3} value={ipText} onChange={(e) => setIpText(e.target.value)} placeholder={'203.0.113.7\n198.51.100.0/24'}
                className="w-full rounded-md border border-input bg-glass-control px-3 py-2 font-mono text-sm" />
              <p className="text-xs text-muted-foreground">One IP or CIDR range per line (at most /16). Leave empty to allow any IP.</p>
            </section>

            <section className="space-y-2">
              <Label htmlFor="key-expiry" className="text-sm font-medium">Expires</Label>
              <div className="flex items-center gap-2">
                <Input id="key-expiry" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="max-w-[200px]" />
                {expiry && <Button variant="ghost" size="sm" onClick={() => setExpiry('')}>No expiry</Button>}
              </div>
              <p className="text-xs text-muted-foreground">We email your admins 7 days before it expires.</p>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Rotate key</h3>
              <p className="text-sm text-muted-foreground">Issues a new key and signing secret with the same settings. The old key keeps working for the grace period so you can switch over.</p>
              <div className="flex items-center gap-2">
                <select aria-label="Grace period" value={grace} onChange={(e) => setGrace(e.target.value as RotationGrace)} className="h-9 rounded-md border border-input bg-glass-control px-3 text-sm">
                  <option value="0h">Stop the old key now</option>
                  <option value="1h">Old key works 1 more hour</option>
                  <option value="24h">Old key works 24 more hours</option>
                  <option value="7d">Old key works 7 more days</option>
                </select>
                <Button variant="outline" size="sm" onClick={rotate} disabled={!!busy}>
                  {busy === 'rotate' ? <LoadingSpinner size="sm" /> : <><RefreshCw aria-hidden="true" className="h-4 w-4" />Rotate</>}
                </Button>
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Recent activity</h3>
              <KeyActivity keyId={apiKey.id} />
            </section>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          <Button onClick={save} disabled={!!busy}>{busy === 'save' ? <LoadingSpinner size="sm" /> : 'Save settings'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
