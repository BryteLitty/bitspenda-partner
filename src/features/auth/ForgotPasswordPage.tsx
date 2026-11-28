import { useState } from 'react';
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await authApi.forgotPassword({ email });
      setSuccess(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-2 mb-8">
          <img src="/logo.png" alt="BitSpenda Partner" className="h-10 w-10" />
          <span className="text-2xl font-bold">BitSpenda Partner</span>
        </div>

        <div className="bg-card rounded-xl border p-6 ">
          {success ? (
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-positive-subtle">
                <CheckCircle className="h-6 w-6 text-positive" />
              </div>
              <h1 className="text-xl font-semibold mb-2">Check your email</h1>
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
                <h1 className="text-xl font-semibold">Forgot password?</h1>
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
                <Button type="submit" className="w-full" disabled={loading || !email}>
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
        </div>
      </div>
    </div>
  );
}
