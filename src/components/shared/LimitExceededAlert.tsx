import { Gauge } from 'lucide-react';

/**
 * A payout, withdrawal or Lightning payment refused by the account's limits (422 LIMIT_EXCEEDED).
 * Shows the API's own message, which names the limit and what is left, under a clear heading.
 */
export function LimitExceededAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-subtle p-3 text-sm text-warning-subtle-foreground">
      <Gauge aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">Limit reached</p>
        <p data-testid="limit-message">{message}</p>
        <p className="text-xs opacity-90">Limits count payouts, withdrawals and Lightning payments over the last 24 hours. Try a smaller amount, or try again later.</p>
      </div>
    </div>
  );
}
