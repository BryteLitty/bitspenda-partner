import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';
import { getErrorMessage } from '@/api/client';
import * as sandboxApi from '@/api/sandbox';
import { IS_SANDBOX, LIVE_DASHBOARD_URL, SANDBOX_DASHBOARD_URL, sandboxHandoffURL } from '@/lib/sandbox';

/** Header switch between live and test mode. On live it signs the member in to the sandbox
 *  with a one-use pass; in the sandbox it goes back to live. Hidden where test mode isn't set up. */
export function TestModeSwitch() {
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  if (IS_SANDBOX) {
    return (
      <a href={`${LIVE_DASHBOARD_URL}/dashboard`} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'gap-1.5')} title="Back to live">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-brand" />
        Test mode on
      </a>
    );
  }
  if (!SANDBOX_DASHBOARD_URL || unavailable) return null;

  const enter = async () => {
    setBusy(true);
    try {
      const { pass } = await sandboxApi.getSandboxPass();
      window.location.assign(sandboxHandoffURL(pass));
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        setUnavailable(true);
        toast.error("Test mode isn't available yet.");
      } else {
        toast.error(getErrorMessage(err));
      }
      setBusy(false);
    }
  };

  return (
    <Button variant="ghost" size="sm" className="gap-1.5" onClick={enter} disabled={busy} title="Switch to test mode: test data, no real money">
      <FlaskConical aria-hidden="true" className="h-4 w-4" />
      <span className="hidden sm:inline">{busy ? 'Opening test mode…' : 'Test mode'}</span>
    </Button>
  );
}
