import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { RefreshCw, AlertTriangle, ArrowDownLeft, ArrowUpRight, Zap, QrCode, CheckCircle2, Clock, Snowflake, Inbox, Download, Smartphone, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { CopyButton } from '@/components/shared/CopyButton';
import { DetailRow, HashRow, PaymentDetailDialog } from '@/features/transactions/TransactionDialogs';
import { useAsync } from '@/hooks/useAsync';
import { CoinIcon, type CoinKind } from '@/components/brand/CoinIcon';
import * as walletApi from '@/api/wallet';
import { getErrorMessage } from '@/api/client';
import type { Invoice, Payment } from '@/types/wallet';
import { formatSats, formatUsd, formatDateTime, satsToUsd, formatNumber, formatPercent, toNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { csvFilename, toCsv } from '@/lib/csv';
import { DEPOSIT_COLUMNS, PAYMENT_COLUMNS } from '@/lib/transaction-csv';
import { downloadText } from '@/lib/download';
import { StablecoinDialogs, StablecoinTabPanels, StablecoinTabTriggers } from './StablecoinParts';
import { useStablecoins } from './useStablecoins';
import { formatStablecoin, isPositiveDecimal } from '@/lib/stablecoin';

const PAGE_SIZE = 10;

function newReference(): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `pay-${Date.now().toString(36)}-${random[0].toString(36)}${random[1].toString(36)}`;
}

function FormError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
      <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
      {message}
    </div>
  );
}

function InvoiceQr({ invoice }: { invoice: Invoice }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-center">
        <div className="rounded-lg border bg-white p-3" role="img" aria-label="Lightning invoice QR code">
          <QRCodeSVG value={invoice.payment_request} size={188} />
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Lightning invoice</span>
          <CopyButton value={invoice.payment_request} label="Invoice" showText />
        </div>
        <p className="max-h-20 overflow-y-auto break-all rounded-lg border bg-muted p-3 font-mono text-xs">{invoice.payment_request}</p>
      </div>
    </div>
  );
}

function ReceiveDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<Invoice | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sats = Number(amount);
    if (!Number.isInteger(sats) || sats < 1) {
      setError('Enter a whole number of sats, 1 or more.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const invoice = await walletApi.createInvoice({ amount: sats, description: description.trim() });
      setCreated(invoice);
      onCreated();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{created ? 'Invoice created' : 'Receive bitcoin'}</DialogTitle>
          <DialogDescription>{created ? `${formatSats(created.amount_sats)} · ${created.description}` : 'Create a Lightning invoice to receive a payment.'}</DialogDescription>
        </DialogHeader>
        {created ? (
          <>
            <DialogBody><InvoiceQr invoice={created} /></DialogBody>
            <DialogFooter><DialogClose asChild><Button>Done</Button></DialogClose></DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="contents">
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              <div className="space-y-2">
                <Label htmlFor="receive-amount">Amount (sats)</Label>
                <Input id="receive-amount" inputMode="numeric" placeholder="1,000" value={amount} onChange={(e) => /^\d{0,9}$/.test(e.target.value) && setAmount(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="receive-description">Description</Label>
                <Input id="receive-description" placeholder="What is this payment for?" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={140} required />
              </div>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline" disabled={loading}>Cancel</Button></DialogClose>
              <Button type="submit" disabled={loading}>{loading ? 'Creating…' : 'Create invoice'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SendDialog({ availableSats, onClose, onSent }: { availableSats: number; onClose: () => void; onSent: () => void }) {
  const [mode, setMode] = useState<'invoice' | 'address'>('invoice');
  const [invoice, setInvoice] = useState('');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Payment | null>(null);
  // One reference per payment attempt, reused on retry, so the backend can spot a
  // duplicate if a timed-out request actually went through.
  const [reference] = useState(newReference);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'address') {
      const sats = Number(amount);
      if (!Number.isInteger(sats) || sats < 1) return setError('Enter a whole number of sats, 1 or more.');
      if (sats > availableSats) return setError(`That's more than your available balance of ${formatSats(availableSats)}.`);
    }
    setLoading(true);
    setError('');
    try {
      const payment =
        mode === 'invoice'
          ? await walletApi.payInvoice({ request: invoice.trim(), reference })
          : await walletApi.payLightningAddress({ destination: address.trim(), amount_sats: Number(amount), reference });
      if (payment?.status === 'failed') {
        setError(payment.error_message || 'The payment failed. No funds were sent.');
      } else {
        setResult(payment);
        onSent();
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const outcome = result
    ? result.status === 'paid'
      ? { icon: <CheckCircle2 className="h-7 w-7 text-positive" />, title: 'Payment sent', body: result.amount_sats ? `${formatSats(result.amount_sats)} paid.` : 'The payment completed.' }
      : { icon: <Clock className="h-7 w-7 text-info" />, title: 'Payment in progress', body: 'The payment is on its way. Its status will update in your payments list.' }
    : null;

  return (
    <Dialog open onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send bitcoin</DialogTitle>
          <DialogDescription>Available: {formatSats(availableSats)}</DialogDescription>
        </DialogHeader>
        {outcome ? (
          <>
            <DialogBody>
              <div role="status" className="flex flex-col items-center gap-2 py-4 text-center">
                <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">{outcome.icon}</span>
                <p className="font-heading text-lg font-semibold">{outcome.title}</p>
                <p className="text-sm text-muted-foreground">{outcome.body}</p>
              </div>
            </DialogBody>
            <DialogFooter><DialogClose asChild><Button>Done</Button></DialogClose></DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="contents">
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              <div role="radiogroup" aria-label="Pay with" className="grid grid-cols-2 gap-2 rounded-lg bg-glass-control p-1">
                {([['invoice', 'Invoice', QrCode], ['address', 'Lightning address', Zap]] as const).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={mode === value}
                    onClick={() => setMode(value)}
                    className={cn('flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors', mode === value ? 'bg-glass-control-active text-foreground shadow-card ring-1 ring-input' : 'text-muted-foreground hover:text-foreground')}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                    {label}
                  </button>
                ))}
              </div>
              {mode === 'invoice' ? (
                <div className="space-y-2">
                  <Label htmlFor="send-invoice">Lightning invoice</Label>
                  <Input id="send-invoice" placeholder="lnbc…" value={invoice} onChange={(e) => setInvoice(e.target.value)} className="font-mono text-sm" autoComplete="off" required />
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="send-address">Lightning address</Label>
                    <Input id="send-address" type="email" placeholder="name@wallet.example" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="send-amount">Amount (sats)</Label>
                    <Input id="send-amount" inputMode="numeric" placeholder="1,000" value={amount} onChange={(e) => /^\d{0,9}$/.test(e.target.value) && setAmount(e.target.value)} required />
                  </div>
                </>
              )}
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline" disabled={loading}>Cancel</Button></DialogClose>
              <Button type="submit" disabled={loading}>{loading ? 'Sending…' : 'Send payment'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface WalletOption {
  key: string;
  icon: React.ReactNode;
  title: string;
  detail: string;
  disabled?: boolean;
}

/** First step of Receive and Send when the wallet holds more than Bitcoin: pick the coin or method. */
function OptionDialog({ title, description, options, onSelect, onClose }: { title: string; description: string; options: WalletOption[]; onSelect: (key: string) => void; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2">
          {options.map((option) => (
            <button
              key={option.key}
              type="button"
              disabled={option.disabled}
              onClick={() => onSelect(option.key)}
              className="flex w-full items-center gap-3 rounded-lg border border-input p-3 text-left transition-colors hover:border-primary/50 hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
            >
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center">{option.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{option.title}</span>
                <span className="num block truncate text-xs text-muted-foreground">{option.detail}</span>
              </span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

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
  const [tab, setTab] = useState('deposits');
  const [dialog, setDialog] = useState<'receive' | 'send' | null>(null);
  // With stablecoins on, Receive and Send first ask which coin or method.
  const [chooser, setChooser] = useState<'receive' | 'send' | null>(null);
  const stable = useStablecoins();
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);

  const summary = useAsync(async () => {
    const [balance, rate] = await Promise.all([walletApi.getBalance(), walletApi.getBTCRate().catch(() => null)]);
    return { balance, btcUsd: rate?.btc_usd && rate.btc_usd > 0 ? rate.btc_usd : null };
  }, 'wallet-summary');
  const invoices = useAsync(() => walletApi.listInvoices(PAGE_SIZE, (invoicePage - 1) * PAGE_SIZE), `invoices:${invoicePage}`);
  const payments = useAsync(() => walletApi.listPayments(PAGE_SIZE, (paymentPage - 1) * PAGE_SIZE), `payments:${paymentPage}`);

  const reloadAll = () => {
    summary.reload();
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
  const coinIcon = (asset: string) => (COIN_KINDS[asset] ? <CoinIcon kind={COIN_KINDS[asset]} size={32} /> : null);

  const receiveOptions: WalletOption[] = [
    { key: 'btc', icon: <CoinIcon kind="btc" size={32} />, title: 'Bitcoin', detail: 'Lightning invoice', disabled: !btcReady },
    ...stable.balances.map((b) => ({ key: `deposit:${b.asset}`, icon: coinIcon(b.asset), title: b.asset, detail: 'On-chain deposit to your address' })),
    ...(stable.collectionsOn ? [{ key: 'collect', icon: <Smartphone className="h-5 w-5 text-muted-foreground" />, title: 'Mobile money', detail: 'Collect from a customer in Ghana, credited as stablecoin' }] : []),
  ];
  const sendOptions: WalletOption[] = [
    { key: 'btc', icon: <CoinIcon kind="btc" size={32} />, title: 'Bitcoin', detail: balance ? `${formatSats(balance.available_sats)} available · Lightning` : 'Lightning', disabled: !canSendBtc },
    ...stable.balances.map((b) => ({ key: `withdraw:${b.asset}`, icon: coinIcon(b.asset), title: b.asset, detail: `${formatStablecoin(b.available, b.asset)} available · on-chain`, disabled: !isPositiveDecimal(b.available) })),
  ];
  const choose = (key: string) => {
    const flow = chooser;
    setChooser(null);
    if (key === 'btc') return setDialog(flow);
    if (key === 'collect') return stable.setDialog({ kind: 'collect', asset: stable.balances[0].asset });
    const [kind, asset] = key.split(':');
    stable.setDialog({ kind: kind as 'deposit' | 'withdraw', asset });
  };

  // Whole-wallet total in USD, for display only: Bitcoin at the current rate, stablecoins at $1.
  const stableAvailable = stable.balances.reduce((sum, b) => sum + (toNumber(b.available) ?? 0), 0);
  const stableReserved = stable.balances.reduce((sum, b) => sum + (toNumber(b.reserved) ?? 0), 0);
  const btcAvailableUsd = balance ? usd(balance.available_sats) : null;
  const btcReservedUsd = balance ? usd(balance.reserved_sats) : null;
  const totalAvailable = stableAvailable + (btcAvailableUsd ?? 0);
  const totalReserved = stableReserved + (btcReservedUsd ?? 0);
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
      reserved: balance ? formatSats(balance.reserved_sats) : '—',
    },
    ...stable.balances.map((b) => ({
      key: b.asset.toLowerCase(),
      name: b.asset,
      icon: coinIcon(b.asset),
      color: b.asset === 'USDT' ? '#26A17B' : '#2775CA',
      badge: null,
      usd: toNumber(b.available),
      amount: formatStablecoin(b.available, b.asset),
      reserved: formatStablecoin(b.reserved),
    })),
  ];

  // Exports apply to the Bitcoin tabs.
  const btcTab = tab === 'deposits' || tab === 'payments';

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
            <Button onClick={() => (stable.enabled ? setChooser('send') : setDialog('send'))} disabled={stable.enabled ? sendOptions.every((o) => o.disabled) : !balance || frozen || balance.available_sats === 0}>
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              Send
            </Button>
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
                <p data-testid="wallet-total" className="num mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">≈ {formatUsd(totalAvailable + totalReserved)}</p>
                <p className="num mt-1 text-xs text-muted-foreground">
                  {btcValued
                    ? `${formatUsd(totalAvailable)} available · ${formatUsd(totalReserved)} reserved`
                    : 'Stablecoins only: Bitcoin is not included because the USD rate is unavailable'}
                </p>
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
                      <span className="block truncate text-xs text-muted-foreground">{w.usd === null ? '' : `${w.amount} · `}{w.reserved} reserved</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ) : (summary.loading || balance) && (
        <section aria-label="Balances" className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCard
            emphasis
            loading={summary.loading}
            label="Available"
            value={balance ? (usd(balance.available_sats) === null ? formatSats(balance.available_sats) : formatUsd(usd(balance.available_sats))) : '—'}
            hint={balance ? (btcUsd ? formatSats(balance.available_sats) : 'USD rate unavailable') : undefined}
            badge={balance ? <StatusBadge status={balance.status} /> : undefined}
            art={<CoinIcon kind="btc" size={32} />}
          />
          <StatCard
            loading={summary.loading}
            label="Reserved"
            value={balance ? formatSats(balance.reserved_sats) : '—'}
            hint={balance && btcUsd ? `≈ ${formatUsd(usd(balance.reserved_sats))} · held for pending payouts` : 'Held for pending payouts'}
          />
          <StatCard
            loading={summary.loading}
            label="Total"
            value={balance ? formatSats(balance.total_sats) : '—'}
            hint={balance && btcUsd ? `≈ ${formatUsd(usd(balance.total_sats))} · 1 BTC = ${formatUsd(btcUsd)}` : undefined}
          />
        </section>
      )}

      <Card className="overflow-hidden">
        <Tabs value={tab} onValueChange={setTab}>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b px-5 pt-3">
            <TabsList className="mr-auto">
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
      {chooser === 'send' && <OptionDialog title="Send" description="What do you want to send?" options={sendOptions} onSelect={choose} onClose={() => setChooser(null)} />}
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
