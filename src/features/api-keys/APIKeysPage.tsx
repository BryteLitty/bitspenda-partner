import { PageHeader } from '@/components/shared/PageHeader';
import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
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
import * as apiKeysApi from '@/api/api-keys';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { cn } from '@/lib/utils';
import { IS_SANDBOX, TEST_MODE_AVAILABLE } from '@/lib/sandbox';
import * as kybApi from '@/api/kyb';
import type { APIKey, APIKeyScope, CreateAPIKeyResponse } from '@/types/api-key';
import { Plus, Trash2, AlertCircle, Fingerprint, Smartphone, Pencil } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ClientID, EditKeyDialog, KeyBadges, KeySettingsFields, NewSecretsPanel } from './KeySecurity';
import { parseIPList, settingsToRequest, type KeySettings } from './keySecurityRules';

type Issued = { title: string; clientId?: string; clientSecret?: string; legacyKey?: string };

function ErrorNote({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
      <AlertCircle className="h-4 w-4 shrink-0" />
      {message}
    </div>
  );
}

export function APIKeysPage() {
  const [keys, setKeys] = useState<APIKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [passkeyEnabled, setPasskeyEnabled] = useState(false);
  // Live keys wait for business verification; test mode has its own keys.
  const [verified, setVerified] = useState(true);
  // Per-key security, when the API offers it.
  const [scopes, setScopes] = useState<APIKeyScope[]>([]);
  const [securityOn, setSecurityOn] = useState(false);

  // Creating a key: one form, then a short confirm step.
  const [createStep, setCreateStep] = useState<'closed' | 'form' | 'confirm'>('closed');
  const [newKeyName, setNewKeyName] = useState('');
  const [newSettings, setNewSettings] = useState<KeySettings>({ scopes: [], ipText: '', expiry: '' });
  const [verifyMethod, setVerifyMethod] = useState<'totp' | 'passkey'>('totp');
  const [totpCode, setTotpCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [issued, setIssued] = useState<Issued | null>(null);
  const [editing, setEditing] = useState<APIKey | null>(null);

  const [revoking, setRevoking] = useState<string | null>(null);
  const [revokeDialogOpen, setRevokeDialogOpen] = useState(false);
  const [keyToRevoke, setKeyToRevoke] = useState<APIKey | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [keysData, apiKeysMfaStatus, authMfaStatus, scopeData] = await Promise.all([
        apiKeysApi.listAPIKeys(true),
        apiKeysApi.checkMFAStatus(),
        // The sandbox holds no 2FA of its own (and refuses the call); it asks for no factor.
        IS_SANDBOX ? Promise.resolve({ totp_enabled: false, passkey_enabled: false }) : authApi.getMFAStatus(),
        apiKeysApi.listScopes(),
      ]);
      // A failed read leaves the button: the API still refuses a key before verification.
      const kyb = IS_SANDBOX ? null : await kybApi.getKYBStatus().catch(() => null);
      setVerified(!kyb || kyb.can_transact);
      setKeys(keysData);
      setScopes(scopeData.scopes);
      setSecurityOn(scopeData.security);
      setMfaEnabled(apiKeysMfaStatus.mfa_enabled);
      setTotpEnabled(authMfaStatus.totp_enabled);
      setPasskeyEnabled(authMfaStatus.passkey_enabled);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setNewKeyName('');
    setNewSettings({ scopes: scopes.map((s) => s.scope), ipText: '', expiry: '' });
    setTotpCode('');
    setCreateError('');
    setVerifyMethod(passkeyEnabled && !totpEnabled ? 'passkey' : 'totp');
    setCreateStep('form');
  };

  const closeCreate = () => {
    setCreateStep('closed');
    setTotpCode('');
    setCreateError('');
  };

  const toConfirm = () => {
    if (!newKeyName.trim()) return setCreateError('Enter a key name');
    if (securityOn && newSettings.scopes.length === 0) return setCreateError('Choose at least one permission');
    setCreateError('');
    setCreateStep('confirm');
  };

  // What the new key may do; sent only when the API offers per-key security.
  const newKeySecurity = () => {
    if (!securityOn) return {};
    const { scopes: s, allowed_ips, expires_at } = settingsToRequest(newSettings);
    return { scopes: s, allowed_ips, ...(expires_at ? { expires_at } : {}) };
  };

  const created = (result: CreateAPIKeyResponse) => {
    setIssued({ title: `API key created: ${result.name}`, clientId: result.client_id, clientSecret: result.client_secret, legacyKey: result.key });
    closeCreate();
    loadData();
  };

  const createWithTOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totpCode.length !== 6) return setCreateError('Enter a 6-digit code');
    setCreating(true);
    setCreateError('');
    try {
      created(await apiKeysApi.createAPIKey({ name: newKeyName.trim(), totp_code: totpCode, ...newKeySecurity() }));
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  // Test mode asks for no second factor: the member arrived from a live sign-in that passed
  // its own, and test keys move no money.
  const createTestKey = async () => {
    setCreating(true);
    setCreateError('');
    try {
      created(await apiKeysApi.createAPIKey({ name: newKeyName.trim(), ...newKeySecurity() }));
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const createWithPasskey = async () => {
    setCreating(true);
    setCreateError('');
    try {
      const { options } = await apiKeysApi.passkeyChallenge();
      const credential = await navigator.credentials.get({ publicKey: options });
      if (!credential) {
        setCreateError('Passkey verification cancelled');
        return;
      }
      created(await apiKeysApi.createAPIKeyWithPasskey(newKeyName.trim(), credential as PublicKeyCredential, newKeySecurity()));
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const openRevokeDialog = (key: APIKey) => {
    setKeyToRevoke(key);
    setRevokeDialogOpen(true);
  };

  const handleRevoke = async () => {
    if (!keyToRevoke) return;
    setRevoking(keyToRevoke.id);
    setRevokeDialogOpen(false);
    try {
      await apiKeysApi.revokeAPIKey(keyToRevoke.id);
      loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRevoking(null);
      setKeyToRevoke(null);
    }
  };

  const formatDate = (dateStr: string) => formatDistanceToNow(new Date(dateStr), { addSuffix: true });

  const activeKeys = keys.filter((k) => !k.is_revoked);
  const revokedKeys = keys.filter((k) => k.is_revoked);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  const ipCount = parseIPList(newSettings.ipText).length;
  const permissionText =
    newSettings.scopes.length === scopes.length ? 'Full access' : newSettings.scopes.join(', ') || 'None';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader title="API Keys" description="Manage API access" />
        {mfaEnabled && verified && createStep === 'closed' && !issued && (
          <Button onClick={openCreate} size="sm">
            <Plus className="mr-1 h-4 w-4" />
            New Key
          </Button>
        )}
      </div>

      {error && <ErrorNote message={error} />}

      {!verified && (
        <div className="rounded-lg border border-warning/25 bg-warning-subtle p-4">
          <p className="text-sm font-medium text-warning-subtle-foreground">Live API keys turn on once your business is verified</p>
          <p className="mt-1 text-sm text-warning-subtle-foreground">
            {TEST_MODE_AVAILABLE
              ? 'Meanwhile, switch on Test mode at the top of the page to create test keys and build your integration with test data.'
              : 'Complete your business verification to create live keys.'}
          </p>
          <Link to="/kyb" className={buttonVariants({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
            Verify your business
          </Link>
        </div>
      )}

      {verified && !mfaEnabled && (
        <div className="rounded-lg border border-warning/25 bg-warning-subtle p-4">
          <p className="text-sm font-medium text-warning-subtle-foreground">MFA required</p>
          <p className="mt-1 text-sm text-warning-subtle-foreground">Enable two-factor authentication or a passkey to create API keys.</p>
          <Link to="/security" className={buttonVariants({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
            Enable MFA
          </Link>
        </div>
      )}

      {issued && (
        <NewSecretsPanel
          title={issued.title}
          clientId={issued.clientId}
          clientSecret={issued.clientSecret}
          legacyKey={issued.legacyKey}
          onDone={() => setIssued(null)}
        />
      )}

      {/* Create: everything about the key on one form */}
      {createStep === 'form' && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <div>
              <h2 className="font-medium">New API key</h2>
              <p className="text-sm text-muted-foreground">
                {securityOn
                  ? "You'll get a Client ID and a client secret. Your server signs each request with the secret; you can change any of this later."
                  : 'Give it a descriptive name.'}
              </p>
            </div>
            {createError && <ErrorNote message={createError} />}
            <div className="space-y-1.5">
              <Label htmlFor="new-key-name">Key name</Label>
              <Input id="new-key-name" value={newKeyName} onChange={(e) => setNewKeyName(e.target.value)} placeholder="e.g., Production server" maxLength={255} autoFocus />
            </div>
            {securityOn && <KeySettingsFields scopes={scopes} value={newSettings} onChange={setNewSettings} idPrefix="new-key" />}
            <div className="flex gap-2">
              <Button size="sm" onClick={toConfirm} disabled={!newKeyName.trim()}>Continue</Button>
              <Button variant="outline" size="sm" onClick={closeCreate}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Confirm: a summary with Edit, and the second factor */}
      {createStep === 'confirm' && (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-medium">{IS_SANDBOX ? 'Check the test key' : "Confirm it's you"}</h2>
                <p className="text-sm text-muted-foreground">
                  {IS_SANDBOX
                    ? 'Test keys work only in test mode and move no money.'
                    : `Check the key, then confirm with your ${totpEnabled && passkeyEnabled ? 'passkey or authenticator code' : passkeyEnabled ? 'passkey' : 'authenticator code'}.`}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => { setCreateError(''); setCreateStep('form'); }}>
                <Pencil className="mr-1 h-3.5 w-3.5" />
                Edit
              </Button>
            </div>

            <dl className="grid gap-x-6 gap-y-2 rounded-lg border p-3 text-sm sm:grid-cols-[max-content_1fr]">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">{newKeyName.trim()}</dd>
              {securityOn && (
                <>
                  <dt className="text-muted-foreground">Permissions</dt>
                  <dd className="capitalize">{permissionText}</dd>
                  <dt className="text-muted-foreground">Allowed IPs</dt>
                  <dd>{ipCount ? parseIPList(newSettings.ipText).join(', ') : 'Any IP'}</dd>
                  <dt className="text-muted-foreground">Expires</dt>
                  <dd>{newSettings.expiry ? format(new Date(`${newSettings.expiry}T00:00:00`), 'PPP') : 'Never'}</dd>
                  <dt className="text-muted-foreground">Requests</dt>
                  <dd>Signed with the client secret</dd>
                </>
              )}
            </dl>

            {createError && <ErrorNote message={createError} />}

            {IS_SANDBOX ? (
              <Button size="sm" onClick={createTestKey} disabled={creating}>
                {creating ? <LoadingSpinner size="sm" /> : 'Create test key'}
              </Button>
            ) : (
              <>
            {totpEnabled && passkeyEnabled && (
              <div role="radiogroup" aria-label="Confirm with" className="inline-flex gap-1 rounded-lg border p-1">
                {([['passkey', 'Passkey', Fingerprint], ['totp', 'Authenticator code', Smartphone]] as const).map(([m, label, Icon]) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={verifyMethod === m}
                    onClick={() => { setVerifyMethod(m); setCreateError(''); }}
                    className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors', verifyMethod === m ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                ))}
              </div>
            )}

            {verifyMethod === 'totp' ? (
              <form onSubmit={createWithTOTP} className="flex flex-wrap items-end gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="new-key-totp">6-digit code</Label>
                  <Input
                    id="new-key-totp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="w-[150px] text-center tracking-widest"
                    autoFocus
                  />
                </div>
                <Button type="submit" size="sm" disabled={creating || totpCode.length !== 6}>
                  {creating ? <LoadingSpinner size="sm" /> : 'Create key'}
                </Button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={createWithPasskey} disabled={creating}>
                {creating ? <LoadingSpinner size="sm" /> : <><Fingerprint className="mr-1 h-4 w-4" />Confirm with your passkey</>}
              </Button>
              <p className="text-xs text-muted-foreground">Uses a passkey you already added on this site, then creates the key. No passkey here? Use an authenticator code.</p>
              </div>
            )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className={revokedKeys.length === 0 ? 'lg:col-span-2' : ''}>
          <CardContent className="pt-6">
            <h2 className="mb-4 font-medium">Active Keys ({activeKeys.length})</h2>
            {activeKeys.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No active API keys</p>
            ) : (
              <div className="space-y-3">
                {activeKeys.map((key) => (
                  <div key={key.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-medium">{key.name}</span>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {key.client_id ? <ClientID value={key.client_id} /> : <code className="rounded bg-muted px-1.5 py-0.5">{key.key_prefix}...</code>}
                        <span>Created {formatDate(key.created_at)}</span>
                        {key.last_used_at && <span>Used {formatDate(key.last_used_at)}{key.last_used_ip ? ` from ${key.last_used_ip}` : ''}</span>}
                      </div>
                      <KeyBadges apiKey={key} />
                    </div>
                    {securityOn && (
                      <Button variant="ghost" size="sm" onClick={() => setEditing(key)} aria-label={`Edit API key ${key.name}`} title="Edit key" className="shrink-0">
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openRevokeDialog(key)}
                      disabled={revoking === key.id}
                      aria-label={`Revoke API key ${key.name}`}
                      title="Revoke key"
                      className="shrink-0"
                    >
                      {revoking === key.id ? <LoadingSpinner size="sm" /> : <Trash2 className="h-4 w-4 text-negative" />}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {revokedKeys.length > 0 && (
          <Card>
            <CardContent className="pt-6">
              <h2 className="mb-4 font-medium text-muted-foreground">Revoked ({revokedKeys.length})</h2>
              <div className="space-y-2">
                {revokedKeys.map((key) => (
                  <div key={key.id} className="rounded-lg border p-3 opacity-50">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium line-through">{key.name}</span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">Revoked</span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      <code className="rounded bg-muted px-1.5 py-0.5">{key.client_id ?? `${key.key_prefix}...`}</code>
                      {key.revoked_at && <span className="ml-3">Revoked {formatDate(key.revoked_at)}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {editing && (
        <EditKeyDialog
          apiKey={editing}
          scopes={scopes}
          onClose={() => setEditing(null)}
          onChanged={loadData}
          onSecret={(s) => setIssued(s)}
        />
      )}

      <AlertDialog open={revokeDialogOpen} onOpenChange={setRevokeDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke API Key</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to revoke <span className="font-medium">{keyToRevoke?.name}</span>?
              This action cannot be undone and any applications using this key will stop working.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRevoke} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Revoke Key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
