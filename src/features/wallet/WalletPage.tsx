import { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
  Copy,
  Check,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Zap,
  QrCode,
} from 'lucide-react';
import * as walletApi from '@/api/wallet';
import { getErrorMessage } from '@/api/client';
import type { WalletBalance, Invoice, Payment } from '@/types/wallet';
import { QRCodeSVG } from 'qrcode.react';

const SATS_PER_BTC = 100_000_000;

function satsToUsd(sats: number, btcRate: number): number {
  if (btcRate <= 0) return 0;
  return (sats / SATS_PER_BTC) * btcRate;
}

function formatUsd(amount: number): string {
  if (amount < 0.01) return '< $0.01';
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatSats(sats: number): string {
  return sats.toLocaleString();
}

function formatCompactSats(sats: number): string {
  if (sats >= 1_000_000) return `${(sats / 1_000_000).toFixed(1)}M`;
  if (sats >= 1_000) return `${(sats / 1_000).toFixed(1)}K`;
  return sats.toString();
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString();
}

function getInvoiceStatusBadge(status: string): string {
  switch (status) {
    case 'credited':
    case 'paid':
      return 'bg-green-100 text-green-800';
    case 'pending':
    case 'created':
      return 'bg-yellow-100 text-yellow-800';
    case 'expired':
      return 'bg-orange-100 text-orange-800';
    case 'failed':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

function getPaymentStatusBadge(status: string): string {
  switch (status) {
    case 'paid':
      return 'bg-green-100 text-green-800';
    case 'dispatching':
    case 'created':
      return 'bg-yellow-100 text-yellow-800';
    case 'failed':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

// Copy button component
function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setError(false);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError(true);
      setTimeout(() => setError(false), 1500);
    }
  };

  return (
    <button
      onClick={copy}
      className="p-1 hover:bg-muted rounded transition-colors"
      title={error ? 'Failed to copy' : copied ? 'Copied!' : 'Copy to clipboard'}
    >
      {error ? (
        <AlertCircle className="h-4 w-4 text-red-500" />
      ) : copied ? (
        <Check className="h-4 w-4 text-green-600" />
      ) : (
        <Copy className="h-4 w-4 text-muted-foreground" />
      )}
    </button>
  );
}

// Create Invoice Modal
function CreateInvoiceModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: (invoice: Invoice) => void;
}) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdInvoice, setCreatedInvoice] = useState<Invoice | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !description) return;

    setLoading(true);
    setError('');
    try {
      const invoice = await walletApi.createInvoice({
        amount: parseInt(amount, 10),
        description,
      });
      setCreatedInvoice(invoice);
      onSuccess(invoice);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-background rounded-lg border w-full max-w-md mx-4">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold">
            {createdInvoice ? 'Invoice Created' : 'Create Invoice'}
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          {createdInvoice ? (
            <div className="space-y-4">
              <div className="flex justify-center">
                <div className="p-4 bg-white rounded-lg">
                  <QRCodeSVG value={createdInvoice.payment_request} size={200} />
                </div>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold">{formatSats(createdInvoice.amount_sats)} sats</p>
                <p className="text-sm text-muted-foreground">{createdInvoice.description}</p>
              </div>
              <div className="space-y-2">
                <Label>Lightning Invoice</Label>
                <div className="flex items-center gap-2">
                  <Input
                    value={createdInvoice.payment_request}
                    readOnly
                    className="font-mono text-xs"
                  />
                  <CopyButton value={createdInvoice.payment_request} />
                </div>
              </div>
              <Button onClick={onClose} className="w-full">
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="amount">Amount (sats)</Label>
                <Input
                  id="amount"
                  type="number"
                  placeholder="1000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  min="1"
                  max="20000000"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Input
                  id="description"
                  placeholder="Payment for..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <LoadingSpinner className="h-4 w-4" /> : 'Create Invoice'}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// Generate unique reference
function generateReference(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `pay-${timestamp}-${random}`;
}

// Pay Invoice Modal
function PayInvoiceModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [mode, setMode] = useState<'invoice' | 'address'>('invoice');
  const [invoice, setInvoice] = useState('');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);
    setError('');
    try {
      const reference = generateReference();
      if (mode === 'invoice') {
        await walletApi.payInvoice({ request: invoice, reference });
      } else {
        await walletApi.payLightningAddress({
          destination: address,
          amount_sats: parseInt(amount, 10),
          reference,
        });
      }
      setSuccess(true);
      onSuccess();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-background rounded-lg border w-full max-w-md mx-4">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold">Send Payment</h2>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          {success ? (
            <div className="text-center space-y-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                <Check className="h-8 w-8 text-green-600" />
              </div>
              <p className="text-lg font-medium">Payment Sent!</p>
              <Button onClick={onClose} className="w-full">
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}

              {/* Mode selector */}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={mode === 'invoice' ? 'default' : 'outline'}
                  className="flex-1"
                  onClick={() => setMode('invoice')}
                >
                  <QrCode className="h-4 w-4 mr-2" />
                  Invoice
                </Button>
                <Button
                  type="button"
                  variant={mode === 'address' ? 'default' : 'outline'}
                  className="flex-1"
                  onClick={() => setMode('address')}
                >
                  <Zap className="h-4 w-4 mr-2" />
                  LN Address
                </Button>
              </div>

              {mode === 'invoice' ? (
                <div className="space-y-2">
                  <Label htmlFor="invoice">Lightning Invoice</Label>
                  <Input
                    id="invoice"
                    placeholder="lnbc..."
                    value={invoice}
                    onChange={(e) => setInvoice(e.target.value)}
                    className="font-mono text-sm"
                    required
                  />
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="address">Lightning Address</Label>
                    <Input
                      id="address"
                      placeholder="user@domain.com"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="payAmount">Amount (sats)</Label>
                    <Input
                      id="payAmount"
                      type="number"
                      placeholder="1000"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      min="1"
                      required
                    />
                  </div>
                </>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? <LoadingSpinner className="h-4 w-4" /> : 'Send Payment'}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// Invoice Detail Modal
function InvoiceDetailModal({
  invoice,
  onClose,
  onRefresh,
}: {
  invoice: Invoice;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [currentInvoice, setCurrentInvoice] = useState(invoice);

  const refresh = async () => {
    setLoading(true);
    try {
      const updated = await walletApi.getInvoice(invoice.id);
      setCurrentInvoice(updated);
      onRefresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-background rounded-lg border w-full max-w-md mx-4 max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold">Invoice Details</h2>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={refresh} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <button onClick={onClose} className="p-1 hover:bg-muted rounded">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto max-h-[calc(90vh-130px)]">
          {/* QR Code for pending invoices */}
          {(currentInvoice.status === 'pending' || currentInvoice.status === 'created') && (
            <div className="flex justify-center">
              <div className="p-4 bg-white rounded-lg">
                <QRCodeSVG value={currentInvoice.payment_request} size={180} />
              </div>
            </div>
          )}

          <div className="text-center">
            <p className="text-2xl font-bold">{formatSats(currentInvoice.amount_sats)} sats</p>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium mt-2 ${getInvoiceStatusBadge(currentInvoice.status)}`}
            >
              {currentInvoice.status}
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Description</span>
              <span className="text-sm font-medium">{currentInvoice.description}</span>
            </div>

            {currentInvoice.reference && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Reference</span>
                <span className="text-sm font-mono">{currentInvoice.reference}</span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Created</span>
              <span className="text-sm">{formatDate(currentInvoice.created_at)}</span>
            </div>

            {currentInvoice.expires_at && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Expires</span>
                <span className="text-sm">{formatDate(currentInvoice.expires_at)}</span>
              </div>
            )}

            {currentInvoice.payment_hash && (
              <div className="space-y-1">
                <span className="text-sm text-muted-foreground">Payment Hash</span>
                <div className="flex items-center gap-2">
                  <code className="text-xs bg-muted p-2 rounded flex-1 break-all">
                    {currentInvoice.payment_hash}
                  </code>
                  <CopyButton value={currentInvoice.payment_hash} />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Lightning Invoice</Label>
            <div className="flex items-center gap-2">
              <Input
                value={currentInvoice.payment_request}
                readOnly
                className="font-mono text-xs"
              />
              <CopyButton value={currentInvoice.payment_request} />
            </div>
          </div>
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

export function WalletPage() {
  const [balance, setBalance] = useState<WalletBalance | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [btcRate, setBtcRate] = useState<number>(0);
  const [invoicePagination, setInvoicePagination] = useState({ total: 0, limit: 10, offset: 0 });
  const [paymentPagination, setPaymentPagination] = useState({ total: 0, limit: 10, offset: 0 });
  const [activeTab, setActiveTab] = useState<'deposits' | 'payments'>('deposits');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [showPayInvoice, setShowPayInvoice] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  const loadBalance = useCallback(async () => {
    try {
      const bal = await walletApi.getBalance();
      setBalance(bal);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, []);

  const loadBtcRate = useCallback(async () => {
    try {
      const rate = await walletApi.getBTCRate();
      setBtcRate(rate.btc_usd);
    } catch {
      // Non-blocking - rate display will show '---'
    }
  }, []);

  const loadInvoices = useCallback(async () => {
    try {
      const res = await walletApi.listInvoices(invoicePagination.limit, invoicePagination.offset);
      setInvoices(res.data);
      setInvoicePagination({ total: res.total, limit: res.limit, offset: res.offset });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [invoicePagination.limit, invoicePagination.offset]);

  const loadPayments = useCallback(async () => {
    try {
      const res = await walletApi.listPayments(paymentPagination.limit, paymentPagination.offset);
      setPayments(res.data);
      setPaymentPagination({ total: res.total, limit: res.limit, offset: res.offset });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [paymentPagination.limit, paymentPagination.offset]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    await Promise.all([loadBalance(), loadBtcRate(), loadInvoices(), loadPayments()]);
    setLoading(false);
  }, [loadBalance, loadBtcRate, loadInvoices, loadPayments]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const invoicePages = Math.ceil(invoicePagination.total / invoicePagination.limit);
  const invoicePage = Math.floor(invoicePagination.offset / invoicePagination.limit) + 1;
  const paymentPages = Math.ceil(paymentPagination.total / paymentPagination.limit);
  const paymentPage = Math.floor(paymentPagination.offset / paymentPagination.limit) + 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Wallet</h1>
          <p className="text-sm text-muted-foreground">Manage your Lightning wallet</p>
        </div>
        <Button variant="outline" size="icon" onClick={loadAll}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <LoadingSpinner />
        </div>
      ) : (
        <>
          {/* Stats Grid - 5 boxes in a row */}
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
            {/* Account Balance - Box 1 */}
            <div className="col-span-1 h-full rounded-xl bg-gradient-to-br from-[#F7931A] to-[#E8820C] p-4 text-white relative overflow-hidden">
              <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
              <div className="relative h-full flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs text-white/80">Account Balance</p>
                  {balance?.status === 'active' ? (
                    <span className="px-1.5 py-0.5 bg-white/20 rounded-full text-[9px]">Active</span>
                  ) : balance?.status === 'frozen' ? (
                    <span className="px-1.5 py-0.5 bg-red-500/40 rounded-full text-[9px]">Frozen</span>
                  ) : null}
                </div>
                <p className="text-4xl font-extrabold mt-auto tracking-tight">
                  {balance && btcRate > 0
                    ? formatUsd(satsToUsd(balance.available_sats, btcRate))
                    : '$0.00'}
                </p>
                {balance && (
                  <p className="text-white/60 mt-1 flex items-center gap-1 text-xs">
                    <Zap className="h-3 w-3" />
                    <span className="font-mono">{balance.available_sats.toLocaleString()}</span>
                    <span className="text-white/40">sats</span>
                  </p>
                )}
              </div>
            </div>

            {/* Reserved - Box 2 */}
            <div className="col-span-1 rounded-xl bg-amber-100 p-4 relative overflow-hidden">
              <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-amber-200 rounded-full" />
              <div className="relative">
                <p className="text-xs text-amber-700/70">Reserved</p>
                <p className="text-3xl font-bold mt-2 text-amber-900">
                  {balance ? formatCompactSats(balance.reserved_sats) : '0'}
                </p>
                <p className="text-[10px] text-amber-700/50 mt-1">sats locked</p>
              </div>
            </div>

            {/* Deposits - Box 3 */}
            <div className="col-span-1 rounded-xl bg-green-50 p-4 relative overflow-hidden">
              <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-green-100 rounded-full" />
              <div className="relative">
                <p className="text-xs text-green-600/70">Deposits</p>
                <p className="text-3xl font-bold mt-2 text-green-600">{invoicePagination.total}</p>
                <p className="text-[10px] text-green-600/50 mt-1">Total invoices</p>
              </div>
            </div>

            {/* Payments - Box 4 */}
            <div className="col-span-1 rounded-xl bg-gray-900 p-4 text-white relative overflow-hidden">
              <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
              <div className="relative">
                <p className="text-xs text-white/60">Payments</p>
                <p className="text-3xl font-bold mt-2">{paymentPagination.total}</p>
                <p className="text-[10px] text-white/40 mt-1">Total sent</p>
              </div>
            </div>

            {/* Pending - Box 5 */}
            <div className="col-span-1 rounded-xl bg-blue-50 p-4 relative overflow-hidden">
              <div className="absolute -top-4 -left-4 w-16 h-16 bg-blue-100 rounded-full" />
              <div className="relative">
                <p className="text-xs text-blue-600/70">Pending</p>
                <p className="text-3xl font-bold mt-2 text-blue-600">
                  {invoices.filter(i => i.status === 'created' || i.status === 'pending').length}
                </p>
                <p className="text-[10px] text-blue-600/50 mt-1">Awaiting payment</p>
              </div>
            </div>
          </div>

          {balance?.status === 'frozen' && balance.frozen_reason && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-700">
                <AlertCircle className="h-4 w-4 inline mr-2" />
                Wallet frozen: {balance.frozen_reason}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button
              onClick={() => setShowCreateInvoice(true)}
              className="flex items-center gap-2 px-5 h-10 rounded-lg border border-gray-300 bg-white text-gray-700 font-medium hover:bg-gray-50 active:bg-gray-100 transition-colors"
            >
              <ArrowDownLeft className="h-4 w-4" />
              Receive
            </button>
            <button
              onClick={() => setShowPayInvoice(true)}
              disabled={!balance || balance.available_sats === 0 || balance.status === 'frozen'}
              className="flex items-center gap-2 px-5 h-10 rounded-lg bg-gradient-to-r from-[#F7931A] to-[#E8820C] text-white font-medium hover:from-[#E8820C] hover:to-[#D4740A] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ArrowUpRight className="h-4 w-4" />
              Send
            </button>
          </div>

          {/* Transactions */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setActiveTab('deposits')}
                  className={`text-sm font-medium pb-2 border-b-2 transition-colors ${
                    activeTab === 'deposits'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Deposits ({invoicePagination.total})
                </button>
                <button
                  onClick={() => setActiveTab('payments')}
                  className={`text-sm font-medium pb-2 border-b-2 transition-colors ${
                    activeTab === 'payments'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Payments ({paymentPagination.total})
                </button>
              </div>
            </CardHeader>
            <CardContent>
              {activeTab === 'deposits' ? (
                invoices.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No invoices yet. Create one to receive funds.
                  </div>
                ) : (
                  <>
                    <div className="rounded-md border overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-muted/50">
                            <th className="h-10 px-4 text-left font-medium">Amount</th>
                            <th className="h-10 px-4 text-left font-medium">Description</th>
                            <th className="h-10 px-4 text-left font-medium">Status</th>
                            <th className="h-10 px-4 text-left font-medium">Created</th>
                          </tr>
                        </thead>
                        <tbody>
                          {invoices.map((inv) => (
                            <tr
                              key={inv.id}
                              className="border-b hover:bg-muted/50 cursor-pointer"
                              onClick={() => setSelectedInvoice(inv)}
                            >
                              <td className="p-4 font-medium">{formatSats(inv.amount_sats)} sats</td>
                              <td className="p-4 text-muted-foreground">{inv.description}</td>
                              <td className="p-4">
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getInvoiceStatusBadge(inv.status)}`}
                                >
                                  {inv.status}
                                </span>
                              </td>
                              <td className="p-4 text-muted-foreground text-xs">
                                {formatDate(inv.created_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination */}
                    <div className="flex items-center justify-between text-sm mt-4">
                      <div className="text-muted-foreground">{invoicePagination.total} invoices</div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={invoicePage === 1}
                          onClick={() =>
                            setInvoicePagination((p) => ({
                              ...p,
                              offset: p.offset - p.limit,
                            }))
                          }
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span>
                          {invoicePage} / {invoicePages || 1}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={invoicePage >= invoicePages}
                          onClick={() =>
                            setInvoicePagination((p) => ({
                              ...p,
                              offset: p.offset + p.limit,
                            }))
                          }
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </>
                )
              ) : payments.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No payments yet. Send some sats!
                </div>
              ) : (
                <>
                  <div className="rounded-md border overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b bg-muted/50">
                          <th className="h-10 px-4 text-left font-medium">Amount</th>
                          <th className="h-10 px-4 text-left font-medium">Reference</th>
                          <th className="h-10 px-4 text-left font-medium">Status</th>
                          <th className="h-10 px-4 text-left font-medium">Created</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payments.map((pay) => (
                          <tr key={pay.id} className="border-b hover:bg-muted/50">
                            <td className="p-4 font-medium">
                              {pay.amount_sats ? formatSats(pay.amount_sats) : '-'} sats
                              {pay.fee_sats && pay.fee_sats > 0 && (
                                <span className="text-xs text-muted-foreground ml-1">
                                  (+{pay.fee_sats} fee)
                                </span>
                              )}
                            </td>
                            <td className="p-4 font-mono text-xs">{pay.reference}</td>
                            <td className="p-4">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getPaymentStatusBadge(pay.status)}`}
                              >
                                {pay.status}
                              </span>
                            </td>
                            <td className="p-4 text-muted-foreground text-xs">
                              {formatDate(pay.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex items-center justify-between text-sm mt-4">
                    <div className="text-muted-foreground">{paymentPagination.total} payments</div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={paymentPage === 1}
                        onClick={() =>
                          setPaymentPagination((p) => ({
                            ...p,
                            offset: p.offset - p.limit,
                          }))
                        }
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span>
                        {paymentPage} / {paymentPages || 1}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={paymentPage >= paymentPages}
                        onClick={() =>
                          setPaymentPagination((p) => ({
                            ...p,
                            offset: p.offset + p.limit,
                          }))
                        }
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Modals */}
      {showCreateInvoice && (
        <CreateInvoiceModal
          onClose={() => setShowCreateInvoice(false)}
          onSuccess={() => loadInvoices()}
        />
      )}

      {showPayInvoice && (
        <PayInvoiceModal
          onClose={() => setShowPayInvoice(false)}
          onSuccess={() => {
            loadBalance();
            loadPayments();
          }}
        />
      )}

      {selectedInvoice && (
        <InvoiceDetailModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          onRefresh={() => loadInvoices()}
        />
      )}
    </div>
  );
}
