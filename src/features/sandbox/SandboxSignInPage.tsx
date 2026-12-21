import { AuthShell } from '@/components/brand/AuthShell';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';
import { IN_APP_TEST_MODE, LIVE_DASHBOARD_URL, setTestMode } from '@/lib/sandbox';

/** The sandbox has no sign-in of its own: members sign in on live and switch on Test mode. */
export function SandboxSignInPage() {
  return (
    <AuthShell footnote="Test mode: no real money moves">
      <div className="glass-strong glass-sheen mx-auto w-full max-w-sm rounded-2xl p-8 text-center">
        <h1 className="font-heading text-xl font-semibold">Sign in on your live dashboard</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Test mode uses your live BitSpenda account. Sign in there, then press <strong>Test mode</strong> at the top of the page.
        </p>
        {IN_APP_TEST_MODE ? (
          <button type="button" onClick={() => setTestMode(false)} className={cn(buttonVariants(), 'mt-6 w-full')}>
            Back to live
          </button>
        ) : (
          <a href={`${LIVE_DASHBOARD_URL}/login`} className={cn(buttonVariants(), 'mt-6 w-full')}>
            Go to the live dashboard
          </a>
        )}
      </div>
    </AuthShell>
  );
}
