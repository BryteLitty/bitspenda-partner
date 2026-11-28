import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useAuthStore } from '@/stores/authStore';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import { KeyRound, Eye, EyeOff } from 'lucide-react';

function supportsWebAuthn(): boolean {
  return !!(navigator.credentials && window.PublicKeyCredential);
}

export function LoginPage() {
  const navigate = useNavigate();
  const { setTokens } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const supportsPasskey = supportsWebAuthn();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const result = await authApi.login({ email, password });

      if (result.requires_mfa && result.mfa_token) {
        setMfaToken(result.mfa_token);
      } else if (result.access_token && result.refresh_token) {
        setTokens(result.access_token, result.refresh_token);
        navigate('/dashboard');
      } else if (result.requires_mfa_setup) {
        // This portal has no enrolment flow for a setup token yet.
        setError('Your account must set up two-factor authentication before signing in. Contact your BitSpenda account manager to finish setup.');
      } else {
        setError('Sign-in could not be completed. Please try again.');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    if (!email) {
      setError('Please enter your email first');
      return;
    }

    setPasskeyLoading(true);
    setError('');

    try {
      const { options } = await authApi.passkeyChallenge(email);
      const credential = await navigator.credentials.get({ publicKey: options });

      if (!credential || !(credential instanceof PublicKeyCredential)) {
        throw new Error('Failed to get credential');
      }

      const result = await authApi.passkeyVerify(email, credential);
      setTokens(result.access_token, result.refresh_token);
      navigate('/dashboard');
    } catch (err) {
      if (err instanceof Error && err.name === 'NotAllowedError') {
        setError('Authentication was cancelled');
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleMFAVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken) return;

    setLoading(true);
    setError('');

    try {
      const result = await authApi.verifyMFA({
        mfa_token: mfaToken,
        code: mfaCode,
      });

      setTokens(result.access_token, result.refresh_token);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen">
      {/* Left side - Image with pure orange overlay */}
      <div
        className="hidden lg:block lg:w-1/2 relative"
        style={{
          backgroundImage: `url("https://images.unsplash.com/photo-1600880292203-757bb62b4baf?w=1200&h=1600&fit=crop")`,
          backgroundPosition: 'center',
          backgroundSize: 'cover',
        }}
      >
        {/* Dark overlay */}
        <div className="absolute inset-0 bg-black/75" />

        {/* Content */}
        <div className="relative z-10 flex flex-col justify-between h-full p-12 text-card">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="BitSpenda Partner" className="h-10 w-10" />
            <span className="text-2xl font-bold">BitSpenda Partner</span>
          </div>

          {/* Main content */}
          <div className="space-y-6">
            <h1 className="text-4xl font-bold leading-tight">
              Partner with us to<br />power global payments
            </h1>
            <p className="text-card/80 text-lg max-w-md">
              Access instant cross-border payouts, real-time tracking, and seamless API integration for your business.
            </p>
          </div>

          {/* Footer */}
          <p className="text-card/50 text-sm">
            Secure payments powered by Bitcoin Lightning
          </p>
        </div>
      </div>

      {/* Right side - White background with form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-card">
        <div className="w-full max-w-md">
          {/* Logo */}
          <div className="flex justify-center mb-8">
            <img src="/logo.png" alt="BitSpenda Partner" className="h-12 w-12" />
          </div>

          <div className="bg-card rounded-2xl border p-8">
            <div className="text-center mb-8">
              <h1 className="text-2xl font-bold">
                {mfaToken ? 'Two-Factor Auth' : 'Welcome back'}
              </h1>
              <p className="text-muted-foreground mt-2">
                {mfaToken ? 'Enter your verification code' : 'Sign in to your partner dashboard'}
              </p>
            </div>

            {error && (
              <div className="mb-6 rounded-lg bg-negative-subtle border border-negative/25 p-3 text-sm text-negative-subtle-foreground">
                {error}
              </div>
            )}

            {mfaToken ? (
              <form onSubmit={handleMFAVerify} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="mfaCode">Verification Code</Label>
                  <Input
                    id="mfaCode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="text-center text-xl tracking-[0.5em] h-12"
                    autoFocus
                  />
                </div>
                <Button type="submit" className="w-full h-11" disabled={loading || mfaCode.length !== 6}>
                  {loading ? <LoadingSpinner size="sm" /> : 'Verify'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => {
                    setMfaToken(null);
                    setMfaCode('');
                  }}
                >
                  Back to login
                </Button>
              </form>
            ) : (
              <div className="space-y-6">
                <form onSubmit={handleLogin} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email address</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="h-11"
                      autoFocus
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      <Link
                        to="/forgot-password"
                        className="text-sm text-brand-text hover:underline"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="h-11 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" className="w-full h-11" disabled={loading || !email || !password}>
                    {loading ? <LoadingSpinner size="sm" /> : 'Sign In'}
                  </Button>
                </form>

                {supportsPasskey && (
                  <>
                    <div className="relative">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t" />
                      </div>
                      <div className="relative flex justify-center text-xs">
                        <span className="bg-card px-3 text-muted-foreground">or continue with</span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      className="w-full h-11"
                      onClick={handlePasskeyLogin}
                      disabled={passkeyLoading || !email}
                    >
                      {passkeyLoading ? (
                        <LoadingSpinner size="sm" />
                      ) : (
                        <>
                          <KeyRound className="mr-2 h-4 w-4" />
                          Sign in with Passkey
                        </>
                      )}
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>

          <p className="text-center text-sm text-muted-foreground mt-8 lg:hidden">
            Secure payments powered by Bitcoin Lightning
          </p>
        </div>
      </div>
    </div>
  );
}
