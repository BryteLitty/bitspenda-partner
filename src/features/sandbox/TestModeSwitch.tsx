import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { getErrorMessage } from '@/api/client';
import { buttonVariants } from '@/components/ui/button-variants';
import { IN_APP_TEST_MODE, IS_SANDBOX_BUILD, LIVE_DASHBOARD_URL, TEST_MODE_AVAILABLE } from '@/lib/sandbox';
import { enterTestMode, leaveTestMode } from './testMode';

/** Header toggle between live and test mode, inside the same dashboard. Hidden where the
 *  sandbox isn't set up. */
export function TestModeSwitch() {
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  if (IS_SANDBOX_BUILD) {
    return (
      <a href={`${LIVE_DASHBOARD_URL}/dashboard`} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'gap-1.5')} title="Back to live">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-brand" />
        Test mode on
      </a>
    );
  }
  if (!TEST_MODE_AVAILABLE || unavailable) return null;

  const on = IN_APP_TEST_MODE;
  const toggle = async () => {
    setBusy(true);
    try {
      if (on) await leaveTestMode();
      else await enterTestMode();
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (!on && status === 404) {
        setUnavailable(true);
        toast.error("Test mode isn't available yet.");
      } else {
        toast.error(getErrorMessage(err));
      }
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={toggle}
      disabled={busy}
      title={on ? 'Leave test mode and go back to live' : 'Switch to test mode: test data, no real money'}
      className="inline-flex items-center gap-2 rounded-md px-2 py-1 text-sm font-medium hover:bg-accent disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={cn('relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors', on ? 'bg-brand' : 'bg-muted-foreground/30')}
      >
        <span className={cn('inline-block h-3 w-3 rounded-full bg-white shadow transition-transform', on ? 'translate-x-3.5' : 'translate-x-0.5')} />
      </span>
      <span className="hidden sm:inline">{busy ? (on ? 'Leaving test mode…' : 'Opening test mode…') : 'Test mode'}</span>
    </button>
  );
}
