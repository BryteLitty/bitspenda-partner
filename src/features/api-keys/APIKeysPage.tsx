import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import * as apiKeysApi from '@/api/api-keys';
import { getErrorMessage } from '@/api/client';
import type { APIKey, CreateAPIKeyResponse } from '@/types/api-key';
import { Plus, Trash2, Copy, Check, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

export function APIKeysPage() {
  const [keys, setKeys] = useState<APIKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mfaEnabled, setMfaEnabled] = useState<boolean | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createStep, setCreateStep] = useState<'name' | 'verify'>('name');
  const [newKeyName, setNewKeyName] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [newKey, setNewKey] = useState<CreateAPIKeyResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const [revoking, setRevoking] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [keysData, mfaStatus] = await Promise.all([
        apiKeysApi.listAPIKeys(true),
        apiKeysApi.checkMFAStatus(),
      ]);
      setKeys(keysData);
      setMfaEnabled(mfaStatus);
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
    setNewKeyName('');
    setTotpCode('');
    setCreateError('');
  };

  const handleCreate = async (e: React.FormEvent) => {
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

  const handleRevoke = async (id: string) => {
    if (!confirm('Revoke this API key? This cannot be undone.')) return;

    setRevoking(id);
    try {
      await apiKeysApi.revokeAPIKey(id);
      loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRevoking(null);
    }
  };

  const copyToClipboard = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
        <div>
          <h1 className="text-2xl font-semibold">API Keys</h1>
          <p className="text-sm text-muted-foreground">Manage API access</p>
        </div>
        {mfaEnabled && !showCreate && !newKey && (
          <Button onClick={() => setShowCreate(true)} size="sm">
            <Plus className="mr-1 h-4 w-4" />
            New Key
          </Button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* MFA Required */}
      {mfaEnabled === false && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-medium text-amber-800">MFA required</p>
          <p className="text-sm text-amber-700 mt-1">Enable two-factor authentication to create API keys.</p>
          <Link to="/security">
            <Button variant="outline" size="sm" className="mt-3">
              Enable MFA
            </Button>
          </Link>
        </div>
      )}

      {/* New Key Created */}
      {newKey && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 space-y-3">
          <div>
            <p className="text-sm font-medium text-green-800">API key created</p>
            <p className="text-sm text-green-700">Copy it now. You won't see it again.</p>
          </div>
          <div>
            <p className="text-xs text-green-700 mb-1">Name: {newKey.name}</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded bg-white px-3 py-2 font-mono text-sm border overflow-x-auto">
                {showKey ? newKey.key : '•'.repeat(40)}
              </code>
              <Button size="icon" variant="outline" onClick={() => setShowKey(!showKey)}>
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              <Button size="icon" variant="outline" onClick={() => copyToClipboard(newKey.key)}>
                {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => { setNewKey(null); setShowKey(false); }}>
            Done
          </Button>
        </div>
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
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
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
            <div className="flex gap-2">
              <Button
                disabled={!newKeyName.trim()}
                onClick={() => { setCreateError(''); setCreateStep('verify'); }}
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

      {/* Create Form - Step 2 */}
      {showCreate && createStep === 'verify' && (
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div>
              <h2 className="font-medium">Verify Identity</h2>
              <p className="text-sm text-muted-foreground">Enter your authenticator code</p>
            </div>
            {createError && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {createError}
              </div>
            )}
            <form onSubmit={handleCreate} className="space-y-4">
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
                        {key.last_used_at && <span>Used {formatDate(key.last_used_at)}</span>}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRevoke(key.id)}
                      disabled={revoking === key.id}
                      className="shrink-0"
                    >
                      {revoking === key.id ? <LoadingSpinner size="sm" /> : <Trash2 className="h-4 w-4 text-red-500" />}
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
                      <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">Revoked</span>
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
    </div>
  );
}
