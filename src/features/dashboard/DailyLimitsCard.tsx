import axios from 'axios';
import { Gauge } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/shared/ErrorState';
import { useAsync } from '@/hooks/useAsync';
import * as limitsApi from '@/api/limits';
import { formatLimitCount, formatLimitUsd } from '@/lib/limits';

/** Null when the API has no limits endpoint (an older API answers 404): the card is left out. */
function loadLimits() {
  return limitsApi.getTenantLimits().catch((err) => {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  });
}

function LimitCell({ label, used, left, limit }: { label: string; used: string; left: string; limit: string }) {
  const unlimited = limit === 'No limit';
  return (
    <div className="min-w-0" data-testid={`limit-${label.toLowerCase()}`}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="num mt-0.5 text-sm">
        <span className="font-medium">{used}</span>
        <span className="text-muted-foreground"> used</span>
        <span className="block text-xs text-muted-foreground">
          {unlimited ? 'No limit' : `${left} left of ${limit}`}
        </span>
      </dd>
    </div>
  );
}

/**
 * The account's daily limits on the dashboard: what payouts, withdrawals and Lightning payments
 * have used in the last 24 hours and what is left. `version` reloads it (after a payout).
 */
export function DailyLimitsCard({ version }: { version: number }) {
  const { data, error, loading, reload } = useAsync(loadLimits, `tenant-limits:${version}`);
  if (data === null) return null;

  return (
    <Card role="region" aria-labelledby="daily-limits-title" className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex min-w-[10rem] items-center gap-2">
          <Gauge aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
          <div>
            <h2 id="daily-limits-title" className="text-sm font-medium">Daily limits</h2>
            <p className="text-xs text-muted-foreground">Last 24 hours</p>
          </div>
        </div>
        {error && !data ? (
          <ErrorState inline title="Couldn't load your limits" message={error} onRetry={reload} className="flex-1" />
        ) : loading && !data ? (
          <div className="flex flex-1 gap-6">
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-9 w-32" />
          </div>
        ) : data ? (
          <dl className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <LimitCell
              label="Amount"
              used={formatLimitUsd(data.used.amount_usd)}
              left={formatLimitUsd(data.remaining.amount_usd)}
              limit={formatLimitUsd(data.limits.daily_amount_usd)}
            />
            <LimitCell
              label="Transactions"
              used={formatLimitCount(data.used.count)}
              left={formatLimitCount(data.remaining.count)}
              limit={formatLimitCount(data.limits.daily_count)}
            />
            <div className="min-w-0" data-testid="limit-per-transaction">
              <dt className="text-xs text-muted-foreground">Per transaction</dt>
              <dd className="num mt-0.5 text-sm font-medium">
                {data.limits.per_transaction_usd === null ? 'No limit' : `Up to ${formatLimitUsd(data.limits.per_transaction_usd)}`}
              </dd>
            </div>
          </dl>
        ) : null}
      </div>
    </Card>
  );
}
