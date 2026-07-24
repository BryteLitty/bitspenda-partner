import { X, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Payout } from '@/types/payout';

interface PayoutDetailModalProps {
  payout: Payout;
  onClose: () => void;
}

const STATUS_STYLES: Record<string, string> = {
  completed: 'bg-green-50 text-green-700 border-green-200',
  processing: 'bg-blue-50 text-blue-700 border-blue-200',
  awaiting_payment: 'bg-amber-50 text-amber-700 border-amber-200',
  quote: 'bg-gray-100 text-gray-600 border-gray-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  expired: 'bg-gray-100 text-gray-500 border-gray-200',
  cancelled: 'bg-gray-100 text-gray-500 border-gray-200',
};

function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}

function DetailRow({ label, value, copyable }: { label: string; value?: string | null; copyable?: boolean }) {
  const [copied, setCopied] = useState(false);

  if (!value) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex justify-between py-2 border-b border-gray-100 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-right max-w-[200px] truncate">{value}</span>
        {copyable && (
          <button onClick={handleCopy} className="text-muted-foreground hover:text-foreground">
            {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
    </div>
  );
}

function InvoiceDisplay({ invoice }: { invoice: string }) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(invoice);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">Lightning Invoice</span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-blue-600 hover:text-blue-700"
          >
            {expanded ? 'Collapse' : 'Expand'}
          </button>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded border hover:bg-gray-50"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-green-600" />
                <span className="text-green-600">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      <div
        className={`p-3 bg-gray-50 rounded-lg border text-xs font-mono break-all ${
          expanded ? 'max-h-48 overflow-y-auto' : 'max-h-20 overflow-hidden'
        }`}
      >
        {invoice}
      </div>
    </div>
  );
}

export function PayoutDetailModal({ payout, onClose }: PayoutDetailModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold">Transaction Details</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto max-h-[calc(90vh-120px)]">
          {/* Status Badge */}
          <div className="flex justify-center mb-4">
            <span className={`text-sm font-medium px-3 py-1.5 rounded-full border ${STATUS_STYLES[payout.status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
              {payout.status.replace('_', ' ')}
            </span>
          </div>

          {/* Amount Section */}
          <div className="text-center mb-6">
            <p className="text-3xl font-bold">
              ${payout.usd_amount || payout.amount}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {payout.settlement_amount} {payout.to_currency}
            </p>
          </div>

          {/* Error Message */}
          {payout.error_message && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-700">{payout.error_message}</p>
            </div>
          )}

          {/* Details */}
          <div className="space-y-1">
            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Transaction Info</h3>
            <DetailRow label="Reference" value={payout.tenant_reference || payout.reference} copyable />
            <DetailRow label="Quote ID" value={payout.quote_id} copyable />
            <DetailRow label="External ID" value={payout.external_id} copyable />
            <DetailRow label="Country" value={payout.country} />
            <DetailRow label="Source" value={payout.source} />
            {payout.exchange_rate && (
              <DetailRow label="Exchange Rate" value={`1 USD = ${payout.exchange_rate.rate} ${payout.to_currency}`} />
            )}
            <DetailRow label="Fees" value={`$${payout.fees}`} />
          </div>

          {/* Beneficiary */}
          {payout.beneficiary && (
            <div className="mt-4 space-y-1">
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Beneficiary</h3>
              <DetailRow label="Type" value={payout.beneficiary.type?.replace('_', ' ')} />
              <DetailRow label="Account" value={payout.beneficiary.account_number} copyable />
              <DetailRow label="Name" value={payout.beneficiary.account_name} />
              {payout.beneficiary.bank_code && (
                <DetailRow label="Bank Code" value={payout.beneficiary.bank_code} />
              )}
              {payout.beneficiary.network && (
                <DetailRow label="Network" value={payout.beneficiary.network} />
              )}
            </div>
          )}

          {/* Lightning Invoice */}
          {payout.customer_invoice && (
            <div className="mt-4 space-y-2">
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Payment</h3>
              <DetailRow label="Sats" value={payout.customer_sats} />
              <InvoiceDisplay invoice={payout.customer_invoice} />
            </div>
          )}

          {/* Timestamps */}
          <div className="mt-4 space-y-1">
            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Timeline</h3>
            <DetailRow label="Created" value={formatDateTime(payout.created_at)} />
            {payout.initialized_at && (
              <DetailRow label="Initialized" value={formatDateTime(payout.initialized_at)} />
            )}
            {payout.finalized_at && (
              <DetailRow label="Finalized" value={formatDateTime(payout.finalized_at)} />
            )}
            {payout.completed_at && (
              <DetailRow label="Completed" value={formatDateTime(payout.completed_at)} />
            )}
            {payout.expires_at && (
              <DetailRow label="Expires" value={formatDateTime(payout.expires_at)} />
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t">
          <Button variant="outline" className="w-full" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
