import { useMemo, useState } from 'react';
import { RefreshCw, Send, ArrowDownLeft, ArrowUpRight, Search, ArrowLeftRight, Info, Download } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, RowAction, TableSkeletonRows } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Pagination } from '@/components/shared/Pagination';
import { PayoutDetailModal } from '@/features/dashboard/PayoutDetailModal';
import { InvoiceDetailDialog, PaymentDetailDialog } from '@/features/transactions/TransactionDialogs';
import { useAsync } from '@/hooks/useAsync';
import * as payoutsApi from '@/api/payouts';
import * as walletApi from '@/api/wallet';
import type { Payout } from '@/types/payout';
import type { Invoice, Payment } from '@/types/wallet';
import { formatUsd, formatSats, formatCurrency, formatDateTime, formatNumber, satsToUsd } from '@/lib/format';
import { statusLabel } from '@/lib/status';
import { formatStablecoin } from '@/lib/stablecoin';
import { depositCreditLabel } from '@/lib/deposit-payout';
import { cn } from '@/lib/utils';
import { csvFilename, toCsv } from '@/lib/csv';
import { TRANSACTION_COLUMNS, type TransactionRow } from '@/lib/transaction-csv';
import { downloadText } from '@/lib/download';

const LOAD_LIMIT = 100;
const PAGE_SIZE = 20;

type TxType = 'payout' | 'deposit' | 'wallet_payment';

interface Tx {
  id: string;
  type: TxType;
  status: string;
  reference: string;
  details?: string;
  createdAt: string;
  amount: string;
  amountSub?: string;
  original: Payout | Invoice | Payment;
}

const TYPE_META: Record<TxType, { label: string; icon: React.ReactNode }> = {
  payout: { label: 'Payout', icon: <Send className="h-3.5 w-3.5" /> },
  deposit: { label: 'Deposit', icon: <ArrowDownLeft className="h-3.5 w-3.5" /> },
  wallet_payment: { label: 'Wallet payment', icon: <ArrowUpRight className="h-3.5 w-3.5" /> },
};

const TYPE_PLURAL: Record<TxType, string> = { payout: 'payouts', deposit: 'deposits', wallet_payment: 'wallet payments' };

async function loadTransactions() {
  const [payouts, stats, invoices, payments, rate] = await Promise.all([
    payoutsApi.listPayouts({ page: 1, per_page: LOAD_LIMIT }),
    payoutsApi.getPayoutStats(),
    walletApi.listInvoices(LOAD_LIMIT, 0).catch(() => null),
    walletApi.listPayments(LOAD_LIMIT, 0).catch(() => null),
    walletApi.getBTCRate().catch(() => null),
  ]);
  return {
    payouts: payouts.data ?? [],
    payoutTotal: payouts.pagination?.total_items ?? payouts.data?.length ?? 0,
    stats,
    invoices: invoices?.data ?? [],
    invoiceTotal: invoices?.total ?? 0,
    payments: payments?.data ?? [],
    paymentTotal: payments?.total ?? 0,
    // These lists are optional for the page, but an export without them would look complete.
    failed: { payout: false, deposit: invoices === null, wallet_payment: payments === null } satisfies Record<TxType, boolean>,
    btcUsd: rate?.btc_usd && rate.btc_usd > 0 ? rate.btc_usd : null,
  };
}

export function PayoutsPage() {
  const { data, error, loading, refreshing, reload } = useAsync(loadTransactions, 'transactions');
  const [typeFilter, setTypeFilter] = useState<'' | TxType>('');
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Tx | null>(null);

  const all = useMemo<Tx[]>(() => {
    if (!data) return [];
    const sats = (n: number | undefined) => {
      const usd = satsToUsd(n ?? 0, data.btcUsd);
      return { amount: formatSats(n ?? 0), amountSub: usd === null ? undefined : formatUsd(usd) };
    };
    return [
      ...data.payouts.map((p): Tx => ({
        id: p.id, type: 'payout', status: p.status, original: p, createdAt: p.created_at,
        reference: p.tenant_reference || p.reference || p.quote_id.slice(0, 12),
        details: [
          p.country,
          formatCurrency(p.settlement_amount, p.to_currency),
          ...(p.deposit_credit ? [`${depositCreditLabel(p.deposit_credit)}: ${formatStablecoin(p.deposit_credit.amount, p.deposit_credit.asset)}`] : []),
        ].join(' · '),
        amount: formatUsd(p.usd_amount ?? p.amount),
      })),
      ...data.invoices.map((inv): Tx => ({
        id: inv.id, type: 'deposit', status: inv.status, original: inv, createdAt: inv.created_at,
        reference: inv.reference || inv.description, details: inv.reference ? inv.description : undefined,
        ...sats(inv.amount_sats),
      })),
      ...data.payments.map((pay): Tx => ({
        id: pay.id, type: 'wallet_payment', status: pay.status, original: pay, createdAt: pay.created_at,
        reference: pay.reference, details: (pay.fee_sats ?? 0) > 0 ? `Fee ${formatSats(pay.fee_sats)}` : undefined,
        ...sats(pay.amount_sats),
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [data]);

  const statuses = useMemo(() => [...new Set(all.map((t) => t.status))].sort(), [all]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      (t) =>
        (!typeFilter || t.type === typeFilter) &&
        (!statusFilter || t.status === statusFilter) &&
        (!q || t.reference.toLowerCase().includes(q) || t.details?.toLowerCase().includes(q)),
    );
  }, [all, typeFilter, statusFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const truncated = data && (data.payoutTotal > data.payouts.length || data.invoiceTotal > data.invoices.length || data.paymentTotal > data.payments.length);
  const filtersActive = !!(typeFilter || statusFilter || query);
  // The export hint only applies when a type the current filter includes is cut off.
  const truncatedByType: Record<TxType, boolean> | null = data
    ? {
        payout: data.payoutTotal > data.payouts.length,
        deposit: data.invoiceTotal > data.invoices.length,
        wallet_payment: data.paymentTotal > data.payments.length,
      }
    : null;
  const exportTruncated = !!truncatedByType && (typeFilter ? truncatedByType[typeFilter] : Object.values(truncatedByType).some(Boolean));
  // A list that failed to load would be silently missing from the file: no export then.
  const exportMissing = data ? (Object.keys(TYPE_META) as TxType[]).filter((t) => data.failed[t] && (!typeFilter || typeFilter === t)) : [];
  const exportHint =
    exportMissing.length > 0
      ? `Export unavailable: ${exportMissing.map((t) => TYPE_PLURAL[t]).join(' and ')} couldn't be loaded. Refresh to try again.`
      : exportTruncated && filtered.length > 0
        ? `Export covers the ${formatNumber(filtered.length)} loaded ${filtered.length === 1 ? 'transaction' : 'transactions'}`
        : null;

  // Exports every row matching the current filters (all pages), from the loaded data.
  const exportCsv = () => {
    const exportRows = filtered.map((t) => ({ type: t.type, original: t.original }) as TransactionRow);
    downloadText(csvFilename('transactions'), toCsv(exportRows, TRANSACTION_COLUMNS));
  };

  const setFilter = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description="Payouts, wallet deposits and wallet payments in one place."
        actions={
          <Button variant="outline" onClick={reload} disabled={loading || refreshing}>
            <RefreshCw aria-hidden="true" className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      {error && !data ? (
        <Card><ErrorState message={error} onRetry={reload} /></Card>
      ) : (
        <>
          {error && <ErrorState inline title="Couldn't refresh transactions" message={error} onRetry={reload} />}
          <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard loading={loading} label="Payout volume" value={formatUsd(data?.stats.total_volume_usd)} hint="Completed payouts · lifetime" emphasis />
            <StatCard loading={loading} label="Payouts" value={formatNumber(data?.stats.total_payouts)} hint={data ? `${formatNumber(data.stats.completed_payouts)} completed · ${formatNumber(data.stats.failed_payouts)} failed` : undefined} />
            <StatCard loading={loading} label="Deposits" value={formatNumber(data?.invoiceTotal)} hint="Lightning invoices" />
            <StatCard loading={loading} label="Wallet payments" value={formatNumber(data?.paymentTotal)} hint="Sent from your wallet" />
          </section>

          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b px-5 py-4 lg:flex-row lg:items-center">
              <h2 className="font-heading text-base font-semibold lg:mr-auto">All transactions</h2>
              <div className="relative lg:w-72">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  aria-label="Search by reference"
                  placeholder="Search by reference"
                  value={query}
                  onChange={(e) => setFilter(setQuery)(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:flex">
                <select
                  aria-label="Filter by type"
                  value={typeFilter}
                  onChange={(e) => setFilter(setTypeFilter)(e.target.value as '' | TxType)}
                  className="h-9 rounded-md border border-input bg-glass-control px-3 text-sm"
                >
                  <option value="">All types</option>
                  <option value="payout">Payouts</option>
                  <option value="deposit">Deposits</option>
                  <option value="wallet_payment">Wallet payments</option>
                </select>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setFilter(setStatusFilter)(e.target.value)}
                  className="h-9 rounded-md border border-input bg-glass-control px-3 text-sm"
                >
                  <option value="">All statuses</option>
                  {statuses.map((s) => (
                    <option key={s} value={s}>{statusLabel(s)}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  onClick={exportCsv}
                  disabled={loading || filtered.length === 0 || exportMissing.length > 0}
                  aria-describedby={exportHint ? 'transactions-export-hint' : undefined}
                >
                  <Download aria-hidden="true" className="h-4 w-4" />
                  Export CSV
                </Button>
                {exportHint && (
                  <p id="transactions-export-hint" className="text-xs text-muted-foreground lg:max-w-[11rem]">
                    {exportHint}
                  </p>
                )}
              </div>
            </div>

            {!loading && filtered.length === 0 ? (
              filtersActive ? (
                <EmptyState
                  icon={<Search />}
                  title="No transactions match these filters"
                  action={
                    <Button variant="outline" onClick={() => { setTypeFilter(''); setStatusFilter(''); setQuery(''); setPage(1); }}>
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState icon={<ArrowLeftRight />} title="No transactions yet" description="Payouts, deposits and wallet payments will appear here." />
              )
            ) : (
              <TableContainer className={cn(refreshing && 'opacity-60')}>
                <Table>
                  <TableCaption hidden>Transactions, newest first</TableCaption>
                  <THead>
                    <tr>
                      <Th>Reference</Th>
                      <Th className="hidden md:table-cell">Type</Th>
                      <Th>Status</Th>
                      <Th numeric>Amount</Th>
                      <Th numeric className="hidden lg:table-cell">Date</Th>
                    </tr>
                  </THead>
                  <TBody>
                    {loading ? (
                      <TableSkeletonRows cols={5} rows={8} />
                    ) : (
                      rows.map((t) => {
                        const meta = TYPE_META[t.type];
                        return (
                          <Tr key={`${t.type}-${t.id}`} interactive>
                            <Td>
                              <div className="flex items-center gap-3">
                                <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-glass-control text-muted-foreground">{meta.icon}</span>
                                <div className="min-w-0">
                                  <RowAction onClick={() => setSelected(t)} className="block max-w-[16rem] truncate font-medium" aria-label={`View ${meta.label.toLowerCase()} ${t.reference}`}>
                                    {t.reference}
                                  </RowAction>
                                  {t.details && <p className="num max-w-[16rem] truncate text-xs text-muted-foreground" title={t.details}>{t.details}</p>}
                                  <p className="text-xs text-muted-foreground md:hidden">{meta.label}</p>
                                </div>
                              </div>
                            </Td>
                            <Td className="hidden text-muted-foreground md:table-cell">{meta.label}</Td>
                            <Td><StatusBadge status={t.status} /></Td>
                            <Td numeric>
                              <span className="font-medium">{t.amount}</span>
                              {t.amountSub && <span className="block text-xs text-muted-foreground">{t.amountSub}</span>}
                            </Td>
                            <Td numeric className="hidden text-muted-foreground lg:table-cell">{formatDateTime(t.createdAt)}</Td>
                          </Tr>
                        );
                      })
                    )}
                  </TBody>
                </Table>
              </TableContainer>
            )}

            {!loading && filtered.length > 0 && (
              <div className="space-y-3 border-t border-glass-divider px-5 py-3">
                <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} itemLabel="transactions" />
                {truncated && (
                  <p className="flex items-start gap-2 text-xs text-muted-foreground">
                    <Info aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Showing the latest {LOAD_LIMIT} of each type. Use the Wallet page for older deposits and payments.
                  </p>
                )}
              </div>
            )}
          </Card>
        </>
      )}

      {selected?.type === 'payout' && <PayoutDetailModal payout={selected.original as Payout} onClose={() => setSelected(null)} />}
      {selected?.type === 'deposit' && <InvoiceDetailDialog invoice={selected.original as Invoice} btcUsd={data?.btcUsd ?? null} onClose={() => setSelected(null)} />}
      {selected?.type === 'wallet_payment' && <PaymentDetailDialog payment={selected.original as Payment} btcUsd={data?.btcUsd ?? null} onClose={() => setSelected(null)} />}
    </div>
  );
}
