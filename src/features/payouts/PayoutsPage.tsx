import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChevronLeft, ChevronRight, Search, RefreshCw, X, Copy, Check, AlertCircle } from 'lucide-react';
import * as payoutsApi from '@/api/payouts';
import { getErrorMessage } from '@/api/client';
import type { Payout, PayoutStats } from '@/types/payout';

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'completed':
      return 'bg-green-100 text-green-800';
    case 'processing':
      return 'bg-blue-100 text-blue-800';
    case 'awaiting_payment':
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
  const [stats, setStats] = useState<PayoutStats | null>(null);
  const [pagination, setPagination] = useState({ page: 1, per_page: 20, total_items: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPayout, setSelectedPayout] = useState<Payout | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [referenceFilter, setReferenceFilter] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [payoutsRes, statsRes] = await Promise.all([
        payoutsApi.listPayouts({
          page: pagination.page,
          per_page: pagination.per_page,
          status: statusFilter || undefined,
          reference: referenceFilter || undefined,
        }),
        payoutsApi.getPayoutStats(),
      ]);
      setPayouts(payoutsRes.data);
      setPagination(payoutsRes.pagination);
      setStats(statsRes);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pagination.page, statusFilter]);

  const handleSearch = () => {
    setPagination(p => ({ ...p, page: 1 }));
    loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <p className="text-sm text-muted-foreground">View and track your transactions</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Stats Cards */}
      {stats && (
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          {/* Total Transactions */}
          <div className="rounded-xl bg-gradient-to-br from-[#F7931A] to-[#974F23] p-4 text-white relative overflow-hidden">
            <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
            <div className="absolute -bottom-2 -left-2 w-12 h-12 bg-white/5 rounded-full" />
            <div className="relative">
              <p className="text-xs text-white/70">Total Transactions</p>
              <p className="text-2xl font-bold mt-1">{stats.total_payouts}</p>
            </div>
          </div>

          {/* Volume */}
          <div className="rounded-xl bg-gray-900 p-4 text-white relative overflow-hidden">
            <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
            <div className="relative">
              <p className="text-xs text-white/60">Volume</p>
              <p className="text-2xl font-bold mt-1">${parseFloat(stats.total_volume_usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            </div>
          </div>

          {/* Completed */}
          <div className="rounded-xl bg-green-50 p-4 relative overflow-hidden">
            <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-green-100 rounded-full" />
            <div className="relative">
              <p className="text-xs text-green-600/70">Completed</p>
              <p className="text-2xl font-bold mt-1 text-green-600">{stats.completed_payouts}</p>
            </div>
          </div>

          {/* Failed */}
          <div className="rounded-xl bg-red-50 p-4 relative overflow-hidden">
            <div className="absolute -top-4 -left-4 w-16 h-16 bg-red-100 rounded-full" />
            <div className="relative">
              <p className="text-xs text-red-600/70">Failed</p>
              <p className="text-2xl font-bold mt-1 text-red-600">{stats.failed_payouts}</p>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <h2 className="font-medium">Transactions</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                placeholder="Search by reference..."
                value={referenceFilter}
                onChange={(e) => setReferenceFilter(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 w-full sm:w-[160px] rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">All statuses</option>
              <option value="quote">Quote</option>
              <option value="awaiting_payment">Awaiting Payment</option>
              <option value="processing">Processing</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="expired">Expired</option>
            </select>
            <Button onClick={handleSearch} variant="outline" size="icon">
              <Search className="h-4 w-4" />
            </Button>
            <Button onClick={loadData} variant="outline" size="icon">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <LoadingSpinner />
            </div>
          ) : payouts.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No payouts found
            </div>
          ) : (
            <>
              {/* Table */}
              <div className="rounded-md border overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="h-10 px-4 text-left font-medium">Reference</th>
                      <th className="h-10 px-4 text-left font-medium">Status</th>
                      <th className="h-10 px-4 text-left font-medium">Amount</th>
                      <th className="h-10 px-4 text-left font-medium">Settlement</th>
                      <th className="h-10 px-4 text-left font-medium">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.map((payout) => (
                      <tr
                        key={payout.id}
                        className="border-b hover:bg-muted/50 cursor-pointer"
                        onClick={() => setSelectedPayout(payout)}
                      >
                        <td className="p-4">
                          <div className="font-medium">{payout.tenant_reference || payout.quote_id}</div>
                        </td>
                        <td className="p-4">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getStatusBadgeClass(payout.status)}`}>
                            {payout.status}
                          </span>
                        </td>
                        <td className="p-4">
                          ${payout.usd_amount || payout.amount}
                        </td>
                        <td className="p-4">
                          {payout.settlement_amount} {payout.to_currency}
                        </td>
                        <td className="p-4 text-muted-foreground text-xs">
                          {formatDate(payout.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between text-sm">
                <div className="text-muted-foreground">
                  {pagination.total_items} results
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page === 1}
                    onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span>
                    {pagination.page} / {pagination.total_pages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page >= pagination.total_pages}
                    onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Detail Modal */}
      {selectedPayout && (
        <PayoutDetailModal
          payout={selectedPayout}
          onClose={() => setSelectedPayout(null)}
        />
      )}
    </div>
  );
}
