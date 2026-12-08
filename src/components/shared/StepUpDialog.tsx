import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Fingerprint, Loader2, ShieldCheck } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import * as authApi from '@/api/auth';
import * as stepUpApi from '@/api/stepUp';
import { getErrorMessage } from '@/api/client';
import { useAuthStore } from '@/stores/authStore';
import { StepUpCancelledError, cancelStepUp, useStepUpStore } from '@/lib/stepUp';

type Methods = { totp: boolean; passkey: boolean };

function errorText(err: unknown): string {
  if (err instanceof Error && err.name === 'NotAllowedError') return 'The passkey prompt was closed. Try again.';
  if (axios.isAxiosError(err) && err.response?.status === 503) return "Confirmation isn't available right now. Try again in a few minutes.";
  return getErrorMessage(err);
}

/*
 * The shared "Confirm it's you" dialog. The API client opens it (through useStepUpStore) just
 * before sending a money or security request; it turns an authenticator code or a passkey into
 * a one-use step-up token. Closing it cancels the request.
 */
export function StepUpDialog() {
  const request = useStepUpStore((s) => s.request);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated) cancelStepUp();
  }, [isAuthenticated, request]);

  if (!request) return null;
  return <StepUpDialogBody key={request.id} />;
}

function StepUpDialogBody() {
  const request = useStepUpStore((s) => s.request)!;
  const supportsPasskey = typeof window !== 'undefined' && !!(navigator.credentials && window.PublicKeyCredential);
  const [methods, setMethods] = useState<Methods | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'code' | 'passkey' | null>(null);
  const [error, setError] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    authApi.getMFAStatus().then(
      (s) => active && setMethods({ totp: s.totp_enabled, passkey: s.passkey_enabled }),
      // Unknown: offer both and let the server answer.
      () => active && setMethods({ totp: true, passkey: true }),
    );
    return () => {
      active = false;
    };
  }, []);

  const cancel = () => {
    if (!busy) request.reject(new StepUpCancelledError());
  };

  const confirmWithCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (code.length !== 6 || busy) return;
    setBusy('code');
    setError('');
    try {
      const { step_up_token } = await stepUpApi.stepUpWithTotp(code);
      request.resolve(step_up_token);
    } catch (err) {
      setError(errorText(err));
      setCode('');
      setBusy(null);
      codeRef.current?.focus();
    }
  };

  const confirmWithPasskey = async () => {
    if (busy) return;
    setBusy('passkey');
    setError('');
    try {
      const { step_up_token } = await stepUpApi.stepUpWithPasskey();
      request.resolve(step_up_token);
    } catch (err) {
      setError(errorText(err));
      setBusy(null);
    }
  };

  const showCode = !!methods?.totp;
  const showPasskey = !!methods?.passkey && supportsPasskey;
  const noMethod = methods !== null && !showCode && !showPasskey;

  return (
    <Dialog open onOpenChange={(open) => !open && cancel()}>
      <DialogContent
        className="max-w-sm"
        hideClose={!!busy}
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        onPointerDownOutside={(e) => busy && e.preventDefault()}
      >
        <DialogHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck aria-hidden="true" className="h-5 w-5 text-primary" />
            <DialogTitle>Confirm it's you</DialogTitle>
          </div>
          <DialogDescription>{request.action}: confirm with your authenticator app or passkey.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {error && (
            <p role="alert" className="rounded-md border border-negative/25 bg-negative-subtle p-2 text-sm text-negative-subtle-foreground">{error}</p>
          )}
          {methods === null && (
            <div className="flex justify-center py-4" role="status" aria-label="Loading">
              <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}
          {noMethod && (
            <p className="text-sm text-muted-foreground">
              Money and security actions need an authenticator app or a passkey. Set one up on the{' '}
              <a href="/security" className="font-medium text-primary underline underline-offset-2">Security page</a>, then try again.
            </p>
          )}
          {showCode && (
            <form id="step-up-code-form" onSubmit={confirmWithCode} className="space-y-2">
              <Label htmlFor="step-up-code">6-digit code from your authenticator app</Label>
              <Input
                ref={codeRef}
                id="step-up-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="text-center font-mono tracking-widest"
                readOnly={!!busy}
                autoFocus
              />
            </form>
          )}
          {showPasskey && (
            <Button type="button" variant="outline" className="w-full" onClick={confirmWithPasskey} disabled={!!busy}>
              {busy === 'passkey' ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Fingerprint aria-hidden="true" className="h-4 w-4" />}
              Use passkey
            </Button>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={cancel} disabled={!!busy}>Cancel</Button>
          {showCode && (
            <Button type="submit" form="step-up-code-form" disabled={code.length !== 6 || !!busy}>
              {busy === 'code' ? <Loader2 aria-label="Confirming" className="h-4 w-4 animate-spin" /> : 'Confirm'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
