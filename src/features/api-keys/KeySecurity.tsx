import { useState } from 'react';
import { toast } from 'sonner';
import { addYears, formatDistanceToNow, startOfDay } from 'date-fns';
import { Check, Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { ErrorState } from '@/components/shared/ErrorState';
import { useAsync } from '@/hooks/useAsync';
import { getErrorMessage } from '@/api/client';
import { isStepUpCancelled } from '@/lib/stepUp';
import { cn } from '@/lib/utils';
import * as apiKeysApi from '@/api/api-keys';
import type { APIKey, APIKeyEvent, APIKeyScope, RotationGrace } from '@/types/api-key';
import { isoToDateInput, settingsToRequest, type KeySettings } from './keySecurityRules';

async function copyText(text: string, what: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    toast.error(`Couldn't copy the ${what}`, { description: 'Select it and copy it manually.' });
    return false;
  }
}

/** A small copy button for a value shown on screen. */
export function CopyButton({ value, what }: { value: string; what: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="icon"
      variant="ghost"
      className="h-7 w-7 shrink-0"
      aria-label={copied ? `${what} copied` : `Copy ${what}`}
      onClick={async () => {
        if (await copyText(value, what)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-positive" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

/** A key's public Client ID, with a copy button. */
export function ClientID({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{value}</code>
      <CopyButton value={value} what="Client ID" />
    </span>
  );
}

/** A secret shown once, hidden until revealed, with a copy button. */
function SecretField({ label, value }: { label: string; value: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-positive-subtle-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 overflow-x-auto rounded border bg-card px-3 py-2 font-mono text-sm">{shown ? value : '•'.repeat(40)}</code>
        <Button size="icon" variant="outline" onClick={() => setShown(!shown)} aria-label={shown ? `Hide ${label}` : `Show ${label}`} aria-pressed={shown}>
          {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
        <CopyButton value={value} what={label} />
      </div>
    </div>
  );
}

/** Credentials just issued: the Client ID and its secret (or an old-style key), shown once. */
export function NewSecretsPanel({ title, clientId, clientSecret, legacyKey, onDone }: {
  title: string;
  clientId?: string;
  clientSecret?: string;
  legacyKey?: string;
  onDone: () => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-positive/25 bg-positive-subtle p-4">
      <div>
        <p className="text-sm font-medium text-positive-subtle-foreground">{title}</p>
        <p className="text-sm text-positive-subtle-foreground">Copy the secret now. You won't see it again.</p>
      </div>
      {clientId && (
        <div>
          <p className="mb-1 text-xs font-medium text-positive-subtle-foreground">Client ID</p>
          <ClientID value={clientId} />
        </div>
      )}
      {clientSecret && <SecretField label="Client secret" value={clientSecret} />}
      {legacyKey && <SecretField label="API key" value={legacyKey} />}
      {clientSecret && (
        <p className="text-xs text-positive-subtle-foreground">
          Send <code>X-BitSpenda-Client-Id</code> with every request and sign it with the client secret
          (<code>X-BitSpenda-Timestamp</code>, a new <code>X-BitSpenda-Nonce</code>, <code>X-BitSpenda-Signature</code>).
          The secret itself is never sent. See the developer docs for the exact steps.
        </p>
      )}
      <Button variant="outline" size="sm" onClick={onDone}>Done</Button>
    </div>
  );
}

/** Short labels for a key's security, shown on its row. */
export function KeyBadges({ apiKey }: { apiKey: APIKey }) {
  if (apiKey.scopes === undefined) return null; // the API has no per-key security
  const tags: { text: string; tone: 'ok' | 'warn' | 'muted' }[] = [];
  if (apiKey.legacy_key && !apiKey.require_signature) tags.push({ text: 'Unsigned allowed', tone: 'warn' });
  const all = apiKey.scopes.length >= 6;
  tags.push({ text: all ? 'Full access' : apiKey.scopes.length === 1 && apiKey.scopes[0] === 'read' ? 'Read-only' : `${apiKey.scopes.length} permissions`, tone: all ? 'muted' : 'ok' });
  if (apiKey.allowed_ips && apiKey.allowed_ips.length > 0) tags.push({ text: `${apiKey.allowed_ips.length} IP${apiKey.allowed_ips.length > 1 ? 's' : ''}`, tone: 'ok' });
  if (apiKey.expires_at) {
    tags.push(apiKey.is_expired
      ? { text: 'Expired', tone: 'warn' }
      : { text: `Expires ${formatDistanceToNow(new Date(apiKey.expires_at), { addSuffix: true })}`, tone: 'muted' });
  }
  if (apiKey.secret_grace_until) {
    tags.push({ text: `Old secret still works for ${formatDistanceToNow(new Date(apiKey.secret_grace_until))}`, tone: 'warn' });
  }
  const tone = { ok: 'bg-positive-subtle text-positive-subtle-foreground', warn: 'bg-warning-subtle text-warning-subtle-foreground', muted: 'bg-muted text-muted-foreground' };
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {tags.map((t) => <span key={t.text} className={`rounded px-1.5 py-0.5 text-xs ${tone[t.tone]}`}>{t.text}</span>)}
    </div>
  );
}


// An expiry must be from tomorrow to two years ahead (the API allows an hour to two years).
const firstExpiryDay = () => startOfDay(new Date(Date.now() + 24 * 3600 * 1000));
const lastExpiryDay = () => addYears(new Date(), 2);

export function KeySettingsFields({ scopes, value, onChange, idPrefix }: {
  scopes: APIKeyScope[];
  value: KeySettings;
  onChange: (v: KeySettings) => void;
  idPrefix: string;
}) {
  const toggle = (s: string) =>
    onChange({ ...value, scopes: value.scopes.includes(s) ? value.scopes.filter((x) => x !== s) : [...value.scopes, s] });
  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Permissions</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {scopes.map((s) => (
            <label key={s.scope} className={cn('flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm transition-colors', value.scopes.includes(s.scope) ? 'border-primary/50 bg-accent' : 'hover:bg-accent/50')}>
              <input type="checkbox" className="mt-0.5 accent-primary" checked={value.scopes.includes(s.scope)} onChange={() => toggle(s.scope)} />
              <span>
                <span className="font-medium capitalize">{s.scope}</span>
                <span className="block text-xs text-muted-foreground">{s.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-ips`}>Allowed IPs <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <textarea
          id={`${idPrefix}-ips`}
          rows={3}
          value={value.ipText}
          onChange={(e) => onChange({ ...value, ipText: e.target.value })}
          placeholder={'203.0.113.7\n198.51.100.0/24'}
          className="w-full rounded-md border border-input bg-glass-control px-3 py-2 font-mono text-sm"
        />
        <p className="text-xs text-muted-foreground">Your servers' IPs or ranges (at most /16), one per line. Empty allows any IP.</p>
      </div>

      <div className="space-y-1.5">
        <Label>Expires <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <div className="flex items-center gap-2">
          <DatePicker
            value={value.expiry}
            onChange={(d) => onChange({ ...value, expiry: d })}
            placeholder="Never"
            className="max-w-[240px]"
            fromYear={new Date().getFullYear()}
            toYear={new Date().getFullYear() + 2}
            isDisabled={(d) => d < firstExpiryDay() || d > lastExpiryDay()}
          />
          {value.expiry && <Button variant="ghost" size="sm" onClick={() => onChange({ ...value, expiry: '' })}>No expiry</Button>}
        </div>
        <p className="text-xs text-muted-foreground">We email your admins 7 days before it expires.</p>
      </div>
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

const GRACES: { value: RotationGrace; label: string }[] = [
  { value: '0h', label: 'Immediately' },
  { value: '1h', label: 'After 1 hour' },
  { value: '24h', label: 'After 24 hours' },
  { value: '7d', label: 'After 7 days' },
];

/** Edit one key: permissions, IPs, expiry, signing (old keys), its client secret, and its activity. */
export function EditKeyDialog({ apiKey, scopes, onClose, onChanged, onSecret }: {
  apiKey: APIKey;
  scopes: APIKeyScope[];
  onClose: () => void;
  onChanged: () => void;
  onSecret: (s: { title: string; clientId?: string; clientSecret: string }) => void;
}) {
  const [settings, setSettings] = useState<KeySettings>({
    scopes: apiKey.scopes ?? [],
    ipText: (apiKey.allowed_ips ?? []).join('\n'),
    expiry: isoToDateInput(apiKey.expires_at),
  });
  const [requireSig, setRequireSig] = useState(!!apiKey.require_signature);
  const [grace, setGrace] = useState<RotationGrace>('24h');
  const [busy, setBusy] = useState<'' | 'save' | 'secret'>('');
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
    if (settings.scopes.length === 0) return setError('Choose at least one permission.');
    run('save', async () => {
      await apiKeysApi.updateKeySecurity(apiKey.id, { ...settingsToRequest(settings), require_signature: apiKey.legacy_key ? requireSig : true });
      toast.success('API key saved');
      onChanged();
      onClose();
    });
  };

  const regenerate = () => run('secret', async () => {
    const secret = await apiKeysApi.regenerateSecret(apiKey.id, grace);
    onChanged();
    onSecret({ title: `New client secret for ${apiKey.name}`, clientId: apiKey.client_id, clientSecret: secret });
    onClose();
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit {apiKey.name}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              {apiKey.client_id ? <>Client ID <ClientID value={apiKey.client_id} /></> : <code>{apiKey.key_prefix}…</code>}
              {apiKey.last_used_ip && <span>· last used from {apiKey.last_used_ip}</span>}
            </div>
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-6">
            {error && <p role="alert" className="rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">{error}</p>}

            <KeySettingsFields scopes={scopes} value={settings} onChange={setSettings} idPrefix="edit-key" />

            {apiKey.legacy_key && (
              <section className="space-y-2">
                <h3 className="text-sm font-medium">Request signing</h3>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5 accent-primary" checked={requireSig} disabled={!apiKey.has_signing_secret} onChange={(e) => setRequireSig(e.target.checked)} />
                  <span>Require signed requests <span className="text-muted-foreground">This older key can still be sent unsigned as <code>X-API-Key</code>. Requiring signatures means a leaked key alone can't call the API.</span></span>
                </label>
                {!apiKey.has_signing_secret && <p className="text-sm text-muted-foreground">Generate a client secret below first.</p>}
              </section>
            )}

            <section className="space-y-2 rounded-lg border p-3">
              <h3 className="text-sm font-medium">Client secret</h3>
              <p className="text-sm text-muted-foreground">
                Generate a new secret if it may have leaked, or on a schedule. The Client ID stays the same.
              </p>
              {apiKey.secret_grace_until && (
                <p className="text-sm text-warning-subtle-foreground">The previous secret still works until {new Date(apiKey.secret_grace_until).toLocaleString()}.</p>
              )}
              <div>
                <p className="mb-1.5 text-xs text-muted-foreground">The current secret stops working:</p>
                <div role="radiogroup" aria-label="When the current secret stops working" className="inline-flex flex-wrap gap-1 rounded-lg border p-1">
                  {GRACES.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      role="radio"
                      aria-checked={grace === g.value}
                      onClick={() => setGrace(g.value)}
                      className={cn('rounded-md px-2.5 py-1 text-xs transition-colors', grace === g.value ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={regenerate} disabled={!!busy}>
                {busy === 'secret' ? <LoadingSpinner size="sm" /> : <><RefreshCw aria-hidden="true" className="h-4 w-4" />{apiKey.has_signing_secret ? 'Generate new secret' : 'Generate client secret'}</>}
              </Button>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Recent activity</h3>
              <KeyActivity keyId={apiKey.id} />
            </section>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          <Button onClick={save} disabled={!!busy}>{busy === 'save' ? <LoadingSpinner size="sm" /> : 'Save changes'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
