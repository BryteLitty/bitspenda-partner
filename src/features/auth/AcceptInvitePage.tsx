import { useState } from 'react';
import { AuthShell } from '@/components/brand/AuthShell';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useAuthStore } from '@/stores/authStore';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { ArrowLeft, CheckCircle } from 'lucide-react';
import { landAfterSignIn } from '@/features/sandbox/testMode';

export function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const signIn = useAuthStore((state) => state.signIn);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!token) {
      setError('Invalid invitation link');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await authApi.acceptInvite(token, { password });

      // Auto-login if tokens are returned
      if (result.access_token && result.refresh_token) {
        signIn(result.access_token, result.refresh_token);
        await landAfterSignIn(() => navigate('/dashboard'));
      } else {
        // Fallback to success message if auto-login failed
        setSuccess(true);
      }
    } catch (err) {
      setError(getErrorMessage(err));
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
              <h1 className="font-heading text-2xl font-semibold tracking-tight mb-2">Account Created</h1>
              <p className="text-sm text-muted-foreground mb-6">
                Your account has been set up successfully.
              </p>
              <Button className="w-full" onClick={() => navigate('/login')}>
                Continue to Sign In
              </Button>
            </div>
          ) : (
            <>
              <div className="text-center mb-6">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">Accept Invitation</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Create your password to get started
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-lg bg-negative-subtle border border-negative/25 p-3 text-sm text-negative-subtle-foreground">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <PasswordInput
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoFocus
                  />
                  <p className="text-xs text-muted-foreground">
                    At least 8 characters
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <PasswordInput
                    id="confirmPassword"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={loading || !password || !confirmPassword}
                >
                  {loading ? <LoadingSpinner size="sm" /> : 'Create Account'}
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
