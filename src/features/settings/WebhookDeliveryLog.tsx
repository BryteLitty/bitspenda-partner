import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { announceDelivery, responseText } from './deliveryResult';
import { RefreshCw, Search, Send, Webhook } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, RowAction, TableSkeletonRows } from '@/components/ui/table';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Pagination } from '@/components/shared/Pagination';
import { DetailRow } from '@/features/transactions/TransactionDialogs';
import { useAsync } from '@/hooks/useAsync';
import { getErrorMessage } from '@/api/client';
import * as webhooksApi from '@/api/webhooks';
import type { WebhookDeliveryState } from '@/api/webhooks';
import { formatDateTime } from '@/lib/format';
import { statusLabel } from '@/lib/status';
import { cn } from '@/lib/utils';

const PER_PAGE = 20;
const STATES: WebhookDeliveryState[] = ['delivered', 'retrying', 'failed', 'pending'];

function DeliveryDialog({ id, onClose, onResent }: { id: string; onClose: () => void; onResent: () => void }) {
  const delivery = useAsync(() => webhooksApi.getDelivery(id), `delivery:${id}`);
  const [resending, setResending] = useState(false);
  const d = delivery.data;

  const resend = async () => {
    setResending(true);
    try {
      announceDelivery(await webhooksApi.resendDelivery(id), 'Resend');
      onResent();
      onClose();
    } catch (err) {
      toast.error("Couldn't resend", { description: getErrorMessage(err) });
    } finally {
      setResending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Webhook delivery</DialogTitle>
          <DialogDescription>{d ? `${d.event_type}${d.test ? ' · test event' : ''}` : 'Loading…'}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {delivery.error && !d ? (
            <ErrorState inline message={delivery.error} onRetry={delivery.reload} />
          ) : !d ? (
            <div className="flex justify-center py-8"><LoadingSpinner /></div>
          ) : (
            <div className="space-y-4">
              <dl className="divide-y divide-glass-divider">
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-sm text-muted-foreground">State</dt>
                  <dd><StatusBadge status={d.state} /></dd>
                </div>
                <DetailRow label="Delivery ID" value={d.id} copyable={d.id} />
                <DetailRow label="URL" value={d.url} />
                <DetailRow label="Response" value={responseText(d)} />
                <DetailRow label="Attempts" value={String(d.attempts)} />
                <DetailRow label="Created" value={formatDateTime(d.created_at)} />
                <DetailRow label="Delivered" value={d.delivered_at ? formatDateTime(d.delivered_at) : undefined} />
                <DetailRow label="Next retry" value={d.next_retry_at ? formatDateTime(d.next_retry_at) : undefined} />
              </dl>
              <section>
                <h3 className="mb-1 text-sm font-medium">Payload sent</h3>
                <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(d.payload, null, 2)}</pre>
              </section>
              {d.response_body && (
                <section>
                  <h3 className="mb-1 text-sm font-medium">{d.response_status ? 'Your server answered' : 'Why it failed'}</h3>
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{d.response_body}</pre>
                </section>
              )}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
          {d && d.state !== 'pending' && (
            <Button onClick={resend} disabled={resending}>
              {resending ? <LoadingSpinner size="sm" /> : <><Send aria-hidden="true" className="h-4 w-4" />Resend</>}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The business's webhook deliveries: what was sent, how its server answered, resend. */
export function WebhookDeliveryLog({ reloadKey = 0, onUnavailable, endpoints = [] }: {
  reloadKey?: number;
  onUnavailable?: () => void;
  /** Extra endpoints, to filter the log by; none hides the filter. */
  endpoints?: { id: string; url: string; description: string }[];
}) {
  const [page, setPage] = useState(1);
  const [state, setState] = useState<WebhookDeliveryState | ''>('');
  const [endpoint, setEndpoint] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  const deliveries = useAsync(
    () => webhooksApi.listDeliveries({ state: state || undefined, endpoint: endpoint || undefined, limit: PER_PAGE, offset: (page - 1) * PER_PAGE }),
    `deliveries:${page}:${state}:${endpoint}:${reloadKey}`,
  );
  const unavailable = deliveries.data === null;
  useEffect(() => {
    if (unavailable) onUnavailable?.();
  }, [unavailable, onUnavailable]);
  const rows = deliveries.data?.deliveries ?? [];
  const totalPages = deliveries.data ? Math.ceil(deliveries.data.total / PER_PAGE) : 0;

  if (unavailable) return null;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center">
        <div className="sm:mr-auto">
          <h2 className="font-heading text-base font-semibold">Delivery log</h2>
          <p className="text-sm text-muted-foreground">Every webhook we sent you, and how your server answered.</p>
        </div>
        {endpoints.length > 0 && (
          <select
            aria-label="Filter by endpoint"
            value={endpoint}
            onChange={(e) => { setEndpoint(e.target.value); setPage(1); }}
            className="h-9 max-w-[16rem] rounded-md border border-input bg-glass-control px-3 text-sm"
          >
            <option value="">All endpoints</option>
            <option value="primary">Primary URL</option>
            {endpoints.map((ep) => <option key={ep.id} value={ep.id}>{ep.description || ep.url}</option>)}
          </select>
        )}
        <select
          aria-label="Filter by state"
          value={state}
          onChange={(e) => { setState(e.target.value as WebhookDeliveryState | ''); setPage(1); }}
          className="h-9 rounded-md border border-input bg-glass-control px-3 text-sm"
        >
          <option value="">All states</option>
          {STATES.map((v) => <option key={v} value={v}>{statusLabel(v)}</option>)}
        </select>
        <Button variant="outline" onClick={deliveries.reload} disabled={deliveries.refreshing}>
          <RefreshCw aria-hidden="true" className={cn('h-4 w-4', deliveries.refreshing && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {deliveries.error ? (
        <ErrorState message={deliveries.error} onRetry={deliveries.reload} />
      ) : !deliveries.loading && rows.length === 0 ? (
        state ? (
          <EmptyState icon={<Search />} title="No deliveries in this state" action={<Button variant="outline" onClick={() => setState('')}>Show all</Button>} />
        ) : (
          <EmptyState icon={<Webhook />} title="No webhooks sent yet" description="Set a webhook URL and send a test event to see it here." />
        )
      ) : (
        <TableContainer className={cn(deliveries.refreshing && 'opacity-60')}>
          <Table>
            <TableCaption hidden>Webhook deliveries</TableCaption>
            <THead>
              <tr>
                <Th>Event</Th>
                <Th>State</Th>
                <Th numeric className="hidden sm:table-cell">Response</Th>
                <Th numeric className="hidden md:table-cell">Attempts</Th>
                <Th numeric>Sent</Th>
              </tr>
            </THead>
            <TBody>
              {deliveries.loading ? (
                <TableSkeletonRows cols={5} rows={6} />
              ) : (
                rows.map((row) => (
                  <Tr key={row.id} interactive>
                    <Td>
                      <RowAction onClick={() => setSelected(row.id)} className="font-medium">{row.event_type}</RowAction>
                      {row.test && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">Test</span>}
                    </Td>
                    <Td><StatusBadge status={row.state} /></Td>
                    <Td numeric className="hidden text-muted-foreground sm:table-cell">{responseText(row)}</Td>
                    <Td numeric className="hidden text-muted-foreground md:table-cell">{row.attempts}</Td>
                    <Td numeric className="text-muted-foreground">{formatDateTime(row.created_at)}</Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
        </TableContainer>
      )}

      {totalPages > 1 && (
        <div className="border-t border-glass-divider px-5 py-3">
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} totalItems={deliveries.data?.total} itemLabel="deliveries" />
        </div>
      )}

      {selected && <DeliveryDialog id={selected} onClose={() => setSelected(null)} onResent={deliveries.reload} />}
    </Card>
  );
}
