import { useState } from 'react';
import { Turnstile } from '@/components/shared/Turnstile';
import { turnstileEnabled } from '@/lib/turnstile';
import { AuthShell } from '@/components/brand/AuthShell';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { ArrowLeft, CheckCircle } from 'lucide-react';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const [botToken, setBotToken] = useState('');
  const [botReset, setBotReset] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await authApi.forgotPassword({ email }, botToken);
      setSuccess(true);
    } catch (err) {
      setError(getErrorMessage(err));
      setBotReset((n) => n + 1); // each check works once
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
          {success ? (
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-positive-subtle">
                <CheckCircle className="h-6 w-6 text-positive" />
              </div>
              <h1 className="font-heading text-2xl font-semibold tracking-tight mb-2">Check your email</h1>
              <p className="text-sm text-muted-foreground mb-6">
                If an account exists for {email}, we've sent a reset link.
              </p>
              <Link to="/login" className={buttonVariants({ variant: 'outline', className: 'w-full' })}>
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Back to Sign In
              </Link>
            </div>
          ) : (
            <>
              <div className="text-center mb-6">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">Forgot password?</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Enter your email for a reset link
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-lg bg-negative-subtle border border-negative/25 p-3 text-sm text-negative-subtle-foreground">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    autoFocus
                  />
                </div>
                <Turnstile onToken={setBotToken} resetKey={botReset} action="business_reset" />
                <Button type="submit" className="w-full" disabled={loading || !email || (turnstileEnabled && !botToken)}>
                  {loading ? <LoadingSpinner size="sm" /> : 'Send Reset Link'}
                </Button>
              </form>

              <div className="mt-4 text-center">
                <Link to="/login" className="text-sm text-brand-text hover:underline">
                  <ArrowLeft className="mr-1 inline h-3 w-3" />
                  Back to Sign In
                </Link>
              </div>
            </>
          )}
    </AuthShell>
  );
}
