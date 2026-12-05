import { useState } from 'react';
import { AlertTriangle, Fingerprint, KeyRound, Loader2, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { ModalShell, ModalTitle } from '@/components/ui/modal';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { cn } from '@/lib/utils';

type VerificationType = 'password' | 'totp' | 'passkey';

export interface MfaStatus {
  totp_enabled: boolean;
  passkey_enabled: boolean;
}

interface VerificationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onVerified: () => void;
  title: string;
  description: string;
  mfaStatus: MfaStatus | null;
  actionText?: string;
}

/*
 * Confirmation step before destructive checkout actions.
 *
 * KNOWN GAP (reported, needs the backend): the password option is not checked
 * by any server call, the authenticator option calls the TOTP *setup* endpoint,
 * and the passkey assertion isn't sent with the action. Real step-up auth needs
 * a server endpoint that issues a short-lived token the destructive calls require.
 * Behaviour is unchanged here so users aren't locked out of these actions.
 */
export function VerificationDialog(props: VerificationDialogProps) {
  if (!props.isOpen) return null;
  return <VerificationDialogBody {...props} />;
}

function VerificationDialogBody({ onClose, onVerified, title, description, mfaStatus, actionText = 'Verify and continue' }: VerificationDialogProps) {
  const supportsPasskey = typeof window !== 'undefined' && !!(navigator.credentials && window.PublicKeyCredential);
  const [method, setMethod] = useState<VerificationType>(() =>
    mfaStatus?.passkey_enabled && supportsPasskey ? 'passkey' : mfaStatus?.totp_enabled ? 'totp' : 'password',
  );
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  const handleVerify = async () => {
    setVerifying(true);
    setError('');
    try {
      if (method === 'passkey') {
        const profile = await authApi.getProfile();
        const { options } = await authApi.passkeyChallenge(profile.email);
        const credential = await navigator.credentials.get({ publicKey: options });
        if (!credential || !(credential instanceof PublicKeyCredential)) throw new Error('Failed to get credential');
        await authApi.passkeyVerify(profile.email, credential);
      } else if (method === 'totp') {
        if (totpCode.length !== 6) {
          setError('Enter the 6-digit code');
          return;
        }
        await authApi.verifyTOTPSetup(totpCode);
      }
      onVerified();
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.name === 'NotAllowedError' ? 'Verification was cancelled' : getErrorMessage(err));
    } finally {
      setVerifying(false);
    }
  };

  const methods: { value: VerificationType; label: string; icon: React.ReactNode; show: boolean }[] = [
    { value: 'password', label: 'Password', icon: <KeyRound className="h-4 w-4" />, show: true },
    { value: 'totp', label: 'Authenticator', icon: <Smartphone className="h-4 w-4" />, show: !!mfaStatus?.totp_enabled },
    { value: 'passkey', label: 'Passkey', icon: <Fingerprint className="h-4 w-4" />, show: !!mfaStatus?.passkey_enabled && supportsPasskey },
  ];
  const visible = methods.filter((m) => m.show);

  return (
    <ModalShell onClose={onClose} locked={verifying} className="max-w-sm">
      <div className="border-b p-5">
        <div className="flex items-center gap-2">
          <AlertTriangle aria-hidden="true" className="h-5 w-5 text-warning" />
          <ModalTitle className="font-heading text-base font-semibold">{title}</ModalTitle>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="space-y-4 p-5">
        {visible.length > 1 && (
          <div role="radiogroup" aria-label="Verify with" className="grid gap-2" style={{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }}>
            {visible.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={method === m.value}
                onClick={() => setMethod(m.value)}
                className={cn('flex flex-col items-center gap-1 rounded-md border p-2 text-xs font-medium', method === m.value ? 'border-primary bg-brand-subtle' : 'border-border hover:bg-muted')}
              >
                <span aria-hidden="true">{m.icon}</span>
                {m.label}
              </button>
            ))}
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-negative/25 bg-negative-subtle p-2 text-sm text-negative-subtle-foreground">{error}</p>
        )}
        {method === 'password' && (
          <div className="space-y-2">
            <Label htmlFor="verify-password">Password</Label>
            <PasswordInput id="verify-password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
          </div>
        )}
        {method === 'totp' && (
          <div className="space-y-2">
            <Label htmlFor="verify-totp">6-digit code from your authenticator app</Label>
            <Input
              id="verify-totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="text-center font-mono tracking-widest"
              autoFocus
            />
          </div>
        )}
        {method === 'passkey' && (
          <div className="py-3 text-center">
            <Fingerprint aria-hidden="true" className="mx-auto mb-2 h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Select verify to use your passkey.</p>
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t p-4">
        <Button variant="outline" className="flex-1" onClick={onClose} disabled={verifying}>Cancel</Button>
        <Button
          variant="destructive"
          className="flex-1"
          onClick={handleVerify}
          disabled={verifying || (method === 'password' && !password) || (method === 'totp' && totpCode.length !== 6)}
        >
          {verifying ? <Loader2 aria-label="Verifying" className="h-4 w-4 animate-spin" /> : actionText}
        </Button>
      </div>
    </ModalShell>
  );
}
