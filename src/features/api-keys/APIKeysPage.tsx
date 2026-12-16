import { PageHeader } from '@/components/shared/PageHeader';
import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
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
import type { APIKey, APIKeyScope, CreateAPIKeyResponse } from '@/types/api-key';
import { Plus, Trash2, AlertCircle, Fingerprint, Smartphone, ShieldCheck } from 'lucide-react';
import { KeyBadges, KeySecurityDialog, NewSecretsPanel } from './KeySecurity';
import { formatDistanceToNow } from 'date-fns';

export function APIKeysPage() {
  const [keys, setKeys] = useState<APIKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [passkeyEnabled, setPasskeyEnabled] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [createStep, setCreateStep] = useState<'name' | 'method' | 'verify'>('name');
  const [verifyMethod, setVerifyMethod] = useState<'totp' | 'passkey'>('totp');
  const [newKeyName, setNewKeyName] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [newKey, setNewKey] = useState<CreateAPIKeyResponse | null>(null);
  // Per-key security, when the API offers it.
  const [scopes, setScopes] = useState<APIKeyScope[]>([]);
  const [securityOn, setSecurityOn] = useState(false);
  const [newScopes, setNewScopes] = useState<string[]>([]);
  const [newRequireSig, setNewRequireSig] = useState(true);
  const [securityKey, setSecurityKey] = useState<APIKey | null>(null);
  const [secrets, setSecrets] = useState<{ title: string; created?: CreateAPIKeyResponse; signingSecret?: string } | null>(null);

  const [revoking, setRevoking] = useState<string | null>(null);
  const [revokeDialogOpen, setRevokeDialogOpen] = useState(false);
  const [keyToRevoke, setKeyToRevoke] = useState<APIKey | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [keysData, apiKeysMfaStatus, authMfaStatus, scopeData] = await Promise.all([
        apiKeysApi.listAPIKeys(true),
        apiKeysApi.checkMFAStatus(),
        authApi.getMFAStatus(),
        apiKeysApi.listScopes(),
      ]);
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

  const resetCreateState = () => {
    setShowCreate(false);
    setCreateStep('name');
    setVerifyMethod('totp');
    setNewKeyName('');
    setTotpCode('');
    setCreateError('');
    setNewScopes(scopes.map((s) => s.scope));
    setNewRequireSig(true);
  };

  // What the new key may do; sent only when the API offers per-key security.
  const newKeySecurity = () => (securityOn ? { scopes: newScopes, require_signature: newRequireSig } : {});

  const handleCreateWithTOTP = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newKeyName.trim()) {
      setCreateError('Enter a key name');
      return;
    }
    if (totpCode.length !== 6) {
      setCreateError('Enter a 6-digit code');
      return;
    }

    setCreating(true);
    setCreateError('');

    try {
      const result = await apiKeysApi.createAPIKey({
        name: newKeyName,
        totp_code: totpCode,
        ...newKeySecurity(),
      });
      setNewKey(result);
      resetCreateState();
      loadData();
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleCreateWithPasskey = async () => {
    if (!newKeyName.trim()) {
      setCreateError('Enter a key name');
      return;
    }

    setCreating(true);
    setCreateError('');

    try {
      const { options } = await apiKeysApi.passkeyChallenge();
      const credential = await navigator.credentials.get({ publicKey: options });
      if (!credential) {
        setCreateError('Passkey verification cancelled');
        setCreating(false);
        return;
      }
      const result = await apiKeysApi.createAPIKeyWithPasskey(newKeyName, credential as PublicKeyCredential, newKeySecurity());
      setNewKey(result);
      resetCreateState();
      loadData();
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const proceedToVerify = () => {
    setCreateError('');
    if (securityOn && newScopes.length === 0) {
      setCreateError('Choose at least one permission');
      return;
    }
    if (totpEnabled && passkeyEnabled) {
      setCreateStep('method');
    } else if (passkeyEnabled) {
      setVerifyMethod('passkey');
      setCreateStep('verify');
    } else {
      setVerifyMethod('totp');
      setCreateStep('verify');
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

  const formatDate = (dateStr: string) => {
    return formatDistanceToNow(new Date(dateStr), { addSuffix: true });
  };

  const activeKeys = keys.filter(k => !k.is_revoked);
  const revokedKeys = keys.filter(k => k.is_revoked);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader title="API Keys" description="Manage API access" />
        {mfaEnabled && !showCreate && !newKey && (
          <Button onClick={() => { setNewScopes(scopes.map((sc) => sc.scope)); setNewRequireSig(true); setShowCreate(true); }} size="sm">
            <Plus className="mr-1 h-4 w-4" />
            New Key
          </Button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* MFA Required */}
      {!loading && !mfaEnabled && (
        <div className="rounded-lg border border-warning/25 bg-warning-subtle p-4">
          <p className="text-sm font-medium text-warning-subtle-foreground">MFA required</p>
          <p className="text-sm text-warning-subtle-foreground mt-1">Enable two-factor authentication or a passkey to create API keys.</p>
          <Link to="/security" className={buttonVariants({ variant: 'outline', size: 'sm', className: 'mt-3' })}>
            Enable MFA
          </Link>
        </div>
      )}

      {/* New Key Created */}
      {newKey && (
        <NewSecretsPanel title={`API key created: ${newKey.name}`} keyValue={newKey.key} signingSecret={newKey.signing_secret} onDone={() => setNewKey(null)} />
      )}

      {/* Secrets from a rotation or a new signing secret */}
      {secrets && (
        <NewSecretsPanel title={secrets.title} keyValue={secrets.created?.key} signingSecret={secrets.created?.signing_secret ?? secrets.signingSecret} onDone={() => setSecrets(null)} />
      )}

      {/* Create Form - Step 1 */}
      {showCreate && createStep === 'name' && (
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div>
              <h2 className="font-medium">Create API Key</h2>
              <p className="text-sm text-muted-foreground">Give it a descriptive name</p>
            </div>
            {createError && (
              <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {createError}
              </div>
            )}
            <div className="space-y-2">
              <Label>Key name</Label>
              <Input
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="e.g., Production API"
                autoFocus
              />
            </div>
            {securityOn && (
              <>
                <fieldset className="space-y-1.5">
                  <legend className="text-sm font-medium mb-1">Permissions</legend>
                  {scopes.map((sc) => (
                    <label key={sc.scope} className="flex items-start gap-2 text-sm">
                      <input type="checkbox" className="mt-0.5" checked={newScopes.includes(sc.scope)}
                        onChange={() => setNewScopes((c) => (c.includes(sc.scope) ? c.filter((x) => x !== sc.scope) : [...c, sc.scope]))} />
                      <span><code>{sc.scope}</code> <span className="text-muted-foreground">{sc.description}</span></span>
                    </label>
                  ))}
                </fieldset>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5" checked={newRequireSig} onChange={(e) => setNewRequireSig(e.target.checked)} />
                  <span>Require signed requests <span className="text-muted-foreground">(recommended). You'll get a signing secret with the key; IPs and expiry can be set after.</span></span>
                </label>
              </>
            )}
            <div className="flex gap-2">
              <Button
                disabled={!newKeyName.trim()}
                onClick={proceedToVerify}
                size="sm"
              >
                Continue
              </Button>
              <Button variant="outline" size="sm" onClick={resetCreateState}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Create Form - Step 2: Method Selection */}
      {showCreate && createStep === 'method' && (
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div>
              <h2 className="font-medium">Choose Verification Method</h2>
              <p className="text-sm text-muted-foreground">How would you like to verify your identity?</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => { setVerifyMethod('passkey'); setCreateStep('verify'); }}
                className="flex items-center gap-3 p-4 rounded-lg border-2 hover:border-primary hover:bg-accent transition-colors text-left"
              >
                <Fingerprint className="h-6 w-6 text-brand-text" />
                <div>
                  <p className="font-medium">Passkey</p>
                  <p className="text-xs text-muted-foreground">Use biometrics or security key</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => { setVerifyMethod('totp'); setCreateStep('verify'); }}
                className="flex items-center gap-3 p-4 rounded-lg border-2 hover:border-primary hover:bg-accent transition-colors text-left"
              >
                <Smartphone className="h-6 w-6 text-brand-text" />
                <div>
                  <p className="font-medium">Authenticator App</p>
                  <p className="text-xs text-muted-foreground">Enter 6-digit code</p>
                </div>
              </button>
            </div>
            <Button variant="outline" size="sm" onClick={() => setCreateStep('name')}>
              Back
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Create Form - Step 3: Verify with TOTP */}
      {showCreate && createStep === 'verify' && verifyMethod === 'totp' && (
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div>
              <h2 className="font-medium">Verify Identity</h2>
              <p className="text-sm text-muted-foreground">Enter your authenticator code</p>
            </div>
            {createError && (
              <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {createError}
              </div>
            )}
            <form onSubmit={handleCreateWithTOTP} className="space-y-4">
              <div className="space-y-2">
                <Label>6-digit code</Label>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="max-w-[150px] text-center tracking-widest"
                  autoFocus
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={creating || totpCode.length !== 6} size="sm">
                  {creating ? <LoadingSpinner size="sm" /> : 'Create Key'}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setCreateStep('name')}>
                  Back
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Create Form - Step 3: Verify with Passkey */}
      {showCreate && createStep === 'verify' && verifyMethod === 'passkey' && (
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div>
              <h2 className="font-medium">Verify Identity</h2>
              <p className="text-sm text-muted-foreground">Use your passkey to continue</p>
            </div>
            {createError && (
              <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {createError}
              </div>
            )}
            <div className="flex flex-col items-center py-4">
              <Fingerprint className="h-12 w-12 text-brand-text mb-3" />
              <p className="text-sm text-muted-foreground text-center">
                Click the button below and follow your browser's prompts
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleCreateWithPasskey} disabled={creating} size="sm">
                {creating ? <LoadingSpinner size="sm" /> : 'Verify with Passkey'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateStep('name')}>
                Back
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Active Keys */}
        <Card className={revokedKeys.length === 0 ? 'lg:col-span-2' : ''}>
          <CardContent className="pt-6">
            <h2 className="font-medium mb-4">Active Keys ({activeKeys.length})</h2>
            {activeKeys.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No active API keys</p>
            ) : (
              <div className="space-y-3">
                {activeKeys.map((key) => (
                  <div key={key.id} className="flex items-center justify-between p-3 rounded-lg border">
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-sm">{key.name}</span>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-muted-foreground">
                        <code className="bg-muted px-1.5 py-0.5 rounded">{key.key_prefix}...</code>
                        <span>Created {formatDate(key.created_at)}</span>
                        {key.last_used_at && <span>Used {formatDate(key.last_used_at)}{key.last_used_ip ? ` from ${key.last_used_ip}` : ''}</span>}
                      </div>
                      <KeyBadges apiKey={key} />
                    </div>
                    {securityOn && (
                      <Button variant="ghost" size="sm" onClick={() => setSecurityKey(key)} aria-label={`Security settings for ${key.name}`} title="Security" className="shrink-0">
                        <ShieldCheck className="h-4 w-4" />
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

        {/* Revoked Keys */}
        {revokedKeys.length > 0 && (
          <Card>
            <CardContent className="pt-6">
              <h2 className="font-medium mb-4 text-muted-foreground">Revoked ({revokedKeys.length})</h2>
              <div className="space-y-2">
                {revokedKeys.map((key) => (
                  <div key={key.id} className="p-3 rounded-lg border opacity-50">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm line-through">{key.name}</span>
                      <span className="text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded">Revoked</span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      <code className="bg-muted px-1.5 py-0.5 rounded">{key.key_prefix}...</code>
                      {key.revoked_at && <span className="ml-3">Revoked {formatDate(key.revoked_at)}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {securityKey && (
        <KeySecurityDialog
          apiKey={securityKey}
          scopes={scopes}
          onClose={() => setSecurityKey(null)}
          onChanged={loadData}
          onSecrets={setSecrets}
        />
      )}

      {/* Revoke Confirmation Dialog */}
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
