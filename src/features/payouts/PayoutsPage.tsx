import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RefreshCw, X, Copy, Check, AlertCircle, Send, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import * as payoutsApi from '@/api/payouts';
import * as walletApi from '@/api/wallet';
import { getErrorMessage } from '@/api/client';
import type { Payout, PayoutStats } from '@/types/payout';
import type { Invoice, Payment } from '@/types/wallet';

// Helper to convert sats to USD
function satsToUsd(sats: number, btcRate: number): string {
  if (!btcRate || btcRate === 0) return '$0.00';
  const btc = sats / 100_000_000;
  const usd = btc * btcRate;
  return `$${usd.toFixed(2)}`;
}

// Unified transaction type
type TransactionType = 'payout' | 'deposit' | 'wallet_payment';

interface UnifiedTransaction {
  id: string;
  type: TransactionType;
  amount: string;
  status: string;
  reference: string;
  created_at: string;
  details?: string;
  original: Payout | Invoice | Payment;
}

const TYPE_CONFIG: Record<TransactionType, { bg: string; icon: React.ReactNode; label: string }> = {
  payout: { bg: 'bg-orange-100 text-orange-700', icon: <Send className="h-3 w-3" />, label: 'Payout' },
  deposit: { bg: 'bg-green-100 text-green-700', icon: <ArrowDownLeft className="h-3 w-3" />, label: 'Deposit' },
  wallet_payment: { bg: 'bg-blue-100 text-blue-700', icon: <ArrowUpRight className="h-3 w-3" />, label: 'Payment' },
};

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'completed':
    case 'credited':
    case 'paid':
      return 'bg-green-100 text-green-800';
    case 'processing':
    case 'dispatching':
      return 'bg-blue-100 text-blue-800';
    case 'awaiting_payment':
    case 'pending':
    case 'created':
      return 'bg-yellow-100 text-yellow-800';
    case 'quote':
      return 'bg-gray-100 text-gray-800';
    case 'failed':
      return 'bg-red-100 text-red-800';
    case 'expired':
      return 'bg-orange-100 text-orange-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString();
}

// Copyable field component
function CopyField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex items-center justify-between group">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className={`text-sm ${mono ? 'font-mono' : 'font-medium'}`}>{value}</span>
        <button
          onClick={copy}
          className="opacity-0 group-hover:opacity-100 p-1 hover:bg-muted rounded transition-opacity"
        >
          {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3 text-muted-foreground" />}
        </button>
      </div>
    </div>
  );
}

// Lightning Invoice Display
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
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded border hover:bg-muted"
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
        className={`p-3 bg-muted rounded-lg text-xs font-mono break-all ${
          expanded ? 'max-h-48 overflow-y-auto' : 'max-h-20 overflow-hidden'
        }`}
      >
        {invoice}
      </div>
    </div>
  );
}

// Invoice (Deposit) Detail Modal
function InvoiceDetailModal({ invoice, onClose, btcRate }: { invoice: Invoice; onClose: () => void; btcRate: number }) {
  const isPending = invoice.status === 'pending' || invoice.status === 'created';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-background rounded-xl shadow-lg border w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <ArrowDownLeft className="h-4 w-4 text-green-600" />
            </div>
            <div>
              <h2 className="font-semibold">Deposit Details</h2>
              <p className="text-xs text-muted-foreground">Lightning invoice</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-lg transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Amount & Status */}
          <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
            <div>
              <p className="text-xs text-muted-foreground">Amount</p>
              <p className="text-2xl font-bold">{invoice.amount_sats.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">sats</span></p>
              <p className="text-sm text-muted-foreground">{satsToUsd(invoice.amount_sats, btcRate)}</p>
              {invoice.description && (
                <p className="text-xs text-muted-foreground truncate max-w-[200px]">{invoice.description}</p>
              )}
            </div>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${getStatusBadgeClass(invoice.status)}`}>
              {invoice.status}
            </span>
          </div>

          {/* Details Grid */}
          <div className="space-y-3">
            {invoice.reference && (
              <CopyField label="Reference" value={invoice.reference} />
            )}

            <div className="flex justify-between items-center py-2 border-b">
              <span className="text-sm text-muted-foreground">Created</span>
              <span className="text-sm">{formatDate(invoice.created_at)}</span>
            </div>

            {invoice.expires_at && (
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-sm text-muted-foreground">Expires</span>
                <span className="text-sm">{formatDate(invoice.expires_at)}</span>
              </div>
            )}
          </div>

          {/* Lightning Invoice */}
          {invoice.payment_request && isPending && (
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Lightning Invoice</h3>
              <InvoiceDisplay invoice={invoice.payment_request} />
            </div>
          )}

          {/* Technical Details */}
          {(invoice.payment_hash || invoice.preimage) && (
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Technical Details</h3>

              {invoice.payment_hash && (
                <HashDisplay label="Payment Hash" value={invoice.payment_hash} />
              )}

              {invoice.preimage && (
                <HashDisplay label="Preimage" value={invoice.preimage} />
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t">
          <Button onClick={onClose} variant="outline" className="w-full">
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// Hash Display Component (for long hashes)
function HashDisplay({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const truncated = value.length > 20 ? `${value.slice(0, 12)}...${value.slice(-8)}` : value;

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</span>
      <div className="flex items-center gap-2 p-2.5 bg-muted/50 rounded-lg border">
        <code className="flex-1 text-xs font-mono text-foreground truncate" title={value}>
          {truncated}
        </code>
        <button
          onClick={handleCopy}
          className="shrink-0 p-1.5 hover:bg-background rounded transition-colors"
          title="Copy to clipboard"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-green-600" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </button>
      </div>
    </div>
  );
}

// Wallet Payment Detail Modal
function WalletPaymentDetailModal({ payment, onClose, btcRate }: { payment: Payment; onClose: () => void; btcRate: number }) {
  const totalSats = (payment.amount_sats || 0) + (payment.fee_sats || 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-background rounded-xl shadow-lg border w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <ArrowUpRight className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <h2 className="font-semibold">Payment Details</h2>
              <p className="text-xs text-muted-foreground">Lightning payment</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-lg transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Amount & Status */}
          <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
            <div>
              <p className="text-xs text-muted-foreground">Amount</p>
              <p className="text-2xl font-bold">{(payment.amount_sats || 0).toLocaleString()} <span className="text-sm font-normal text-muted-foreground">sats</span></p>
              <p className="text-sm text-muted-foreground">{satsToUsd(payment.amount_sats || 0, btcRate)}</p>
              {payment.fee_sats && payment.fee_sats > 0 && (
                <p className="text-xs text-muted-foreground">+ {payment.fee_sats.toLocaleString()} sats fee ({satsToUsd(payment.fee_sats, btcRate)})</p>
              )}
            </div>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${getStatusBadgeClass(payment.status)}`}>
              {payment.status}
            </span>
          </div>

          {/* Details Grid */}
          <div className="space-y-3">
            <CopyField label="Reference" value={payment.reference} />

            <div className="flex justify-between items-center py-2 border-b">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-sm font-semibold">{totalSats.toLocaleString()} sats ({satsToUsd(totalSats, btcRate)})</span>
            </div>

            <div className="flex justify-between items-center py-2 border-b">
              <span className="text-sm text-muted-foreground">Created</span>
              <span className="text-sm">{formatDate(payment.created_at)}</span>
            </div>

            {payment.completed_at && (
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-sm text-muted-foreground">Completed</span>
                <span className="text-sm">{formatDate(payment.completed_at)}</span>
              </div>
            )}
          </div>

          {/* Technical Details */}
          {(payment.payment_hash || payment.preimage || payment.transaction_id) && (
            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Technical Details</h3>

              {payment.payment_hash && (
                <HashDisplay label="Payment Hash" value={payment.payment_hash} />
              )}

              {payment.preimage && (
                <HashDisplay label="Preimage" value={payment.preimage} />
              )}

              {payment.transaction_id && (
                <HashDisplay label="Transaction ID" value={payment.transaction_id} />
              )}
            </div>
          )}

          {/* Error Message */}
          {payment.error_message && (
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <p className="text-sm text-red-700">{payment.error_message}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t">
          <Button onClick={onClose} variant="outline" className="w-full">
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// Payout Detail Modal
function PayoutDetailModal({ payout, onClose }: { payout: Payout; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-background rounded-lg border w-full max-w-lg mx-4 max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold">Payout Details</h2>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto max-h-[calc(90vh-130px)]">
          {/* Status */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Status</span>
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeClass(payout.status)}`}>
              {payout.status}
            </span>
          </div>

          {/* Reference */}
          <CopyField label="Reference" value={payout.tenant_reference || payout.quote_id} />

          {/* Quote ID */}
          <CopyField label="Quote ID" value={payout.quote_id} mono />

          <hr />

          {/* Amount */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Amount (USD)</span>
            <span className="text-sm font-medium">${payout.usd_amount || payout.amount}</span>
          </div>

          {/* Settlement */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Settlement</span>
            <span className="text-sm font-medium">{payout.settlement_amount} {payout.to_currency}</span>
          </div>

          {/* Fees */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Fees</span>
            <span className="text-sm">${payout.fees}</span>
          </div>

          {/* Total */}
          {payout.total_amount && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-sm font-medium">${payout.total_amount}</span>
            </div>
          )}

          {/* Exchange Rate */}
          {payout.exchange_rate?.rate && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Exchange Rate</span>
              <span className="text-sm">{payout.exchange_rate.rate}</span>
            </div>
          )}

          <hr />

          {/* Country */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Country</span>
            <span className="text-sm">{payout.country}</span>
          </div>

          {/* Beneficiary */}
          {payout.beneficiary && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Beneficiary Type</span>
                <span className="text-sm">{payout.beneficiary.type}</span>
              </div>
              {payout.beneficiary.account_name && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Account Name</span>
                  <span className="text-sm">{payout.beneficiary.account_name}</span>
                </div>
              )}
              {payout.beneficiary.account_number && (
                <CopyField label="Account Number" value={payout.beneficiary.account_number} mono />
              )}
              {payout.beneficiary.network && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Network</span>
                  <span className="text-sm">{payout.beneficiary.network}</span>
                </div>
              )}
            </>
          )}

          {/* Lightning Invoice */}
          {payout.customer_invoice && (
            <>
              <hr />
              <div className="space-y-3">
                <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Payment</h3>
                {payout.customer_sats && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Amount (sats)</span>
                    <span className="text-sm font-medium">{Number(payout.customer_sats).toLocaleString()} sats</span>
                  </div>
                )}
                <InvoiceDisplay invoice={payout.customer_invoice} />
              </div>
            </>
          )}

          <hr />

          {/* Timestamps */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Created</span>
            <span className="text-sm">{formatDate(payout.created_at)}</span>
          </div>

          {payout.initialized_at && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Initialized</span>
              <span className="text-sm">{formatDate(payout.initialized_at)}</span>
            </div>
          )}

          {payout.completed_at && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Completed</span>
              <span className="text-sm">{formatDate(payout.completed_at)}</span>
            </div>
          )}

          {/* Error */}
          {payout.error_message && (
            <div className="rounded-md bg-red-50 p-3">
              <p className="text-sm text-red-800">{payout.error_message}</p>
            </div>
          )}
        </div>

        <div className="p-4 border-t">
          <Button onClick={onClose} variant="outline" className="w-full">
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PayoutsPage() {
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [stats, setStats] = useState<PayoutStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPayout, setSelectedPayout] = useState<Payout | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [btcRate, setBtcRate] = useState<number>(0);

  // Filters
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [referenceFilter, setReferenceFilter] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [payoutsRes, statsRes, invoicesRes, paymentsRes, rateRes] = await Promise.all([
        payoutsApi.listPayouts({ page: 1, per_page: 100 }),
        payoutsApi.getPayoutStats(),
        walletApi.listInvoices(100, 0).catch(() => ({ data: [], total: 0 })),
        walletApi.listPayments(100, 0).catch(() => ({ data: [], total: 0 })),
        walletApi.getBTCRate().catch(() => ({ btc_usd: 0 })),
      ]);
      setPayouts(payoutsRes.data);
      setStats(statsRes);
      setInvoices(invoicesRes.data || []);
      setPayments(paymentsRes.data || []);
      setBtcRate(rateRes.btc_usd || 0);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Combine all transactions
  const allTransactions: UnifiedTransaction[] = [
    ...payouts.map((p): UnifiedTransaction => ({
      id: p.id,
      type: 'payout',
      amount: `$${p.usd_amount || p.amount}`,
      status: p.status,
      reference: p.tenant_reference || p.quote_id.slice(0, 12),
      details: `${p.settlement_amount} ${p.to_currency}`,
      created_at: p.created_at,
      original: p,
    })),
    ...invoices.map((inv): UnifiedTransaction => ({
      id: inv.id,
      type: 'deposit',
      amount: `${inv.amount_sats.toLocaleString()} sats`,
      status: inv.status,
      reference: inv.reference || inv.description.slice(0, 20),
      details: inv.description,
      created_at: inv.created_at,
      original: inv,
    })),
    ...payments.map((pay): UnifiedTransaction => ({
      id: pay.id,
      type: 'wallet_payment',
      amount: `${pay.amount_sats?.toLocaleString() || 0} sats`,
      status: pay.status,
      reference: pay.reference,
      details: pay.fee_sats ? `Fee: ${pay.fee_sats} sats` : undefined,
      created_at: pay.created_at,
      original: pay,
    })),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Apply filters
  const filteredTransactions = allTransactions.filter((tx) => {
    if (typeFilter && tx.type !== typeFilter) return false;
    if (statusFilter && tx.status !== statusFilter) return false;
    if (referenceFilter && !tx.reference.toLowerCase().includes(referenceFilter.toLowerCase())) return false;
    return true;
  });

  // Calculate combined stats
  const totalTransactions = payouts.length + invoices.length + payments.length;
  const totalDeposits = invoices.filter(i => i.status === 'credited' || i.status === 'paid').length;
  const totalWalletPayments = payments.filter(p => p.status === 'paid').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <p className="text-sm text-muted-foreground">View and track all your transactions</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Stats Cards - 5 boxes */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        {/* Total Transactions */}
        <div className="rounded-xl bg-gradient-to-br from-[#F7931A] to-[#E8820C] p-4 text-white relative overflow-hidden">
          <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
          <div className="relative">
            <p className="text-xs text-white/80">Total</p>
            <p className="text-3xl font-extrabold mt-1">{totalTransactions}</p>
            <p className="text-[10px] text-white/60 mt-1">All transactions</p>
          </div>
        </div>

        {/* Volume */}
        <div className="rounded-xl bg-amber-100 p-4 relative overflow-hidden">
          <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-amber-200 rounded-full" />
          <div className="relative">
            <p className="text-xs text-amber-700/70">Volume</p>
            <p className="text-3xl font-bold mt-1 text-amber-900">
              ${stats ? parseFloat(stats.total_volume_usd).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) : '0'}
            </p>
            <p className="text-[10px] text-amber-700/50 mt-1">Payout volume</p>
          </div>
        </div>

        {/* Payouts */}
        <div className="rounded-xl bg-gray-900 p-4 text-white relative overflow-hidden">
          <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
          <div className="relative">
            <p className="text-xs text-white/60">Payouts</p>
            <p className="text-3xl font-bold mt-1">{stats?.completed_payouts || 0}</p>
            <p className="text-[10px] text-white/40 mt-1">Completed</p>
          </div>
        </div>

        {/* Deposits */}
        <div className="rounded-xl bg-green-50 p-4 relative overflow-hidden">
          <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-green-100 rounded-full" />
          <div className="relative">
            <p className="text-xs text-green-600/70">Deposits</p>
            <p className="text-3xl font-bold mt-1 text-green-600">{totalDeposits}</p>
            <p className="text-[10px] text-green-600/50 mt-1">Received</p>
          </div>
        </div>

        {/* Wallet Payments */}
        <div className="rounded-xl bg-blue-50 p-4 relative overflow-hidden">
          <div className="absolute -top-4 -left-4 w-16 h-16 bg-blue-100 rounded-full" />
          <div className="relative">
            <p className="text-xs text-blue-600/70">Payments</p>
            <p className="text-3xl font-bold mt-1 text-blue-600">{totalWalletPayments}</p>
            <p className="text-[10px] text-blue-600/50 mt-1">Wallet sent</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <h2 className="font-medium">All Transactions</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                placeholder="Search by reference..."
                value={referenceFilter}
                onChange={(e) => setReferenceFilter(e.target.value)}
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-10 w-full sm:w-[140px] rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">All types</option>
              <option value="payout">Payouts</option>
              <option value="deposit">Deposits</option>
              <option value="wallet_payment">Payments</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 w-full sm:w-[140px] rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">All statuses</option>
              <option value="completed">Completed</option>
              <option value="credited">Credited</option>
              <option value="paid">Paid</option>
              <option value="processing">Processing</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="expired">Expired</option>
            </select>
            <Button onClick={loadData} variant="outline" size="icon">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <LoadingSpinner />
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No transactions found
            </div>
          ) : (
            <>
              {/* Table */}
              <div className="rounded-md border overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="h-10 px-4 text-left font-medium">Type</th>
                      <th className="h-10 px-4 text-left font-medium">Reference</th>
                      <th className="h-10 px-4 text-left font-medium">Status</th>
                      <th className="h-10 px-4 text-left font-medium">Amount</th>
                      <th className="h-10 px-4 text-left font-medium">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTransactions.map((tx) => (
                      <tr
                        key={`${tx.type}-${tx.id}`}
                        className="border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => {
                          if (tx.type === 'payout') {
                            setSelectedPayout(tx.original as Payout);
                          } else if (tx.type === 'deposit') {
                            setSelectedInvoice(tx.original as Invoice);
                          } else if (tx.type === 'wallet_payment') {
                            setSelectedPayment(tx.original as Payment);
                          }
                        }}
                      >
                        <td className="p-4">
                          <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${TYPE_CONFIG[tx.type].bg}`}>
                            {TYPE_CONFIG[tx.type].icon}
                            {TYPE_CONFIG[tx.type].label}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="font-medium">{tx.reference}</div>
                          {tx.details && (
                            <div className="text-xs text-muted-foreground">{tx.details}</div>
                          )}
                        </td>
                        <td className="p-4">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getStatusBadgeClass(tx.status)}`}>
                            {tx.status}
                          </span>
                        </td>
                        <td className="p-4 font-medium">
                          {tx.amount}
                        </td>
                        <td className="p-4 text-muted-foreground text-xs">
                          {formatDate(tx.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Results count */}
              <div className="text-sm text-muted-foreground">
                Showing {filteredTransactions.length} of {allTransactions.length} transactions
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Detail Modals */}
      {selectedPayout && (
        <PayoutDetailModal
          payout={selectedPayout}
          onClose={() => setSelectedPayout(null)}
        />
      )}
      {selectedInvoice && (
        <InvoiceDetailModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          btcRate={btcRate}
        />
      )}
      {selectedPayment && (
        <WalletPaymentDetailModal
          payment={selectedPayment}
          onClose={() => setSelectedPayment(null)}
          btcRate={btcRate}
        />
      )}
    </div>
  );
}
