import { useState } from 'react';
import { RefreshCw, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Snowflake, Inbox, Download, Smartphone, Landmark, FlaskConical } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/stat-card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/status-badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, RowAction, TableSkeletonRows } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Pagination } from '@/components/shared/Pagination';
import { DetailRow, HashRow, PaymentDetailDialog } from '@/features/transactions/TransactionDialogs';
import { useAsync } from '@/hooks/useAsync';
import { CoinIcon, type CoinKind } from '@/components/brand/CoinIcon';
import * as walletApi from '@/api/wallet';
import type { Invoice, Payment } from '@/types/wallet';
import { InvoiceQr, ReceiveDialog, SendDialog, OptionDialog, type WalletOption } from './WalletDialogs';
import { formatSats, formatUsd, formatDateTime, formatCurrency, satsToUsd, formatNumber, formatPercent, toNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { csvFilename, toCsv } from '@/lib/csv';
import { DEPOSIT_COLUMNS, PAYMENT_COLUMNS } from '@/lib/transaction-csv';
import { downloadText } from '@/lib/download';
import { StablecoinDialogs, StablecoinTabPanels, StablecoinTabTriggers } from './StablecoinParts';
import { useStablecoins } from './useStablecoins';
import { formatStablecoin, isPositiveDecimal } from '@/lib/stablecoin';
import { SimulateActions } from '@/features/sandbox/SimulateActions';
import { AddTestFundsDialog } from '@/features/sandbox/AddTestFundsDialog';
import * as sandboxApi from '@/api/sandbox';
import { IS_SANDBOX } from '@/lib/sandbox';
import { CreatePayoutSheet } from '@/features/dashboard/CreatePayoutSheet';
import { SwapDialog } from './SwapDialog';
import * as swapsApi from '@/api/swaps';

const PAGE_SIZE = 10;


const COIN_KINDS: Record<string, CoinKind> = { USDT: 'usdt', USDC: 'usdc' };

function WalletInvoiceDialog({ invoice, btcUsd, onClose }: { invoice: Invoice; btcUsd: number | null; onClose: () => void }) {
  const [current, setCurrent] = useState(invoice);
  const [refreshing, setRefreshing] = useState(false);
  const pending = current.status === 'pending' || current.status === 'created';
  const usd = satsToUsd(current.amount_sats, btcUsd);
  const refresh = async () => {
    setRefreshing(true);
    try {
      setCurrent(await walletApi.getInvoice(invoice.id));
    } catch {
      // Keep showing the last known state.
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invoice details</DialogTitle>
          <DialogDescription>{current.description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="flex flex-col items-center gap-2 rounded-lg bg-muted/60 px-4 py-4 text-center">
            <p className="num font-heading text-2xl font-semibold">{formatSats(current.amount_sats)}</p>
            <p className="num text-sm text-muted-foreground">{usd === null ? 'USD rate unavailable' : `≈ ${formatUsd(usd)}`}</p>
            <StatusBadge status={current.status} />
          </div>
          {pending && <InvoiceQr invoice={current} />}
          <dl className="divide-y">
            <DetailRow label="Reference" value={current.reference} copyable={current.reference} />
            <DetailRow label="Created" value={formatDateTime(current.created_at)} />
            <DetailRow label="Expires" value={current.expires_at ? formatDateTime(current.expires_at) : undefined} />
            {current.payment_hash && <HashRow label="Payment hash" value={current.payment_hash} />}
          </dl>
          {pending && (
            <SimulateActions
              onDone={refresh}
              actions={[
                { label: 'Mark paid', done: 'Invoice marked paid. Your balance updates on the next check, within a minute.', run: () => sandboxApi.simulateLightning(current.payment_request, 'pay') },
                { label: 'Expire', done: 'Invoice expired.', tone: 'negative', run: () => sandboxApi.simulateLightning(current.payment_request, 'expire') },
              ]}
            />
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={refresh} disabled={refreshing}>
            <RefreshCw aria-hidden="true" className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            Check status
          </Button>
          <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function WalletPage() {
  const [invoicePage, setInvoicePage] = useState(1);
  const [paymentPage, setPaymentPage] = useState(1);
  const [tab, setTab] = useState('all');
  const [dialog, setDialog] = useState<'receive' | 'send' | null>(null);
  // Send always asks where the money goes (local currency, or a coin); with stablecoins on,
  // Receive asks which coin or method.
  const [chooser, setChooser] = useState<'receive' | 'send' | null>(null);
  const [showPayout, setShowPayout] = useState(false);
  const [testFunds, setTestFunds] = useState(false);
  const [showSwap, setShowSwap] = useState(false);
  const stable = useStablecoins();
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);

  const summary = useAsync(async () => {
    const [balance, rate] = await Promise.all([walletApi.getBalance(), walletApi.getBTCRate().catch(() => null)]);
    return { balance, btcUsd: rate?.btc_usd && rate.btc_usd > 0 ? rate.btc_usd : null };
  }, 'wallet-summary');
  const invoices = useAsync(() => walletApi.listInvoices(PAGE_SIZE, (invoicePage - 1) * PAGE_SIZE), `invoices:${invoicePage}`);
  const payments = useAsync(() => walletApi.listPayments(PAGE_SIZE, (paymentPage - 1) * PAGE_SIZE), `payments:${paymentPage}`);

  // Swaps between Bitcoin and USDT, for the All list. A swap-less account (404/403) shows none.
  const swaps = useAsync(() => (stable.enabled ? swapsApi.listSwaps(PAGE_SIZE).catch(() => []) : Promise.resolve([])), `swaps:${stable.enabled}`);

  const reloadAll = () => {
    summary.reload();
    swaps.reload();
    invoices.reload();
    payments.reload();
    stable.reload();
  };

  const balance = summary.data?.balance;
  const btcUsd = summary.data?.btcUsd ?? null;
  const usd = (sats: number | undefined) => satsToUsd(sats ?? 0, btcUsd);
  const frozen = balance?.status === 'frozen';
  const refreshing = summary.refreshing || invoices.refreshing || payments.refreshing || stable.refreshing;
  const btcReady = !!balance && !frozen;
  const canSendBtc = btcReady && balance.available_sats > 0;
  // Swaps need Bitcoin and at least one stablecoin balance.
  const canSwap = btcReady && stable.balances.length > 0;
  const coinIcon = (asset: string) => (COIN_KINDS[asset] ? <CoinIcon kind={COIN_KINDS[asset]} size={32} /> : null);

  const receiveOptions: WalletOption[] = [
    { key: 'btc', icon: <CoinIcon kind="btc" size={32} />, title: 'Bitcoin', detail: 'Lightning invoice', disabled: !btcReady },
    ...stable.balances.map((b) => ({ key: `deposit:${b.asset}`, icon: coinIcon(b.asset), title: b.asset, detail: 'On-chain deposit to your address' })),
    ...(stable.collectionsOn ? [{ key: 'collect', icon: <Smartphone className="h-5 w-5 text-muted-foreground" />, title: 'Mobile money', detail: 'Collect from a customer by mobile money, credited as stablecoin' }] : []),
  ];
  const payable = ['Bitcoin', ...stable.balances.filter((b) => b.payout_enabled === true).map((b) => b.asset)];
  const sendOptions: WalletOption[] = [
    {
      key: 'payout',
      icon: <Landmark className="h-5 w-5 text-muted-foreground" />,
      title: 'Bank or mobile money',
      detail: `Pay out in local currency · from ${payable.join(', ').replace(/, ([^,]*)$/, ' or $1')}`,
    },
    { key: 'btc', icon: <CoinIcon kind="btc" size={32} />, title: 'Bitcoin', detail: balance ? `${formatSats(balance.available_sats)} available · Lightning` : 'Lightning', disabled: !canSendBtc },
    ...stable.balances.map((b) => ({ key: `withdraw:${b.asset}`, icon: coinIcon(b.asset), title: b.asset, detail: `${formatStablecoin(b.available, b.asset)} available · on-chain`, disabled: !isPositiveDecimal(b.available) })),
  ];
  const choose = (key: string) => {
    const flow = chooser;
    setChooser(null);
    if (key === 'payout') return setShowPayout(true);
    if (key === 'btc') return setDialog(flow);
    if (key === 'collect') return stable.setDialog({ kind: 'collect', asset: stable.balances[0].asset });
    const [kind, asset] = key.split(':');
    stable.setDialog({ kind: kind as 'deposit' | 'withdraw', asset });
  };

  // Whole-wallet total in USD, for display only: Bitcoin at the current rate, stablecoins at $1.
  // Only what can be spent is shown. Money on its way out has already left the balance (the
  // engine reserves it when a send starts) and comes back only if the send fails; pending sends
  // appear in the transaction list instead.
  const stableAvailable = stable.balances.reduce((sum, b) => sum + (toNumber(b.available) ?? 0), 0);
  const btcAvailableUsd = balance ? usd(balance.available_sats) : null;
  const totalAvailable = stableAvailable + (btcAvailableUsd ?? 0);
  const btcValued = btcAvailableUsd !== null;
  // The breakdown by asset: USD value first, then the amount in the asset itself.
  const wallets = [
    {
      key: 'btc',
      name: 'Bitcoin',
      icon: <CoinIcon kind="btc" size={32} />,
      color: 'var(--brand)',
      badge: balance && balance.status !== 'active' ? <StatusBadge status={balance.status} /> : null,
      usd: btcAvailableUsd,
      amount: balance ? formatSats(balance.available_sats) : '—',
    },
    ...stable.balances.map((b) => ({
      key: b.asset.toLowerCase(),
      name: b.asset,
      icon: coinIcon(b.asset),
      color: b.asset === 'USDT' ? '#26A17B' : '#2775CA',
      badge: null,
      usd: toNumber(b.available),
      amount: formatStablecoin(b.available, b.asset),
    })),
  ];

  // Exports apply to the Bitcoin tabs.
  const btcTab = tab === 'deposits' || tab === 'payments';

  // Every kind of wallet transaction in one list, newest first. It is built from the rows the
  // other tabs have loaded, so it holds the most recent of each kind, not the whole history.
  const allSources = [invoices, payments, ...(stable.enabled ? [stable.deposits, stable.withdrawals, stable.collections, swaps] : [])];
  const allRows = [
    ...(invoices.data?.data ?? []).map((inv) => ({
      key: `inv-${inv.id}`, at: inv.created_at, type: 'Bitcoin deposit', detail: inv.description,
      status: inv.status as string | null, incoming: true, amount: formatSats(inv.amount_sats), open: () => setSelectedInvoice(inv),
    })),
    ...(payments.data?.data ?? []).map((pay) => ({
      key: `pay-${pay.id}`, at: pay.created_at, type: 'Bitcoin payment', detail: pay.reference,
      status: pay.status as string | null, incoming: false, amount: formatSats(pay.amount_sats), open: () => setSelectedPayment(pay),
    })),
    ...(stable.enabled ? [
      ...(stable.deposits.data ?? []).map((d) => ({
        key: `sd-${d.id}`, at: d.credited_at, type: `${d.asset} deposit`, detail: 'On-chain deposit',
        status: null as string | null, incoming: true, amount: formatStablecoin(d.credited, d.asset), open: undefined as (() => void) | undefined,
      })),
      ...(stable.withdrawals.data ?? []).map((w) => ({
        key: `sw-${w.reference}`, at: w.created_at, type: `${w.asset} withdrawal`, detail: w.address,
        status: w.status as string | null, incoming: false, amount: formatStablecoin(w.amount, w.asset), open: () => stable.setSelectedWithdrawal(w),
      })),
      ...(swaps.data ?? []).map((sw) => ({
        key: `swap-${sw.id}`, at: sw.confirmed_at ?? sw.created_at, type: `Swap ${sw.from_asset} → ${sw.to_asset}`,
        detail: `${sw.from_asset === 'BTC' ? formatSats(Math.round((toNumber(sw.send_amount) ?? 0) * 100_000_000)) : formatStablecoin(sw.send_amount, sw.from_asset)} sent`,
        status: sw.status as string | null, incoming: true,
        // A failed swap received nothing: the amount sent went back to the balance.
        amount: sw.status === 'failed' ? '—' : sw.to_asset === 'BTC' ? formatSats(Math.round((toNumber(sw.receive_amount) ?? 0) * 100_000_000)) : formatStablecoin(sw.receive_amount, sw.to_asset),
        open: undefined as (() => void) | undefined,
      })),
      ...(stable.collections.data ?? []).map((c) => ({
        key: `sc-${c.reference}`, at: c.created_at, type: 'Mobile money collection', detail: `${c.phone} · ${formatCurrency(c.amount, c.currency)}`,
        status: c.status as string | null, incoming: true, amount: c.status === 'failed' ? '—' : formatStablecoin(c.credited, c.asset), open: () => stable.setSelectedCollection(c),
      })),
    ] : []),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const allLoading = allSources.some((src) => src.loading);
  const allError = allSources.find((src) => src.error);

  // Exports the current tab's loaded rows (one server page).
  const current = tab === 'payments' ? payments : invoices;
  const loadedRows = current.data?.data.length ?? 0;
  // While a page change is in flight (or failed), data still holds the previous page.
  const exportReady = !current.loading && !current.refreshing && !current.error && loadedRows > 0;
  const exportPartial = exportReady && !!current.data && current.data.total > loadedRows;
  const exportCsv = () => {
    if (tab === 'payments') downloadText(csvFilename('payments'), toCsv(payments.data?.data ?? [], PAYMENT_COLUMNS));
    else downloadText(csvFilename('deposits'), toCsv(invoices.data?.data ?? [], DEPOSIT_COLUMNS));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wallet"
        description={stable.enabled ? 'Your Bitcoin, USDT and USDC balances, and everything received and sent.' : 'Your Lightning wallet balance, deposits and payments.'}
        actions={
          <>
            <Button variant="outline" size="icon" onClick={reloadAll} disabled={refreshing} aria-label="Refresh wallet" title="Refresh">
              <RefreshCw aria-hidden="true" className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
            <Button variant="outline" onClick={() => (stable.enabled ? setChooser('receive') : setDialog('receive'))} disabled={stable.enabled ? false : !balance || frozen}>
              <ArrowDownLeft aria-hidden="true" className="h-4 w-4" />
              Receive
            </Button>
            {canSwap && (
              <Button variant="outline" onClick={() => setShowSwap(true)}>
                <ArrowLeftRight aria-hidden="true" className="h-4 w-4" />
                Swap
              </Button>
            )}
            <Button onClick={() => setChooser('send')}>
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              Send
            </Button>
            {IS_SANDBOX && stable.enabled && (
              <Button variant="outline" onClick={() => setTestFunds(true)}>
                <FlaskConical aria-hidden="true" className="h-4 w-4" />
                Add test funds
              </Button>
            )}
          </>
        }
      />

      {summary.error && !balance && <Card><ErrorState message={summary.error} onRetry={summary.reload} /></Card>}

      {frozen && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-negative/25 bg-negative-subtle p-4 text-sm text-negative-subtle-foreground">
          <Snowflake aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Your wallet is frozen</p>
            <p className="opacity-90">{balance?.frozen_reason || 'Sending and receiving are paused. Contact support for details.'}</p>
          </div>
        </div>
      )}

      {stable.error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-negative/25 bg-negative-subtle p-4 text-sm text-negative-subtle-foreground">
          <span>Couldn't load your stablecoin balances. {stable.error}</span>
          <Button variant="outline" size="sm" onClick={stable.reload}>Try again</Button>
        </div>
      )}

      {stable.enabled ? (
        <section aria-label="Balances" className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
          <Card className="relative overflow-hidden p-5 sm:p-6">
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-3 left-0 w-1 rounded-r bg-brand" />
            <p className="text-sm font-medium text-muted-foreground">Total balance</p>
            {summary.loading ? (
              <>
                <Skeleton className="mt-3 h-9 w-40" />
                <Skeleton className="mt-2 h-4 w-56" />
              </>
            ) : (
              <>
                <p data-testid="wallet-total" className="num mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">≈ {formatUsd(totalAvailable)}</p>
                {!btcValued && (
                  <p className="num mt-1 text-xs text-muted-foreground">Stablecoins only: Bitcoin is not included because the USD rate is unavailable</p>
                )}
                {totalAvailable > 0 && (
                  <div className="mt-5">
                    <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-muted">
                      {wallets.map((w) => <span key={w.key} style={{ width: `${((w.usd ?? 0) / totalAvailable) * 100}%`, backgroundColor: w.color }} />)}
                    </div>
                    <ul aria-label="Share of available balance" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {wallets.map((w) => (
                        <li key={w.key} className="num flex items-center gap-1.5">
                          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: w.color }} />
                          {w.name} {formatPercent((w.usd ?? 0) / totalAvailable)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </Card>
          <Card className="p-5 sm:p-6">
            <p className="text-sm font-medium text-muted-foreground">Your wallets</p>
            <ul className="mt-1 divide-y divide-glass-divider">
              {wallets.map((w) => (
                <li key={w.key} data-testid={`wallet-row-${w.key}`} className="flex items-center gap-3 py-3 last:pb-0">
                  <span aria-hidden="true" className="shrink-0">{w.icon}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">
                    {w.name}
                    {w.badge}
                  </span>
                  {summary.loading && w.key === 'btc' ? (
                    <Skeleton className="h-8 w-28" />
                  ) : (
                    <span className="num min-w-0 text-right">
                      <span className="block font-heading text-lg font-semibold">{w.usd === null ? w.amount : formatUsd(w.usd)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{w.usd === null ? '' : w.amount}</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ) : (summary.loading || balance) && (
        <section aria-label="Balances" className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
          <StatCard
            emphasis
            loading={summary.loading}
            label="Balance"
            value={balance ? (usd(balance.available_sats) === null ? formatSats(balance.available_sats) : formatUsd(usd(balance.available_sats))) : '—'}
            hint={balance ? (btcUsd ? `${formatSats(balance.available_sats)} · 1 BTC = ${formatUsd(btcUsd)}` : 'USD rate unavailable') : undefined}
            badge={balance ? <StatusBadge status={balance.status} /> : undefined}
            art={<CoinIcon kind="btc" size={32} />}
          />
        </section>
      )}

      <Card className="overflow-hidden">
        <Tabs value={tab} onValueChange={setTab}>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b px-5 pt-3">
            <TabsList className="mr-auto">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="deposits">Deposits{invoices.data ? ` (${formatNumber(invoices.data.total)})` : ''}</TabsTrigger>
              <TabsTrigger value="payments">Payments{payments.data ? ` (${formatNumber(payments.data.total)})` : ''}</TabsTrigger>
              {stable.enabled && <StablecoinTabTriggers s={stable} />}
            </TabsList>
            <div className={cn('flex items-center gap-3 pb-2', !btcTab && 'invisible')}>
              {exportPartial && (
                <p id="wallet-export-hint" className="text-xs text-muted-foreground">
                  Export covers the {formatNumber(loadedRows)} {loadedRows === 1 ? 'row' : 'rows'} on this page
                </p>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={exportCsv}
                disabled={!exportReady || !btcTab}
                aria-describedby={exportPartial ? 'wallet-export-hint' : undefined}
              >
                <Download aria-hidden="true" className="h-4 w-4" />
                Export CSV
              </Button>
            </div>
          </div>

          <TabsContent value="all" className="m-0">
            {allError && allRows.length === 0 ? (
              <ErrorState message={allError.error ?? ''} onRetry={allError.reload} />
            ) : !allLoading && allRows.length === 0 ? (
              <EmptyState icon={<Inbox />} title="No transactions yet" description="Money in and out of your wallet will appear here." action={<Button variant="outline" onClick={() => setDialog('receive')} disabled={frozen}>Receive</Button>} />
            ) : (
              <TableContainer>
                <Table>
                  <TableCaption hidden>All wallet transactions</TableCaption>
                  <THead>
                    <tr>
                      <Th>Transaction</Th>
                      <Th>Status</Th>
                      <Th numeric>Amount</Th>
                      <Th numeric className="hidden md:table-cell">Date</Th>
                    </tr>
                  </THead>
                  <TBody>
                    {allLoading && allRows.length === 0 ? (
                      <TableSkeletonRows cols={4} rows={6} />
                    ) : (
                      allRows.map((row) => (
                        <Tr key={row.key} interactive={!!row.open}>
                          <Td>
                            {row.open ? (
                              <RowAction onClick={row.open} className="block font-medium">{row.type}</RowAction>
                            ) : (
                              <span className="font-medium">{row.type}</span>
                            )}
                            <p className="max-w-[18rem] truncate text-xs text-muted-foreground">{row.detail}</p>
                          </Td>
                          <Td>{row.status ? <StatusBadge status={row.status} /> : <span className="text-muted-foreground">Credited</span>}</Td>
                          <Td numeric className={cn('font-medium', row.incoming && 'text-positive')}>
                            <span className="sr-only">{row.incoming ? 'In' : 'Out'} </span>
                            <span aria-hidden="true">{row.incoming ? '+' : '−'}</span>
                            {row.amount}
                          </Td>
                          <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(row.at)}</Td>
                        </Tr>
                      ))
                    )}
                  </TBody>
                </Table>
              </TableContainer>
            )}
            {allRows.length > 0 && (
              <p className="border-t border-glass-divider px-5 py-3 text-xs text-muted-foreground">
                Showing the most recent transactions of each kind. Use the tabs for the full list of one kind.
              </p>
            )}
          </TabsContent>

          <TabsContent value="deposits" className="m-0">
            {invoices.error ? (
              <ErrorState message={invoices.error} onRetry={invoices.reload} />
            ) : !invoices.loading && invoices.data?.data.length === 0 ? (
              <EmptyState icon={<Inbox />} title="No deposits yet" description="Create an invoice to receive your first payment." action={<Button variant="outline" onClick={() => setDialog('receive')} disabled={frozen}>Receive</Button>} />
            ) : (
              <TableContainer className={cn(invoices.refreshing && 'opacity-60')}>
                <Table>
                  <TableCaption hidden>Deposits</TableCaption>
                  <THead>
                    <tr>
                      <Th>Description</Th>
                      <Th>Status</Th>
                      <Th numeric>Amount</Th>
                      <Th numeric className="hidden md:table-cell">Created</Th>
                    </tr>
                  </THead>
                  <TBody>
                    {invoices.loading ? (
                      <TableSkeletonRows cols={4} rows={6} />
                    ) : (
                      invoices.data?.data.map((inv) => {
                        const v = usd(inv.amount_sats);
                        return (
                          <Tr key={inv.id} interactive>
                            <Td>
                              <RowAction onClick={() => setSelectedInvoice(inv)} className="block max-w-[18rem] truncate font-medium">{inv.description}</RowAction>
                              {inv.reference && <p className="text-xs text-muted-foreground">{inv.reference}</p>}
                            </Td>
                            <Td><StatusBadge status={inv.status} /></Td>
                            <Td numeric>
                              <span className="font-medium">{formatSats(inv.amount_sats)}</span>
                              {v !== null && <span className="block text-xs text-muted-foreground">{formatUsd(v)}</span>}
                            </Td>
                            <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(inv.created_at)}</Td>
                          </Tr>
                        );
                      })
                    )}
                  </TBody>
                </Table>
              </TableContainer>
            )}
            {invoices.data && invoices.data.total > PAGE_SIZE && (
              <div className="border-t border-glass-divider px-5 py-3">
                <Pagination page={invoicePage} totalPages={Math.ceil(invoices.data.total / PAGE_SIZE)} onPageChange={setInvoicePage} totalItems={invoices.data.total} itemLabel="deposits" />
              </div>
            )}
          </TabsContent>

          <TabsContent value="payments" className="m-0">
            {payments.error ? (
              <ErrorState message={payments.error} onRetry={payments.reload} />
            ) : !payments.loading && payments.data?.data.length === 0 ? (
              <EmptyState icon={<ArrowUpRight />} title="No payments yet" description="Payments you send from this wallet will appear here." />
            ) : (
              <TableContainer className={cn(payments.refreshing && 'opacity-60')}>
                <Table>
                  <TableCaption hidden>Payments</TableCaption>
                  <THead>
                    <tr>
                      <Th>Reference</Th>
                      <Th>Status</Th>
                      <Th numeric>Amount</Th>
                      <Th numeric className="hidden sm:table-cell">Fee</Th>
                      <Th numeric className="hidden md:table-cell">Created</Th>
                    </tr>
                  </THead>
                  <TBody>
                    {payments.loading ? (
                      <TableSkeletonRows cols={5} rows={6} />
                    ) : (
                      payments.data?.data.map((pay) => {
                        const v = usd(pay.amount_sats);
                        return (
                          <Tr key={pay.id} interactive>
                            <Td>
                              <RowAction onClick={() => setSelectedPayment(pay)} className="block max-w-[18rem] truncate font-medium">{pay.reference}</RowAction>
                            </Td>
                            <Td><StatusBadge status={pay.status} /></Td>
                            <Td numeric>
                              <span className="font-medium">{formatSats(pay.amount_sats)}</span>
                              {v !== null && <span className="block text-xs text-muted-foreground">{formatUsd(v)}</span>}
                            </Td>
                            <Td numeric className="hidden text-muted-foreground sm:table-cell">{(pay.fee_sats ?? 0) > 0 ? formatSats(pay.fee_sats) : '—'}</Td>
                            <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(pay.created_at)}</Td>
                          </Tr>
                        );
                      })
                    )}
                  </TBody>
                </Table>
              </TableContainer>
            )}
            {payments.data && payments.data.total > PAGE_SIZE && (
              <div className="border-t border-glass-divider px-5 py-3">
                <Pagination page={paymentPage} totalPages={Math.ceil(payments.data.total / PAGE_SIZE)} onPageChange={setPaymentPage} totalItems={payments.data.total} itemLabel="payments" />
              </div>
            )}
          </TabsContent>

          {stable.enabled && <StablecoinTabPanels s={stable} />}
        </Tabs>
      </Card>

      {chooser === 'receive' && <OptionDialog title="Receive" description="What do you want to receive?" options={receiveOptions} onSelect={choose} onClose={() => setChooser(null)} />}
      {chooser === 'send' && <OptionDialog title="Send" description="Where is the money going?" options={sendOptions} onSelect={choose} onClose={() => setChooser(null)} />}
      <CreatePayoutSheet open={showPayout} onOpenChange={setShowPayout} onSuccess={reloadAll} />
      {IS_SANDBOX && <AddTestFundsDialog open={testFunds} onOpenChange={setTestFunds} onDone={reloadAll} />}
      {showSwap && balance && stable.balances.length > 0 && (
        <SwapDialog availableSats={balance.available_sats} stablecoins={stable.balances} onClose={() => setShowSwap(false)} onSwapped={reloadAll} />
      )}
      {stable.enabled && <StablecoinDialogs s={stable} />}

      {dialog === 'receive' && <ReceiveDialog onClose={() => setDialog(null)} onCreated={() => { invoices.reload(); summary.reload(); }} />}
      {dialog === 'send' && balance && (
        <SendDialog availableSats={balance.available_sats} onClose={() => setDialog(null)} onSent={() => { payments.reload(); summary.reload(); }} />
      )}
      {selectedInvoice && <WalletInvoiceDialog invoice={selectedInvoice} btcUsd={btcUsd} onClose={() => { setSelectedInvoice(null); invoices.reload(); }} />}
      {selectedPayment && <PaymentDetailDialog payment={selectedPayment} btcUsd={btcUsd} onClose={() => setSelectedPayment(null)} />}
    </div>
  );
}
