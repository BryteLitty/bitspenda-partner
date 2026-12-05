import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Send, RefreshCw, ArrowDownLeft, ArrowUpRight, BadgeCheck, ChevronRight, Wallet, TrendingUp, Receipt, Percent } from 'lucide-react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, RowAction, TableSkeletonRows } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { ChartCard, chartTheme } from '@/components/charts/ChartCard';
import { useAuthStore } from '@/stores/authStore';
import { useAsync } from '@/hooks/useAsync';
import * as payoutsApi from '@/api/payouts';
import * as walletApi from '@/api/wallet';
import * as stablecoinApi from '@/api/stablecoin';
import { formatStablecoin } from '@/lib/stablecoin';
import * as kybApi from '@/api/kyb';
import type { Payout } from '@/types/payout';
import type { Invoice, Payment } from '@/types/wallet';
import type { KYBStatus } from '@/types/kyb';
import { formatUsd, formatSats, formatPercent, formatRelative, formatDate, satsToUsd, toNumber, formatNumber } from '@/lib/format';
import { bucketByLocalDay } from '@/lib/time-buckets';
import { cn } from '@/lib/utils';
import { CreatePayoutSheet } from './CreatePayoutSheet';
import { ActionTile } from '@/components/brand/ActionTile';
import { CoinIcon } from '@/components/brand/CoinIcon';
import { PayoutDetailModal } from './PayoutDetailModal';

type ActivityType = 'payout' | 'deposit' | 'wallet_payment';

interface Activity {
  id: string;
  type: ActivityType;
  reference: string;
  status: string;
  createdAt: string;
  primary: string;
  secondary?: string;
  payout?: Payout;
}

const TYPE_META: Record<ActivityType, { label: string; icon: React.ReactNode }> = {
  payout: { label: 'Payout', icon: <Send className="h-3.5 w-3.5" /> },
  deposit: { label: 'Deposit', icon: <ArrowDownLeft className="h-3.5 w-3.5" /> },
  wallet_payment: { label: 'Payment', icon: <ArrowUpRight className="h-3.5 w-3.5" /> },
};

async function loadDashboard() {
  const [stats, payouts, balance, rate, invoices, payments, kyb, stablecoins] = await Promise.all([
    payoutsApi.getPayoutStats(),
    payoutsApi.listPayouts({ page: 1, per_page: 100 }),
    walletApi.getBalance().catch(() => null),
    walletApi.getBTCRate().catch(() => null),
    walletApi.listInvoices(10, 0).catch(() => null),
    walletApi.listPayments(10, 0).catch(() => null),
    kybApi.getKYBStatus().catch(() => null),
    // Empty while stablecoins are not enabled (the API answers 403).
    stablecoinApi.getStablecoinBalances().catch(() => []),
  ]);
  return {
    stats,
    payouts: payouts.data ?? [],
    balance,
    btcUsd: rate?.btc_usd && rate.btc_usd > 0 ? rate.btc_usd : null,
    invoices: invoices?.data ?? [],
    payments: payments?.data ?? [],
    kybStatus: (kyb?.status ?? null) as KYBStatus | null,
    stablecoins,
  };
}

function KybBanner({ status }: { status: KYBStatus }) {
  const content = {
    rejected: { tone: 'bg-negative-subtle text-negative-subtle-foreground border-negative/25', title: 'Business verification was rejected', body: 'Review the reason and resubmit your documents to enable transactions.' },
    submitted: { tone: 'bg-info-subtle text-info-subtle-foreground border-info/25', title: 'Business verification in review', body: 'Your documents are being reviewed. This usually takes 1–2 business days.' },
    pending: { tone: 'bg-warning-subtle text-warning-subtle-foreground border-warning/25', title: 'Business verification required', body: 'Complete your business verification to enable transactions.' },
    approved: null,
  }[status];
  if (!content) return null;
  return (
    <Link to="/kyb" className={cn('flex items-center gap-3 rounded-xl border p-4 transition-opacity hover:opacity-90', content.tone)}>
      <BadgeCheck aria-hidden="true" className="h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{content.title}</p>
        <p className="text-sm opacity-90">{content.body}</p>
      </div>
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0" />
    </Link>
  );
}

export function DashboardPage() {
  const admin = useAuthStore((s) => s.admin);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedPayout, setSelectedPayout] = useState<Payout | null>(null);
  const { data, error, loading, refreshing, reload } = useAsync(loadDashboard, 'dashboard');

  const derived = useMemo(() => {
    if (!data) return null;
    const { stats, payouts, invoices, payments, btcUsd } = data;
    const completed = payouts.filter((p) => p.status === 'completed');
    const days = bucketByLocalDay(completed, 7, (p) => p.completed_at || p.created_at, (p) => toNumber(p.usd_amount ?? p.amount) ?? 0);
    const weekVolume = days.reduce((s, d) => s + d.total, 0);
    const weekCount = days.reduce((s, d) => s + d.count, 0);
    const peak = days.reduce((a, b) => (b.total > a.total ? b : a), days[0]);
    const settled = stats.completed_payouts + stats.failed_payouts;
    const successRate = settled > 0 ? stats.completed_payouts / settled : null;

    const activity: Activity[] = [
      ...payouts.map((p): Activity => ({
        id: p.id,
        type: 'payout',
        reference: p.tenant_reference || p.reference || p.quote_id.slice(0, 8),
        status: p.status,
        createdAt: p.created_at,
        primary: formatUsd(p.usd_amount ?? p.amount),
        payout: p,
      })),
      ...invoices.map((inv: Invoice): Activity => {
        const usd = satsToUsd(inv.amount_sats, btcUsd);
        return {
          id: inv.id,
          type: 'deposit',
          reference: inv.reference || inv.description,
          status: inv.status,
          createdAt: inv.created_at,
          primary: usd === null ? formatSats(inv.amount_sats) : formatUsd(usd),
          secondary: usd === null ? undefined : formatSats(inv.amount_sats),
        };
      }),
      ...payments.map((pay: Payment): Activity => {
        const usd = satsToUsd(pay.amount_sats, btcUsd);
        return {
          id: pay.id,
          type: 'wallet_payment',
          reference: pay.reference,
          status: pay.status,
          createdAt: pay.created_at,
          primary: usd === null ? formatSats(pay.amount_sats) : formatUsd(usd),
          secondary: usd === null ? undefined : formatSats(pay.amount_sats),
        };
      }),
    ]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);

    return { days, weekVolume, weekCount, peak, successRate, activity };
  }, [data]);

  const balanceUsd = data?.balance ? satsToUsd(data.balance.available_sats, data.btcUsd) : null;
  // With stablecoins on, the balance card is the whole wallet: Bitcoin at the current rate plus
  // USDT and USDC at $1 (display only), with the amount per coin underneath.
  const stablecoins = data?.stablecoins ?? [];
  const multiAsset = stablecoins.length > 0;
  const totalUsd = (balanceUsd ?? 0) + stablecoins.reduce((sum, b) => sum + (toNumber(b.available) ?? 0), 0);
  const breakdown = [
    ...(data?.balance ? [formatSats(data.balance.available_sats, { compact: true })] : []),
    ...stablecoins.map((b) => formatStablecoin(b.available, b.asset)),
  ].join(' · ');
  const description = admin?.first_name ? `Welcome back, ${admin.first_name}. Here's how your account is doing.` : "Here's how your account is doing.";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={description}
        actions={
          <>
            <Button variant="outline" size="icon" onClick={reload} disabled={loading || refreshing} aria-label="Refresh dashboard" title="Refresh">
              <RefreshCw aria-hidden="true" className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
            <Button onClick={() => setShowCreate(true)}>
              <Send aria-hidden="true" className="h-4 w-4" />
              Send payout
            </Button>
          </>
        }
      />

      {error && !data && <Card><ErrorState message={error} onRetry={reload} /></Card>}
      {error && data && <ErrorState inline title="Couldn't refresh the dashboard" message={error} onRetry={reload} />}

      {data?.kybStatus && <KybBanner status={data.kybStatus} />}

      {(loading || data) && (
        <>
          <section aria-label="Key figures" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard
              emphasis
              to="/wallet"
              loading={loading}
              label="Available balance"
              value={
                multiAsset
                  ? `≈ ${formatUsd(totalUsd)}`
                  : data?.balance ? (balanceUsd === null ? formatSats(data.balance.available_sats, { compact: true }) : formatUsd(balanceUsd)) : formatUsd(0)
              }
              hint={
                multiAsset
                  ? breakdown
                  : data?.balance
                    ? balanceUsd === null
                      ? 'USD rate unavailable'
                      : formatSats(data.balance.available_sats)
                    : 'Wallet not set up'
              }
              badge={data?.balance && data.balance.status !== 'active' ? <StatusBadge status={data.balance.status} /> : undefined}
              icon={<Wallet />}
              art={multiAsset ? undefined : <CoinIcon kind="btc" size={32} />}
            />
            <StatCard
              loading={loading}
              label="Payout volume"
              value={formatUsd(data?.stats.total_volume_usd)}
              hint={data ? `${formatNumber(data.stats.completed_payouts)} completed · lifetime` : undefined}
              icon={<TrendingUp />}
            />
            <StatCard
              loading={loading}
              label="Fees paid"
              value={formatUsd(data?.stats.total_fees_paid_usd)}
              hint="Lifetime"
              icon={<Receipt />}
            />
            <StatCard
              loading={loading}
              label="Payout success rate"
              value={derived?.successRate === null || derived?.successRate === undefined ? '—' : formatPercent(derived.successRate)}
              hint={data ? `${formatNumber(data.stats.failed_payouts)} failed of ${formatNumber(data.stats.total_payouts)}` : undefined}
              icon={<Percent />}
            />
          </section>

          <section aria-labelledby="move-money-title">
            <h2 id="move-money-title" className="mb-3 font-heading text-lg font-semibold">Move money</h2>
            <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
              <ActionTile title="Send payout" description="Pay out to banks and mobile money" icon={Send} onClick={() => setShowCreate(true)} />
              <ActionTile title={multiAsset ? 'Receive' : 'Receive BTC'} description={multiAsset ? 'Bitcoin, USDT or USDC' : 'Create a Lightning invoice'} icon={ArrowDownLeft} to="/wallet" />
              <ActionTile title="Settle to fiat" description="Convert checkout payments automatically" icon={RefreshCw} to="/checkout/settings" />
            </div>
          </section>

          <section aria-label="Last 7 days" className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Payout volume, last 7 days"
              headline={derived ? formatUsd(derived.weekVolume) : undefined}
              description="Completed payouts, by local day"
              loading={loading}
              summary={
                derived
                  ? `${formatUsd(derived.weekVolume)} paid out over the last 7 days. Highest day: ${derived.peak.label} with ${formatUsd(derived.peak.total)}.`
                  : ''
              }
              tableColumns={[{ header: 'Day' }, { header: 'Volume', numeric: true }]}
              tableRows={(derived?.days ?? []).map((d) => [formatDate(d.date), formatUsd(d.total)])}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={derived?.days ?? []} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="volumeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...chartTheme.grid} />
                  <XAxis dataKey="label" {...chartTheme.axis} />
                  <YAxis {...chartTheme.axis} width={56} tickFormatter={(v: number) => formatUsd(v, { compact: true })} />
                  <Tooltip {...chartTheme.lineTooltip} formatter={(v) => [formatUsd(Number(v)), 'Volume']} />
                  {/* Glow: a wide, faint stroke under the line. Not a CSS drop-shadow(): the card's
                      moving highlight repaints it 15 times a second, re-running any filter. */}
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="color-mix(in srgb, var(--brand) 22%, transparent)"
                    strokeWidth={9}
                    strokeLinecap="round"
                    fill="none"
                    dot={false}
                    activeDot={false}
                    tooltipType="none"
                    legendType="none"
                    aria-hidden="true"
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="var(--chart-1)"
                    strokeWidth={2.5}
                    fill="url(#volumeFill)"
                    dot={false}
                    activeDot={{ r: 5, fill: 'var(--card)', stroke: 'var(--chart-1)', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Payouts per day, last 7 days"
              headline={derived ? `${formatNumber(derived.weekCount)} payouts` : undefined}
              description="Completed payouts, by local day"
              loading={loading}
              summary={derived ? `${formatNumber(derived.weekCount)} completed payouts over the last 7 days.` : ''}
              tableColumns={[{ header: 'Day' }, { header: 'Payouts', numeric: true }]}
              tableRows={(derived?.days ?? []).map((d) => [formatDate(d.date), formatNumber(d.count)])}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={derived?.days ?? []} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid {...chartTheme.grid} />
                  <XAxis dataKey="label" {...chartTheme.axis} />
                  <YAxis {...chartTheme.axis} width={32} allowDecimals={false} />
                  <Tooltip {...chartTheme.tooltip} formatter={(v) => [formatNumber(Number(v)), 'Payouts']} />
                  <Bar dataKey="count" fill="var(--foreground)" fillOpacity={0.85} radius={[999, 999, 999, 999]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </section>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4">
              <div>
                <h2 className="font-heading text-base font-semibold">Recent activity</h2>
                <p className="text-sm text-muted-foreground">Latest payouts, deposits and wallet payments</p>
              </div>
              <Link to="/payouts" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-sm font-medium text-brand-text hover:underline">
                View all
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
            {!loading && derived?.activity.length === 0 ? (
              <EmptyState
                icon={<Send />}
                title="No activity yet"
                description="Payouts, deposits and wallet payments will appear here."
                action={<Button onClick={() => setShowCreate(true)}>Send your first payout</Button>}
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableCaption hidden>Recent activity</TableCaption>
                  <THead>
                    <tr>
                      <Th>Reference</Th>
                      <Th className="hidden sm:table-cell">Type</Th>
                      <Th>Status</Th>
                      <Th numeric>Amount</Th>
                      <Th className="hidden md:table-cell" numeric>Date</Th>
                    </tr>
                  </THead>
                  <TBody>
                    {loading ? (
                      <TableSkeletonRows cols={5} rows={6} />
                    ) : (
                      derived?.activity.map((a) => {
                        const meta = TYPE_META[a.type];
                        return (
                          <Tr key={`${a.type}-${a.id}`} interactive={!!a.payout}>
                            <Td>
                              <div className="flex items-center gap-3">
                                <span aria-hidden="true" className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-glass-control text-muted-foreground sm:flex">
                                  {meta.icon}
                                </span>
                                <div className="min-w-0">
                                  {a.payout ? (
                                    <RowAction onClick={() => setSelectedPayout(a.payout!)} className="whitespace-nowrap font-medium" aria-label={`View payout ${a.reference}`}>
                                      {a.reference}
                                    </RowAction>
                                  ) : (
                                    <span className="whitespace-nowrap font-medium">{a.reference}</span>
                                  )}
                                  <p className="whitespace-nowrap text-xs text-muted-foreground sm:hidden">{meta.label} · {formatRelative(a.createdAt)}</p>
                                </div>
                              </div>
                            </Td>
                            <Td className="hidden text-muted-foreground sm:table-cell">{meta.label}</Td>
                            <Td><StatusBadge status={a.status} /></Td>
                            <Td numeric>
                              <span className="font-medium">{a.primary}</span>
                              {a.secondary && <span className="block text-xs text-muted-foreground">{a.secondary}</span>}
                            </Td>
                            <Td numeric className="hidden text-muted-foreground md:table-cell">{formatRelative(a.createdAt)}</Td>
                          </Tr>
                        );
                      })
                    )}
                  </TBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </>
      )}

      <CreatePayoutSheet open={showCreate} onOpenChange={setShowCreate} onSuccess={reload} />
      {selectedPayout && <PayoutDetailModal payout={selectedPayout} onClose={() => setSelectedPayout(null)} />}
    </div>
  );
}
