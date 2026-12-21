import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownLeft, ChevronRight, CircleCheck, ShoppingCart, Send, Zap } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/shared/ErrorState';
import { useAsync } from '@/hooks/useAsync';
import * as overviewApi from '@/api/overview';
import type { OverviewItems } from '@/api/overview';
import { formatCurrency, formatNumber, formatRelative, formatSats, formatUsd, satsToUsd } from '@/lib/format';
import { attentionTotal, minorToMajor, plural } from './overviewRules';

function Tile({ icon, label, value, sub, to, loading }: { icon: React.ReactNode; label: string; value: string; sub: string; to: string; loading: boolean }) {
  return (
    <Link
      to={to}
      className="glass flex min-w-0 flex-col rounded-2xl p-4 transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <span aria-hidden="true">{icon}</span>
        {label}
      </span>
      {loading ? (
        <>
          <Skeleton className="mt-2 h-7 w-24" />
          <Skeleton className="mt-1.5 h-3.5 w-20" />
        </>
      ) : (
        <>
          <span className="num mt-1.5 truncate font-heading text-xl font-semibold tracking-tight">{value}</span>
          <span className="num mt-0.5 truncate text-xs text-muted-foreground">{sub}</span>
        </>
      )}
    </Link>
  );
}

function AttentionGroup({ title, list, to, linkLabel, describe }: {
  title: string;
  list: OverviewItems;
  to: string;
  linkLabel: string;
  describe: (i: OverviewItems['items'][number]) => string;
}) {
  if (list.count === 0) return null;
  return (
    <div className="py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">{title}</p>
        <Link to={to} className="inline-flex items-center gap-0.5 whitespace-nowrap text-sm font-medium text-brand-text hover:underline">
          {linkLabel}
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
      <ul className="mt-1.5 space-y-1">
        {list.items.map((i) => (
          <li key={i.id} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-muted-foreground">{describe(i)}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(i.at)}</span>
          </li>
        ))}
        {list.count > list.items.length && (
          <li className="text-xs text-muted-foreground">and {list.count - list.items.length} more</li>
        )}
      </ul>
    </div>
  );
}

/** Today's volume per product and what needs attention, from GET /tenant/overview. Hidden on engines without it. */
export function TodayOverview({ btcUsd, version }: { btcUsd: number | null; version: number }) {
  const { data, error, loading, reload } = useAsync(() => overviewApi.getOverview(), `overview-${version}`);

  if (!loading && data === null && !error) return null;
  if (error && !data) {
    return <ErrorState inline title="Couldn't load today's summary" message={error} onRetry={reload} />;
  }

  const o = data ?? null;
  const checkoutUsd = o ? satsToUsd(o.checkout.volume_sats, btcUsd) : null;
  const collections = o?.collections ?? [];
  const collectedCount = collections.reduce((n, c) => n + c.count, 0);
  const a = o?.attention;
  const total = a ? attentionTotal([a.failed_payouts, a.credited_onramp, a.underpaid_deposits]) : 0;

  return (
    <>
      <section aria-label="Today" className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Today <span className="font-normal">(since 00:00 UTC)</span></h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile
            loading={loading}
            to="/payouts"
            icon={<Send className="h-4 w-4" />}
            label="Payouts"
            value={formatUsd(o?.payouts.volume_usd)}
            sub={o ? plural(o.payouts.count, 'completed', 'completed') : ''}
          />
          <Tile
            loading={loading}
            to="/checkout/sessions"
            icon={<ShoppingCart className="h-4 w-4" />}
            label="Checkout"
            value={checkoutUsd === null ? formatSats(o?.checkout.volume_sats, { compact: true }) : formatUsd(checkoutUsd)}
            sub={o ? `${plural(o.checkout.count, 'payment', 'payments')}${checkoutUsd === null ? '' : ` · ${formatSats(o.checkout.volume_sats, { compact: true })}`}` : ''}
          />
          <Tile
            loading={loading}
            to="/wallet"
            icon={<ArrowDownLeft className="h-4 w-4" />}
            label="Collections"
            value={
              collections.length === 0
                ? '—'
                : collections.map((c) => formatCurrency(minorToMajor(c.amount_minor, c.currency), c.currency)).join(' · ')
            }
            sub={o ? plural(collectedCount, 'collection', 'collections') : ''}
          />
          <Tile
            loading={loading}
            to="/wallet"
            icon={<Zap className="h-4 w-4" />}
            label="On-ramp"
            value={formatUsd(o?.onramp.volume_usd)}
            sub={o ? plural(o.onramp.count, 'order', 'orders') : ''}
          />
        </div>
      </section>

      {a && (
        <Card className="p-5 sm:p-6">
          <div className="flex items-center gap-2">
            {total > 0 ? (
              <AlertTriangle aria-hidden="true" className="h-5 w-5 text-warning" />
            ) : (
              <CircleCheck aria-hidden="true" className="h-5 w-5 text-positive" />
            )}
            <h2 className="font-heading text-base font-semibold">
              {total > 0 ? `Needs attention (${formatNumber(total)})` : 'Nothing needs attention'}
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {total > 0 ? 'From the last 7 days.' : 'No failed payouts, credited on-ramp orders or short deposits in the last 7 days.'}
          </p>
          {total > 0 && (
            <div className="mt-2 divide-y divide-glass-divider">
              <AttentionGroup
                title={plural(a.failed_payouts.count, 'failed payout', 'failed payouts')}
                list={a.failed_payouts}
                to="/payouts"
                linkLabel="View payouts"
                describe={(i) => `${formatCurrency(i.amount, i.currency)}${i.reference ? ` · ${i.reference}` : ''}${i.detail ? ` · ${i.detail}` : ''}`}
              />
              <AttentionGroup
                title={`${plural(a.credited_onramp.count, 'on-ramp order', 'on-ramp orders')} credited to your wallet`}
                list={a.credited_onramp}
                to="/wallet"
                linkLabel="View wallet"
                describe={(i) => `${formatCurrency(i.amount, i.currency)} · the Lightning payment failed, so the sats went to your wallet`}
              />
              <AttentionGroup
                title={plural(a.underpaid_deposits.count, 'short deposit', 'short deposits')}
                list={a.underpaid_deposits}
                to="/payouts"
                linkLabel="View payouts"
                describe={(i) => `${i.amount} ${i.currency} still missing${i.detail ? ` (${i.detail})` : ''}${i.reference ? ` · ${i.reference}` : ''}`}
              />
            </div>
          )}
        </Card>
      )}
    </>
  );
}
