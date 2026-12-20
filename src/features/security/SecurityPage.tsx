import { useState, useEffect } from 'react';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { Trash2, Plus, Copy, Check, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import { DangerZone } from './DangerZone';

function supportsWebAuthn(): boolean {
  return !!(navigator.credentials && window.PublicKeyCredential);
}

export function SecurityPage() {
  const [mfaStatus, setMfaStatus] = useState<{ totp_enabled: boolean; passkey_enabled: boolean } | null>(null);
  const [passkeys, setPasskeys] = useState<authApi.PasskeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showMFASetup, setShowMFASetup] = useState(false);
  const [mfaSetupData, setMfaSetupData] = useState<authApi.TOTPSetupResponse | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);
  const [showBackupCodes, setShowBackupCodes] = useState(false);
  const [backupCodesCopied, setBackupCodesCopied] = useState(false);
  const [showDisableMFA, setShowDisableMFA] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');

  // Adding a passkey or turning on two-factor needs proof it is the admin: their password, or,
  // once the account has a passkey, that passkey (the browser asks for it).
  const [confirmPassword, setConfirmPassword] = useState('');
  // With the password, a code from the authenticator app when the account has one: a stolen
  // password alone must not be enough to add a passkey.
  const [confirmCode, setConfirmCode] = useState('');

  const [passkeyName, setPasskeyName] = useState('');
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [showAddPasskey, setShowAddPasskey] = useState(false);

  const supportsPasskey = supportsWebAuthn();
  const confirmsWithPasskey = passkeys.length > 0;
  const needsPassword = !confirmsWithPasskey;
  const needsCode = needsPassword && !!mfaStatus?.totp_enabled;
  const confirmation = (): Promise<authApi.Confirmation> =>
    confirmsWithPasskey
      ? authApi.confirmWithPasskey()
      : Promise.resolve(needsCode ? { password: confirmPassword, totp_code: confirmCode } : { password: confirmPassword });
  const cancelled = (err: unknown) => err instanceof Error && err.name === 'NotAllowedError';

  const loadSecurityData = async () => {
    setLoading(true);
    setError('');
    try {
      const [status, passkeysData] = await Promise.all([
        authApi.getMFAStatus(),
        authApi.listPasskeys(),
      ]);
      setMfaStatus(status);
      setPasskeys(passkeysData.passkeys);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSecurityData();
  }, []);

  const handleSetupMFA = async () => {
    setMfaLoading(true);
    setError('');
    try {
      const data = await authApi.setupTOTP();
      setMfaSetupData(data);
      setShowMFASetup(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setMfaLoading(false);
    }
  };

  const handleVerifyMFA = async () => {
    if (verifyCode.length !== 6) return;
    setMfaLoading(true);
    setError('');
    try {
      await authApi.verifyTOTPSetup(verifyCode, await confirmation());
      setConfirmPassword('');
      setShowBackupCodes(true);
      toast.success('MFA enabled');
    } catch (err) {
      setError(cancelled(err) ? 'Passkey confirmation was cancelled' : getErrorMessage(err));
    } finally {
      setMfaLoading(false);
    }
  };

  const handleBackupCodesDone = () => {
    setShowMFASetup(false);
    setShowBackupCodes(false);
    setMfaSetupData(null);
    setVerifyCode('');
    loadSecurityData();
  };

  const handleCopyBackupCodes = () => {
    if (mfaSetupData?.backup_codes) {
      navigator.clipboard.writeText(mfaSetupData.backup_codes.join('\n')).then(
        () => {
          setBackupCodesCopied(true);
          toast.success('Backup codes copied', { description: 'Store them somewhere safe, like a password manager.' });
          setTimeout(() => setBackupCodesCopied(false), 2000);
        },
        () => toast.error("Couldn't copy the backup codes", { description: 'Select them and copy manually.' }),
      );
    }
  };

  const handleDisableMFA = async () => {
    if (!disablePassword) return;
    setMfaLoading(true);
    setError('');
    try {
      await authApi.disableTOTP(disablePassword);
      setShowDisableMFA(false);
      setDisablePassword('');
      toast.success('MFA disabled');
      loadSecurityData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setMfaLoading(false);
    }
  };

  const handleAddPasskey = async () => {
    if (!passkeyName.trim()) {
      setError('Enter a name for this passkey');
      return;
    }
    setPasskeyLoading(true);
    setError('');
    try {
      const { options } = await authApi.registerPasskeyStart(await confirmation());
      const credential = await navigator.credentials.create({ publicKey: options });

      if (!credential || !(credential instanceof PublicKeyCredential)) {
        throw new Error('Failed to create credential');
      }

      await authApi.registerPasskeyFinish(passkeyName, credential);
      setShowAddPasskey(false);
      setPasskeyName('');
      setConfirmPassword('');
      setConfirmCode('');
      toast.success('Passkey added');
      loadSecurityData();
    } catch (err) {
      if (cancelled(err)) {
        setError('Registration was cancelled');
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleDeletePasskey = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}"? You'll confirm with one of your passkeys.`)) return;
    try {
      await authApi.deletePasskey(id, await authApi.confirmWithPasskey());
      toast.success('Passkey deleted');
      loadSecurityData();
    } catch (err) {
      toast.error(cancelled(err) ? 'Passkey confirmation was cancelled' : getErrorMessage(err));
    }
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
      <PageHeader title="Security" description="Manage authentication methods" />

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* MFA */}
        <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-medium">Two-Factor Authentication</h2>
              <p className="text-sm text-muted-foreground">Extra security for your account</p>
            </div>
            {!showMFASetup && !showDisableMFA && (
              <div className="flex items-center gap-3">
                <span className={`text-xs font-medium px-2 py-1 rounded ${mfaStatus?.totp_enabled ? 'bg-positive-subtle text-positive' : 'bg-muted text-muted-foreground'}`}>
                  {mfaStatus?.totp_enabled ? 'Enabled' : 'Disabled'}
                </span>
                {mfaStatus?.totp_enabled ? (
                  <Button variant="destructive" size="sm" onClick={() => setShowDisableMFA(true)}>
                    Disable
                  </Button>
                ) : (
                  <Button size="sm" onClick={handleSetupMFA} disabled={mfaLoading}>
                    {mfaLoading ? <LoadingSpinner size="sm" /> : 'Enable'}
                  </Button>
                )}
              </div>
            )}
          </div>

          {showMFASetup && (
            showBackupCodes ? (
              <div className="space-y-4 pt-4 border-t">
                <div className="p-4 rounded-lg bg-positive-subtle border border-positive/25">
                  <p className="text-sm font-medium text-positive-subtle-foreground mb-3">Save your backup codes</p>
                  <div className="bg-card p-3 rounded font-mono text-sm grid grid-cols-2 gap-1 border">
                    {mfaSetupData?.backup_codes.map((code, i) => (
                      <div key={i}>{code}</div>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={handleCopyBackupCodes}>
                    {backupCodesCopied ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
                    {backupCodesCopied ? 'Copied' : 'Copy'}
                  </Button>
                  <Button size="sm" onClick={handleBackupCodesDone}>Done</Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 pt-4 border-t">
                <div className="flex flex-col items-center gap-3">
                  {mfaSetupData?.qr_code_url && (
                    // Rendered in the browser: the otpauth URI contains the TOTP secret and must
                    // never be sent to a third-party service.
                    <div className="rounded-lg border bg-white p-2" role="img" aria-label="QR code to add BitSpenda to your authenticator app">
                      <QRCodeSVG value={mfaSetupData.qr_code_url} size={160} level="M" />
                    </div>
                  )}
                  <code className="text-xs bg-muted px-2 py-1 rounded">{mfaSetupData?.secret}</code>
                </div>
                <div className="space-y-2">
                  <Label>Verification code</Label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="text-center tracking-widest max-w-[150px]"
                  />
                </div>
                <ConfirmIdentity needsPassword={needsPassword} id="mfa-confirm-password" value={confirmPassword} onChange={setConfirmPassword} />
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => { setShowMFASetup(false); setMfaSetupData(null); setConfirmPassword(''); }}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={handleVerifyMFA} disabled={mfaLoading || verifyCode.length !== 6 || (needsPassword && !confirmPassword)}>
                    {mfaLoading ? <LoadingSpinner size="sm" /> : 'Verify'}
                  </Button>
                </div>
              </div>
            )
          )}

          {showDisableMFA && (
            <div className="space-y-4 pt-4 border-t">
              <div className="space-y-2">
                <Label>Confirm your password</Label>
                <PasswordInput
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  placeholder="Password"
                  wrapperClassName="max-w-xs"
                />
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => { setShowDisableMFA(false); setDisablePassword(''); }}>
                  Cancel
                </Button>
                <Button variant="destructive" size="sm" onClick={handleDisableMFA} disabled={mfaLoading || !disablePassword}>
                  {mfaLoading ? <LoadingSpinner size="sm" /> : 'Disable MFA'}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

        {/* Passkeys */}
        {supportsPasskey && (
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-medium">Passkeys</h2>
                  <p className="text-sm text-muted-foreground">Passwordless authentication</p>
                </div>
                {!showAddPasskey && (
                  <Button size="sm" onClick={() => setShowAddPasskey(true)}>
                    <Plus className="h-4 w-4 mr-1" />
                    Add
                  </Button>
                )}
              </div>

              {passkeys.length > 0 && (
                <div className="space-y-2">
                  {passkeys.map((passkey) => (
                    <div key={passkey.id} className="flex items-center justify-between p-3 rounded-lg border">
                      <div>
                        <p className="text-sm font-medium">{passkey.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Added {formatDate(passkey.created_at)}
                        </p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => handleDeletePasskey(passkey.id, passkey.name)} aria-label={`Delete passkey ${passkey.name}`} title="Delete passkey">
                        <Trash2 className="h-4 w-4 text-negative" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {showAddPasskey && (
                <div className="space-y-4 pt-4 border-t">
                  <div className="space-y-2">
                    <Label htmlFor="passkey-name">Passkey name</Label>
                    <Input
                      id="passkey-name"
                      value={passkeyName}
                      onChange={(e) => setPasskeyName(e.target.value)}
                      placeholder="e.g., MacBook Pro"
                      className="max-w-xs"
                    />
                  </div>
                  <ConfirmIdentity needsPassword={needsPassword} id="passkey-confirm-password" value={confirmPassword} onChange={setConfirmPassword} />
                  {needsCode && (
                    <div className="space-y-2">
                      <Label htmlFor="passkey-confirm-code">Code from your authenticator app</Label>
                      <Input
                        id="passkey-confirm-code"
                        value={confirmCode}
                        onChange={(e) => setConfirmCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="123456"
                        className="max-w-[10rem] font-mono tracking-widest"
                      />
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => { setShowAddPasskey(false); setPasskeyName(''); setConfirmPassword(''); setConfirmCode(''); }}>
                      Cancel
                    </Button>
                    <Button size="sm" onClick={handleAddPasskey} disabled={passkeyLoading || !passkeyName.trim() || (needsPassword && !confirmPassword) || (needsCode && confirmCode.length !== 6)}>
                      {passkeyLoading ? <LoadingSpinner size="sm" /> : 'Register'}
                    </Button>
                  </div>
                </div>
              )}

              {passkeys.length === 0 && !showAddPasskey && (
                <p className="text-sm text-muted-foreground">No passkeys registered</p>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <DangerZone />
    </div>
  );
}

/** Asks for the admin's password, or says their passkey will be asked for, before a sign-in change. */
function ConfirmIdentity({ needsPassword, id, value, onChange }: { needsPassword: boolean; id: string; value: string; onChange: (value: string) => void }) {
  if (!needsPassword) {
    return <p className="text-xs text-muted-foreground">You'll confirm it's you with one of your passkeys.</p>;
  }
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Confirm your password</Label>
      <PasswordInput id={id} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="current-password" wrapperClassName="max-w-xs" />
    </div>
  );
}
