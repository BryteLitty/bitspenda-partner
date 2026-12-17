import { Link } from 'react-router-dom';
import { IN_APP_TEST_MODE, LIVE_DASHBOARD_URL } from '@/lib/sandbox';
import { leaveTestMode } from './testMode';

/** Always-on stripe across the sandbox dashboard, so test data is never mistaken for live. */
export function SandboxBar() {
  return (
    <div
      role="note"
      aria-label="Test mode"
      className="sticky top-0 z-[45] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-primary px-4 py-1.5 text-center text-xs font-medium text-primary-foreground"
    >
      <span>
        <strong className="font-semibold">Test mode</strong> · test data and simulated providers, no real money moves
      </span>
      <span className="flex items-center gap-3">
        <Link to="/sandbox/test-values" className="underline underline-offset-2 hover:no-underline">
          Test values
        </Link>
        {IN_APP_TEST_MODE ? (
          <button type="button" onClick={() => void leaveTestMode()} className="underline underline-offset-2 hover:no-underline">
            Back to live
          </button>
        ) : (
          <a href={`${LIVE_DASHBOARD_URL}/dashboard`} className="underline underline-offset-2 hover:no-underline">
            Back to live
          </a>
        )}
      </span>
    </div>
  );
}
