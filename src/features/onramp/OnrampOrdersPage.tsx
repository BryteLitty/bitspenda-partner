import { useState } from 'react';
import { Bitcoin, RefreshCw, Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, RowAction, TableSkeletonRows } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Pagination } from '@/components/shared/Pagination';
import { DetailRow } from '@/features/transactions/TransactionDialogs';
import { useAsync } from '@/hooks/useAsync';
import * as onrampApi from '@/api/onramp';
import type { OnrampOrder, OnrampOrderStatus } from '@/types/onramp';
import { formatCurrency, formatSats, formatDateTime, formatUsd, humanizeEnum } from '@/lib/format';
import { statusLabel } from '@/lib/status';
import { cn } from '@/lib/utils';

const PER_PAGE = 20;
const STATUSES: OnrampOrderStatus[] = [
  'completed',
  'awaiting_payment',
  'collection_processing',
  'lightning_sending',
  'collection_failed',
  'lightning_failed',
  'credited',
  'quote_expired',
  'quote',
];

function OrderDialog({ order, onClose }: { order: OnrampOrder; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>On-ramp order</DialogTitle>
          <DialogDescription>{`Order ${order.external_ref}`}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="mb-5 flex flex-col items-center gap-2 rounded-lg bg-muted/60 px-4 py-5 text-center">
            <p className="num font-heading text-3xl font-semibold tracking-tight">{formatSats(order.amount_sats)}</p>
            <p className="num text-sm text-muted-foreground">{formatCurrency(order.amount_fiat ?? order.amount_ghs, order.currency ?? 'GHS')}</p>
            <StatusBadge status={order.status} />
          </div>
          {order.status === 'credited' && (
            <p className="mb-5 rounded-lg border px-4 py-3 text-sm text-muted-foreground">
              The Lightning payment to your customer failed, so these sats were added to your sats wallet.
              You can withdraw them or pay your customer another way.
            </p>
          )}
          <dl className="divide-y">
            <DetailRow label="Reference" value={order.external_ref} copyable={order.external_ref} />
            <DetailRow label="Order ID" value={order.id} copyable={order.id} />
            <DetailRow label="Amount (USD)" value={formatUsd(order.amount_usd)} />
            <DetailRow label="Fee" value={formatCurrency(order.fee_fiat ?? order.fee_ghs, order.currency ?? 'GHS')} />
            <DetailRow label="Mobile money" value={[order.network, order.phone_number].filter(Boolean).join(' · ')} />
            <DetailRow label="Lightning destination" value={<span className="break-all">{order.lightning_destination}</span>} copyable={order.lightning_destination} />
            <DetailRow label="Payment" value={statusLabel(order.collection_status)} />
            <DetailRow label="Lightning" value={statusLabel(order.lightning_status)} />
            <DetailRow label="Provider" value={humanizeEnum(order.collection_provider)} />
            <DetailRow label="Created" value={formatDateTime(order.created_at)} />
            <DetailRow label="Completed" value={order.completed_at ? formatDateTime(order.completed_at) : undefined} />
            <DetailRow label="Error" value={order.error_message} />
          </dl>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The tenant's on-ramp orders: its customers buying sats by mobile money, created with its API key. */
export function OnrampOrdersPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OnrampOrderStatus | ''>('');
  const [selected, setSelected] = useState<OnrampOrder | null>(null);

  const orders = useAsync(
    () => onrampApi.listOnrampOrders({ limit: PER_PAGE, offset: (page - 1) * PER_PAGE, status: status || undefined }).catch((err) => {
      if (onrampApi.isOnrampUnavailable(err)) return null;
      throw err;
    }),
    `onramp-orders:${page}:${status}`,
  );

  const rows = orders.data?.orders ?? [];
  const totalPages = orders.data ? Math.ceil(orders.data.total / PER_PAGE) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="On-ramp"
        description="Your customers' orders to buy sats over Lightning, paid by mobile money."
        actions={
          <Button variant="outline" onClick={orders.reload} disabled={orders.refreshing}>
            <RefreshCw aria-hidden="true" className={cn('h-4 w-4', orders.refreshing && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b px-5 py-4 lg:flex-row lg:items-center">
          <h2 className="font-heading text-base font-semibold lg:mr-auto">Orders</h2>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => { setStatus(e.target.value as OnrampOrderStatus | ''); setPage(1); }}
            className="h-9 rounded-md border border-input bg-glass-control px-3 text-sm"
          >
            <option value="">All statuses</option>
            {STATUSES.map((v) => <option key={v} value={v}>{statusLabel(v)}</option>)}
          </select>
        </div>

        {orders.error ? (
          <ErrorState message={orders.error} onRetry={orders.reload} />
        ) : orders.data === null ? (
          <EmptyState icon={<Bitcoin />} title="On-ramp is not enabled" description="Contact BitSpenda to turn on on-ramp for your account." />
        ) : !orders.loading && rows.length === 0 ? (
          status ? (
            <EmptyState icon={<Search />} title="No orders match this filter" action={<Button variant="outline" onClick={() => { setStatus(''); setPage(1); }}>Clear filter</Button>} />
          ) : (
            <EmptyState icon={<Bitcoin />} title="No on-ramp orders yet" description="Orders you create with your API key on /v1/tenant/onramp will appear here." />
          )
        ) : (
          <TableContainer className={cn(orders.refreshing && 'opacity-60')}>
            <Table>
              <TableCaption hidden>On-ramp orders</TableCaption>
              <THead>
                <tr>
                  <Th>Reference</Th>
                  <Th>Status</Th>
                  <Th numeric>Amount</Th>
                  <Th numeric>Sats</Th>
                  <Th numeric className="hidden md:table-cell">Date</Th>
                </tr>
              </THead>
              <TBody>
                {orders.loading ? (
                  <TableSkeletonRows cols={5} rows={8} />
                ) : (
                  rows.map((row) => (
                    <Tr key={row.id} interactive>
                      <Td>
                        <RowAction onClick={() => setSelected(row)} className="font-medium">{row.external_ref}</RowAction>
                      </Td>
                      <Td><StatusBadge status={row.status} /></Td>
                      <Td numeric className="font-medium">{formatCurrency(row.amount_fiat ?? row.amount_ghs, row.currency ?? 'GHS')}</Td>
                      <Td numeric>{formatSats(row.amount_sats)}</Td>
                      <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(row.created_at)}</Td>
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
          </TableContainer>
        )}

        {orders.data && totalPages > 1 && (
          <div className="border-t border-glass-divider px-5 py-3">
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} totalItems={orders.data.total} itemLabel="orders" />
          </div>
        )}
      </Card>

      {selected && <OrderDialog order={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
