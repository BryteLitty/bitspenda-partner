import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthShell } from '@/components/brand/AuthShell';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import * as sandboxApi from '@/api/sandbox';
import { LIVE_DASHBOARD_URL, passFromHash } from '@/lib/sandbox';

/** Sandbox landing page for the live dashboard's Test mode switch: trades the one-use pass in
 *  the URL fragment for a test-mode session. */
export function SandboxHandoffPage() {
  const navigate = useNavigate();
  const signIn = useAuthStore((s) => s.signIn);
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // a pass is spent on first use: never send it twice
    started.current = true;
    const pass = passFromHash(window.location.hash);
    // The pass leaves the address bar and history straight away.
    window.history.replaceState(null, '', window.location.pathname);
    if (!pass) {
      setFailed(true);
      return;
    }
    sandboxApi.signInWithPass(pass).then(
      ({ access_token, refresh_token }) => {
        signIn(access_token, refresh_token);
        navigate('/dashboard', { replace: true });
      },
      () => setFailed(true),
    );
  }, [navigate, signIn]);

  return (
    <AuthShell footnote="Test mode: no real money moves">
      <div className="glass-strong glass-sheen mx-auto w-full max-w-sm rounded-2xl p-8 text-center">
        {failed ? (
          <>
            <h1 className="font-heading text-xl font-semibold">That test-mode link didn't work</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Links into test mode work once and only for a minute. Open test mode again from your live dashboard.
            </p>
            <a href={`${LIVE_DASHBOARD_URL}/dashboard`} className={cn(buttonVariants(), 'mt-6 w-full')}>
          Go to the live dashboard
        </a>
          </>
        ) : (
          <div role="status" className="flex flex-col items-center gap-3">
            <LoadingSpinner />
            <p className="text-sm text-muted-foreground">Opening test mode…</p>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
