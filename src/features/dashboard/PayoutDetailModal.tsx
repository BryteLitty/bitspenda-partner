import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { CopyButton } from '@/components/shared/CopyButton';
import type { Payout } from '@/types/payout';
import { formatUsd, formatCurrency, formatDateTime, formatSats, formatNumber, humanizeEnum } from '@/lib/format';
import { formatStablecoin } from '@/lib/stablecoin';
import { SimulateActions, type SimulateAction } from '@/features/sandbox/SimulateActions';
import * as sandboxApi from '@/api/sandbox';
import { depositChainLabel, depositCreditLabel } from '@/lib/deposit-payout';

interface PayoutDetailModalProps {
  payout: Payout;
  onClose: () => void;
}

function DetailRow({ label, value, copyable, mono }: { label: string; value?: string | null; copyable?: boolean; mono?: boolean }) {
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1">
        <span className={`num truncate text-right text-sm font-medium ${mono ? 'font-mono text-xs' : ''}`}>{value}</span>
        {copyable && <CopyButton value={value} label={label} />}
      </dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
      <dl className="divide-y">{children}</dl>
    </section>
  );
}

function InvoiceDisplay({ invoice }: { invoice: string }) {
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

export function PayoutDetailModal({ payout, onClose }: PayoutDetailModalProps) {
  const reference = payout.tenant_reference || payout.reference;
  const deposit = payout.funding === 'deposit';
  const credit = payout.deposit_credit;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Payout details</DialogTitle>
          <DialogDescription>{reference ? `Reference ${reference}` : `Quote ${payout.quote_id}`}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="mb-5 flex flex-col items-center gap-2 rounded-lg bg-muted/60 px-4 py-5 text-center">
            <StatusBadge status={payout.status} />
            <p className="num font-heading text-3xl font-semibold tracking-tight">{formatUsd(payout.usd_amount ?? payout.amount)}</p>
            <p className="num text-sm text-muted-foreground">{formatCurrency(payout.settlement_amount, payout.to_currency)} to recipient</p>
          </div>

          {payout.status === 'expired' && deposit && (
            <p role="note" className="mb-5 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
              This payout expired before its deposit arrived, so nothing was sent to the recipient. Any amount received is credited back to your {payout.from_asset} balance automatically after a check, which can take up to about an hour.
            </p>
          )}

          {payout.error_message && (
            <div role="alert" className="mb-5 flex gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
              <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              {payout.error_message}
            </div>
          )}

          <Section title="Transaction">
            <DetailRow label="Reference" value={reference} copyable />
            <DetailRow label="Quote ID" value={payout.quote_id} copyable mono />
            <DetailRow label="External ID" value={payout.external_id} copyable mono />
            <DetailRow label="Country" value={payout.country} />
            <DetailRow label="Source" value={payout.source ? humanizeEnum(payout.source) : null} />
            {payout.exchange_rate && (
              <DetailRow label="Exchange rate" value={`1 USD = ${formatNumber(payout.exchange_rate.rate, 2)} ${payout.to_currency}`} />
            )}
            <DetailRow label="Fees" value={formatUsd(payout.fees)} />
            {payout.total_amount && <DetailRow label="Total charged" value={formatUsd(payout.total_amount)} />}
          </Section>

          {payout.beneficiary && (
            <Section title="Recipient">
              <DetailRow label="Type" value={humanizeEnum(payout.beneficiary.type)} />
              <DetailRow label="Name" value={payout.beneficiary.account_name} />
              <DetailRow label="Account" value={payout.beneficiary.account_number} copyable />
              <DetailRow label="Bank code" value={payout.beneficiary.bank_code} />
              <DetailRow label="Network" value={payout.beneficiary.network} />
            </Section>
          )}

          {deposit && (
            <Section title="On-chain deposit">
              <DetailRow label="Amount to send" value={payout.amount_to_send ? `${payout.amount_to_send} ${payout.from_asset}` : null} />
              <DetailRow label="Network" value={payout.deposit_chain ? depositChainLabel(payout.deposit_chain) : null} />
              <DetailRow label="Deposit address" value={payout.deposit_address} copyable mono />
              <DetailRow label="Deposit window closes" value={payout.deposit_expires_at ? formatDateTime(payout.deposit_expires_at) : null} />
            </Section>
          )}

          {credit && (
            <Section title="Credited to your balance">
              <DetailRow label="Status" value={depositCreditLabel(credit)} />
              <DetailRow label="Amount" value={formatStablecoin(credit.amount, credit.asset)} />
              <DetailRow label="Credited" value={formatDateTime(credit.created_at)} />
            </Section>
          )}

          {payout.customer_invoice && (
            <Section title="Payment">
              <DetailRow label="Amount" value={payout.customer_sats ? formatSats(payout.customer_sats) : null} />
              <InvoiceDisplay invoice={payout.customer_invoice} />
            </Section>
          )}

          <Section title="Timeline">
            <DetailRow label="Created" value={formatDateTime(payout.created_at)} />
            {payout.initialized_at && <DetailRow label="Initialized" value={formatDateTime(payout.initialized_at)} />}
            {payout.finalized_at && <DetailRow label="Finalized" value={formatDateTime(payout.finalized_at)} />}
            {payout.completed_at && <DetailRow label="Completed" value={formatDateTime(payout.completed_at)} />}
            {payout.expires_at && <DetailRow label="Expires" value={formatDateTime(payout.expires_at)} />}
          </Section>
          <SimulateActions className="mt-5" actions={payoutSimulations(payout)} onDone={onClose} />
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Test mode: what can be settled for this payout right now. */
function payoutSimulations(payout: Payout): SimulateAction[] {
  const later = 'Its status updates on the next check, within a minute.';
  switch (payout.status) {
    case 'awaiting_payment':
      return payout.customer_invoice
        ? [
            { label: 'Mark invoice paid', done: `Invoice marked paid. ${later}`, run: () => sandboxApi.simulateLightning(payout.customer_invoice!, 'pay') },
            { label: 'Expire invoice', done: `Invoice expired. ${later}`, tone: 'negative', run: () => sandboxApi.simulateLightning(payout.customer_invoice!, 'expire') },
          ]
        : [];
    case 'awaiting_deposit': {
      const asset = payout.from_asset?.toUpperCase();
      return payout.deposit_address && payout.amount_to_send && (asset === 'USDT' || asset === 'USDC')
        ? [{ label: 'Send the deposit', done: `Test deposit sent. ${later}`, run: () => sandboxApi.simulateDeposit(payout.deposit_address!, payout.amount_to_send!, asset) }]
        : [];
    }
    case 'pending':
    case 'processing':
      return [
        { label: 'Complete payout', done: `Payout completed. ${later}`, run: () => sandboxApi.simulatePayout(payout.id, 'complete') },
        { label: 'Fail payout', done: `Payout failed. ${later}`, tone: 'negative', run: () => sandboxApi.simulatePayout(payout.id, 'fail') },
      ];
  }
  return [];
}
