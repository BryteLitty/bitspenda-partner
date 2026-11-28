import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { ArrowLeft, CheckCircle, XCircle } from 'lucide-react';

export function ResetPasswordPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [verifying, setVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenInfo, setTokenInfo] = useState<authApi.VerifyResetTokenResponse | null>(null);
  const [verifyError, setVerifyError] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setVerifying(false);
      setVerifyError('Invalid reset link');
      return;
    }

    const verifyToken = async () => {
      try {
        const info = await authApi.verifyResetToken(token);
        setTokenInfo(info);
        setTokenValid(true);
      } catch (err) {
        setVerifyError(getErrorMessage(err));
      } finally {
        setVerifying(false);
      }
    };

    verifyToken();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setLoading(true);

    try {
      await authApi.resetPassword({
        token: token!,
        new_password: password,
      });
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
          {verifying ? (
            <div className="flex flex-col items-center justify-center py-8">
              <LoadingSpinner />
              <p className="text-sm text-muted-foreground mt-4">Verifying link...</p>
            </div>
          ) : !tokenValid ? (
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-negative-subtle">
                <XCircle className="h-6 w-6 text-negative" />
              </div>
              <h1 className="text-xl font-semibold mb-2">Invalid Link</h1>
              <p className="text-sm text-muted-foreground mb-6">
                {verifyError || 'This reset link is invalid or has expired.'}
              </p>
              <div className="space-y-3">
                <Link to="/forgot-password" className={buttonVariants({ className: 'w-full' })}>Request New Link</Link>
                <Link to="/login" className={buttonVariants({ variant: 'outline', className: 'w-full' })}>
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                  Back to Sign In
                </Link>
              </div>
            </div>
          ) : success ? (
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-positive-subtle">
                <CheckCircle className="h-6 w-6 text-positive" />
              </div>
              <h1 className="text-xl font-semibold mb-2">Password Reset</h1>
              <p className="text-sm text-muted-foreground mb-6">
                Your password has been updated.
              </p>
              <Button className="w-full" onClick={() => navigate('/login')}>
                Continue to Sign In
              </Button>
            </div>
          ) : (
            <>
              <div className="text-center mb-6">
                <h1 className="text-xl font-semibold">Reset Password</h1>
                {tokenInfo && (
                  <p className="text-sm text-muted-foreground mt-1">
                    New password for {tokenInfo.email}
                  </p>
                )}
              </div>

              {error && (
                <div className="mb-4 rounded-lg bg-negative-subtle border border-negative/25 p-3 text-sm text-negative-subtle-foreground">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="password">New Password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={loading || !password || !confirmPassword}
                >
                  {loading ? <LoadingSpinner size="sm" /> : 'Reset Password'}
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
