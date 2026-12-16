import { useState } from 'react';
import { RefreshCw, Search, ShoppingCart } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, RowAction, TableSkeletonRows } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Pagination } from '@/components/shared/Pagination';
import { DetailRow } from '@/features/transactions/TransactionDialogs';
import { useAsync } from '@/hooks/useAsync';
import * as checkoutApi from '@/api/checkout';
import type { CheckoutSession, CheckoutSessionStatus } from '@/types/checkout';
import { formatSats, formatDateTime, formatNumber, formatPercent, humanizeEnum } from '@/lib/format';
import { statusLabel } from '@/lib/status';
import { SimulateActions } from '@/features/sandbox/SimulateActions';
import * as sandboxApi from '@/api/sandbox';
import { cn } from '@/lib/utils';

const PER_PAGE = 20;
const STATUSES: CheckoutSessionStatus[] = ['open', 'paid', 'settled', 'expired', 'settlement_failed'];

function SessionDialog({ session, onClose }: { session: CheckoutSession; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Payment details</DialogTitle>
          <DialogDescription>{session.description || `Checkout session ${session.reference}`}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="mb-5 flex flex-col items-center gap-2 rounded-lg bg-muted/60 px-4 py-5 text-center">
            <p className="num font-heading text-3xl font-semibold tracking-tight">{formatSats(session.amount_sats)}</p>
            <StatusBadge status={session.status} />
          </div>
          <dl className="divide-y">
            <DetailRow label="Reference" value={session.reference} copyable={session.reference} />
            <DetailRow label="Session ID" value={session.id} copyable={session.id} />
            <DetailRow label="Provider" value={humanizeEnum(session.lightning_provider)} />
            <DetailRow label="Created" value={formatDateTime(session.created_at)} />
            <DetailRow label="Expires" value={formatDateTime(session.expires_at)} />
            <DetailRow label="Paid" value={session.paid_at ? formatDateTime(session.paid_at) : undefined} />
            <DetailRow label="Settled" value={session.settled_at ? formatDateTime(session.settled_at) : undefined} />
            <DetailRow label="Invoice ID" value={session.invoice_id} copyable={session.invoice_id} />
            <DetailRow label="Payment link ID" value={session.payment_link_id} copyable={session.payment_link_id} />
          </dl>
          {session.status === 'open' && session.payment_request && (
            <SimulateActions
              className="mt-5"
              onDone={onClose}
              actions={[
                { label: 'Customer pays', done: 'Marked paid. The payment updates on the next check, within a minute.', run: () => sandboxApi.simulateLightning(session.payment_request!, 'pay') },
                { label: 'Let it expire', done: 'Expired. The payment updates on the next check.', tone: 'negative', run: () => sandboxApi.simulateLightning(session.payment_request!, 'expire') },
              ]}
            />
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CheckoutSessionsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<CheckoutSessionStatus | ''>('');
  const [referenceInput, setReferenceInput] = useState('');
  // The applied search is part of the request key, so Search and Clear always reload,
  // and a slow response for an old query can't overwrite a newer one.
  const [reference, setReference] = useState('');
  const [selected, setSelected] = useState<CheckoutSession | null>(null);

  const stats = useAsync(() => checkoutApi.getCheckoutStats(), 'checkout-stats');
  const sessions = useAsync(
    () => checkoutApi.listCheckoutSessions({ page, per_page: PER_PAGE, status: status || undefined, reference: reference || undefined }),
    `sessions:${page}:${status}:${reference}`,
  );

  const applySearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    setReference(referenceInput.trim());
    setPage(1);
  };
  const clearFilters = () => {
    setReferenceInput('');
    setReference('');
    setStatus('');
    setPage(1);
  };
  const reload = () => {
    stats.reload();
    sessions.reload();
  };

  const s = stats.data;
  const conversion = s && s.total_sessions > 0 ? (s.paid_sessions + s.settled_sessions) / s.total_sessions : null;
  const filtersActive = !!(status || reference);
  const rows = sessions.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments received"
        description="Checkout sessions paid by your customers over Lightning."
        actions={
          <Button variant="outline" onClick={reload} disabled={sessions.refreshing || stats.refreshing}>
            <RefreshCw aria-hidden="true" className={cn('h-4 w-4', (sessions.refreshing || stats.refreshing) && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      {stats.error && !s ? (
        <ErrorState inline title="Couldn't load payment totals" message={stats.error} onRetry={stats.reload} />
      ) : (
        <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard emphasis loading={stats.loading} label="Total received" value={formatSats(s?.total_received_sats, { compact: true })} hint={s ? formatSats(s.total_received_sats) : undefined} />
          <StatCard loading={stats.loading} label="Settled" value={formatSats(s?.total_settled_sats, { compact: true })} hint={s ? `${formatNumber(s.settled_sessions)} sessions` : undefined} />
          <StatCard loading={stats.loading} label="Pending settlement" value={formatSats(s?.pending_settlement_sats, { compact: true })} hint="Paid, not yet settled" />
          <StatCard loading={stats.loading} label="Sessions" value={formatNumber(s?.total_sessions)} hint={conversion === null ? undefined : `${formatPercent(conversion)} paid`} />
        </section>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b px-5 py-4 lg:flex-row lg:items-center">
          <h2 className="font-heading text-base font-semibold lg:mr-auto">Checkout sessions</h2>
          <form onSubmit={applySearch} role="search" className="flex gap-2">
            <div className="relative flex-1 lg:w-64">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" aria-label="Search by reference" placeholder="Search by reference" value={referenceInput} onChange={(e) => setReferenceInput(e.target.value)} className="pl-9" />
            </div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => { setStatus(e.target.value as CheckoutSessionStatus | ''); setPage(1); }}
            className="h-9 rounded-md border border-input bg-glass-control px-3 text-sm"
          >
            <option value="">All statuses</option>
            {STATUSES.map((v) => <option key={v} value={v}>{statusLabel(v)}</option>)}
          </select>
        </div>

        {sessions.error ? (
          <ErrorState message={sessions.error} onRetry={sessions.reload} />
        ) : !sessions.loading && rows.length === 0 ? (
          filtersActive ? (
            <EmptyState icon={<Search />} title="No payments match these filters" action={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>} />
          ) : (
            <EmptyState icon={<ShoppingCart />} title="No payments yet" description="Payments from your checkout and payment links will appear here." />
          )
        ) : (
          <TableContainer className={cn(sessions.refreshing && 'opacity-60')}>
            <Table>
              <TableCaption hidden>Checkout sessions</TableCaption>
              <THead>
                <tr>
                  <Th>Reference</Th>
                  <Th>Status</Th>
                  <Th numeric>Amount</Th>
                  <Th numeric className="hidden md:table-cell">Created</Th>
                  <Th numeric className="hidden lg:table-cell">Paid</Th>
                </tr>
              </THead>
              <TBody>
                {sessions.loading ? (
                  <TableSkeletonRows cols={5} rows={8} />
                ) : (
                  rows.map((row) => (
                    <Tr key={row.id} interactive>
                      <Td>
                        <RowAction onClick={() => setSelected(row)} className="font-medium">{row.reference}</RowAction>
                        {row.description && <p className="max-w-[18rem] truncate text-xs text-muted-foreground">{row.description}</p>}
                      </Td>
                      <Td><StatusBadge status={row.status} /></Td>
                      <Td numeric className="font-medium">{formatSats(row.amount_sats)}</Td>
                      <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(row.created_at)}</Td>
                      <Td numeric className="hidden text-muted-foreground lg:table-cell">{row.paid_at ? formatDateTime(row.paid_at) : '—'}</Td>
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
          </TableContainer>
        )}

        {sessions.data && sessions.data.pagination.total_pages > 1 && (
          <div className="border-t border-glass-divider px-5 py-3">
            <Pagination page={page} totalPages={sessions.data.pagination.total_pages} onPageChange={setPage} totalItems={sessions.data.pagination.total_items} itemLabel="sessions" />
          </div>
        )}
      </Card>

      {selected && <SessionDialog session={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
