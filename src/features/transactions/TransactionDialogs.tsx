import { useState } from 'react';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { CopyButton } from '@/components/shared/CopyButton';
import type { Invoice, Payment } from '@/types/wallet';
import { formatDateTime, formatSats, formatUsd, satsToUsd } from '@/lib/format';

export function DetailRow({ label, value, copyable }: { label: string; value?: React.ReactNode; copyable?: string }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="num flex min-w-0 items-center gap-1 text-right text-sm font-medium">
        <span className="truncate">{value}</span>
        {copyable && <CopyButton value={copyable} label={label} />}
      </dd>
    </div>
  );
}

export function HashRow({ label, value }: { label: string; value: string }) {
  const short = value.length > 24 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value;
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1">
        <code className="truncate font-mono text-xs" title={value}>{short}</code>
        <CopyButton value={value} label={label} />
      </dd>
    </div>
  );
}

export function InvoiceText({ invoice }: { invoice: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="space-y-2 py-2">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">Lightning invoice</span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? 'Collapse' : 'Expand'}
          </Button>
          <CopyButton value={invoice} label="Invoice" showText />
        </div>
      </div>
      <div className={`break-all rounded-lg border bg-muted p-3 font-mono text-xs ${expanded ? 'max-h-48 overflow-y-auto' : 'max-h-20 overflow-hidden'}`}>
        {invoice}
      </div>
    </div>
  );
}

function AmountHero({ sats, btcUsd, status, icon }: { sats: number; btcUsd: number | null; status: string; icon: React.ReactNode }) {
  const usd = satsToUsd(sats, btcUsd);
  return (
    <div className="mb-5 flex flex-col items-center gap-2 rounded-lg bg-muted/60 px-4 py-5 text-center">
      <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-card text-muted-foreground">{icon}</span>
      <p className="num font-heading text-3xl font-semibold tracking-tight">{formatSats(sats)}</p>
      <p className="num text-sm text-muted-foreground">{usd === null ? 'USD rate unavailable' : `≈ ${formatUsd(usd)}`}</p>
      <StatusBadge status={status} />
    </div>
  );
}

export function InvoiceDetailDialog({ invoice, btcUsd, onClose }: { invoice: Invoice; btcUsd: number | null; onClose: () => void }) {
  const pending = invoice.status === 'pending' || invoice.status === 'created';
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Deposit details</DialogTitle>
          <DialogDescription>{invoice.description || 'Lightning invoice'}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <AmountHero sats={invoice.amount_sats} btcUsd={btcUsd} status={invoice.status} icon={<ArrowDownLeft className="h-4 w-4" />} />
          <dl className="divide-y">
            <DetailRow label="Reference" value={invoice.reference} copyable={invoice.reference} />
            <DetailRow label="Created" value={formatDateTime(invoice.created_at)} />
            <DetailRow label="Expires" value={invoice.expires_at ? formatDateTime(invoice.expires_at) : undefined} />
            {invoice.payment_hash && <HashRow label="Payment hash" value={invoice.payment_hash} />}
            {invoice.preimage && <HashRow label="Preimage" value={invoice.preimage} />}
          </dl>
          {invoice.payment_request && pending && <InvoiceText invoice={invoice.payment_request} />}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentDetailDialog({ payment, btcUsd, onClose }: { payment: Payment; btcUsd: number | null; onClose: () => void }) {
  const fee = payment.fee_sats ?? 0;
  const amount = payment.amount_sats ?? 0;
  const total = amount + fee;
  const totalUsd = satsToUsd(total, btcUsd);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Payment details</DialogTitle>
          <DialogDescription>Lightning payment</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <AmountHero sats={amount} btcUsd={btcUsd} status={payment.status} icon={<ArrowUpRight className="h-4 w-4" />} />
          {payment.error_message && (
            <div role="alert" className="mb-4 flex gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
              <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              {payment.error_message}
            </div>
          )}
          <dl className="divide-y">
            <DetailRow label="Reference" value={payment.reference} copyable={payment.reference} />
            <DetailRow label="Network fee" value={fee > 0 ? formatSats(fee) : 'None'} />
            <DetailRow label="Total" value={`${formatSats(total)}${totalUsd === null ? '' : ` (${formatUsd(totalUsd)})`}`} />
            <DetailRow label="Created" value={formatDateTime(payment.created_at)} />
            <DetailRow label="Completed" value={payment.completed_at ? formatDateTime(payment.completed_at) : undefined} />
            {payment.payment_hash && <HashRow label="Payment hash" value={payment.payment_hash} />}
            {payment.preimage && <HashRow label="Preimage" value={payment.preimage} />}
            {payment.transaction_id && <HashRow label="Transaction ID" value={payment.transaction_id} />}
          </dl>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Close</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
