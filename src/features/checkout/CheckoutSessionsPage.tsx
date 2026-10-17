import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import {
  AlertCircle,
  Check,
  Copy,
  RefreshCw,
  X,
  ShoppingCart,
  Clock,
  Zap,
  CheckCircle2,
  XCircle,
  Filter,
} from 'lucide-react';
import * as checkoutApi from '@/api/checkout';
import { getErrorMessage } from '@/api/client';
import type { CheckoutSession, CheckoutSessionStatus, CheckoutStats } from '@/types/checkout';

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString();
}

function formatSats(sats: number): string {
  return sats.toLocaleString();
}

function getStatusConfig(status: CheckoutSessionStatus): { bg: string; icon: React.ReactNode; label: string } {
  switch (status) {
    case 'open':
      return { bg: 'bg-yellow-100 text-yellow-800', icon: <Clock className="h-3 w-3" />, label: 'Open' };
    case 'paid':
      return { bg: 'bg-blue-100 text-blue-800', icon: <Zap className="h-3 w-3" />, label: 'Paid' };
    case 'settled':
      return { bg: 'bg-green-100 text-green-800', icon: <CheckCircle2 className="h-3 w-3" />, label: 'Settled' };
    case 'expired':
      return { bg: 'bg-gray-100 text-gray-800', icon: <Clock className="h-3 w-3" />, label: 'Expired' };
    case 'settlement_failed':
      return { bg: 'bg-red-100 text-red-800', icon: <XCircle className="h-3 w-3" />, label: 'Failed' };
    default:
      return { bg: 'bg-gray-100 text-gray-800', icon: null, label: status };
  }
}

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
        <span className={`text-sm ${mono ? 'font-mono' : 'font-medium'} truncate max-w-[200px]`}>{value}</span>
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

export function CheckoutSessionsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [sessions, setSessions] = useState<CheckoutSession[]>([]);
  const [stats, setStats] = useState<CheckoutStats | null>(null);
  const [selectedSession, setSelectedSession] = useState<CheckoutSession | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<CheckoutSessionStatus | ''>('');
  const [referenceFilter, setReferenceFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const perPage = 20;

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [sessionsRes, statsRes] = await Promise.all([
        checkoutApi.listCheckoutSessions({
          page,
          per_page: perPage,
          status: statusFilter || undefined,
          reference: referenceFilter || undefined,
        }),
        checkoutApi.getCheckoutStats(),
      ]);

      setSessions(sessionsRes.data);
      setTotalPages(sessionsRes.pagination.total_pages);
      setStats(statsRes);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [page, statusFilter]);

  const handleSearch = () => {
    setPage(1);
    loadData();
  };

  const clearFilters = () => {
    setStatusFilter('');
    setReferenceFilter('');
    setPage(1);
  };

  if (loading && sessions.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Payments Received</h1>
          <p className="text-muted-foreground">View and manage checkout payments</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="h-4 w-4 mr-2" />
            Filters
          </Button>
          <Button variant="outline" onClick={loadData}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3 text-red-800">
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError('')} className="ml-auto">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
            <CardContent className="pt-6">
              <div className="text-sm text-blue-600 font-medium">Total Sessions</div>
              <div className="text-2xl font-bold text-blue-700">{stats.total_sessions}</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
            <CardContent className="pt-6">
              <div className="text-sm text-green-600 font-medium">Paid</div>
              <div className="text-2xl font-bold text-green-700">{stats.paid_sessions}</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
            <CardContent className="pt-6">
              <div className="text-sm text-purple-600 font-medium">Settled</div>
              <div className="text-2xl font-bold text-purple-700">{stats.settled_sessions}</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
            <CardContent className="pt-6">
              <div className="text-sm text-orange-600 font-medium">Total Received</div>
              <div className="text-2xl font-bold text-orange-700">
                {formatSats(stats.total_received_sats)}
                <span className="text-sm font-normal ml-1">sats</span>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-emerald-50 to-emerald-100 border-emerald-200">
            <CardContent className="pt-6">
              <div className="text-sm text-emerald-600 font-medium">Total Settled</div>
              <div className="text-2xl font-bold text-emerald-700">
                {formatSats(stats.total_settled_sats)}
                <span className="text-sm font-normal ml-1">sats</span>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200">
            <CardContent className="pt-6">
              <div className="text-sm text-amber-600 font-medium">Pending</div>
              <div className="text-2xl font-bold text-amber-700">
                {formatSats(stats.pending_settlement_sats)}
                <span className="text-sm font-normal ml-1">sats</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      {showFilters && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as CheckoutSessionStatus | '')}
                  className="flex h-10 w-40 rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">All Statuses</option>
                  <option value="open">Open</option>
                  <option value="paid">Paid</option>
                  <option value="settled">Settled</option>
                  <option value="expired">Expired</option>
                  <option value="settlement_failed">Failed</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Reference</label>
                <div className="flex gap-2">
                  <Input
                    value={referenceFilter}
                    onChange={(e) => setReferenceFilter(e.target.value)}
                    placeholder="Search by reference"
                    className="w-60"
                  />
                  <Button onClick={handleSearch}>Search</Button>
                </div>
              </div>
              <Button variant="ghost" onClick={clearFilters}>
                Clear
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sessions Table */}
      <Card>
        <CardHeader>
          <CardTitle>Checkout Sessions</CardTitle>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <div className="text-center py-12">
              <ShoppingCart className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium">No payments yet</h3>
              <p className="text-muted-foreground">
                Payments will appear here when customers pay through your checkout links
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Reference</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Amount</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Status</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Provider</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Created</th>
                      <th className="text-left py-3 px-4 font-medium text-muted-foreground">Paid At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((session) => {
                      const statusConfig = getStatusConfig(session.status);
                      return (
                        <tr
                          key={session.id}
                          onClick={() => setSelectedSession(session)}
                          className="border-b hover:bg-muted/50 transition-colors cursor-pointer"
                        >
                          <td className="py-3 px-4">
                            <div className="font-mono text-sm">{session.reference}</div>
                            {session.description && (
                              <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                                {session.description}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono">
                            {formatSats(session.amount_sats)} sats
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${statusConfig.bg}`}
                            >
                              {statusConfig.icon}
                              {statusConfig.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 capitalize">
                            {session.lightning_provider}
                          </td>
                          <td className="py-3 px-4 text-sm text-muted-foreground">
                            {formatDate(session.created_at)}
                          </td>
                          <td className="py-3 px-4 text-sm text-muted-foreground">
                            {formatDate(session.paid_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Session Detail Modal */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSelectedSession(null)} />
          <div className="relative bg-background rounded-xl shadow-lg border w-full max-w-md overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${getStatusConfig(selectedSession.status).bg}`}>
                  <ShoppingCart className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-semibold">Payment Details</h2>
                  <p className="text-xs text-muted-foreground">Checkout session</p>
                </div>
              </div>
              <button onClick={() => setSelectedSession(null)} className="p-1.5 hover:bg-muted rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Amount & Status */}
              <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
                <div>
                  <p className="text-xs text-muted-foreground">Amount</p>
                  <p className="text-2xl font-bold">
                    {formatSats(selectedSession.amount_sats)}{' '}
                    <span className="text-sm font-normal text-muted-foreground">sats</span>
                  </p>
                  {selectedSession.description && (
                    <p className="text-xs text-muted-foreground mt-1">{selectedSession.description}</p>
                  )}
                </div>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${getStatusConfig(selectedSession.status).bg}`}>
                  {getStatusConfig(selectedSession.status).icon}
                  {getStatusConfig(selectedSession.status).label}
                </span>
              </div>

              {/* Details */}
              <div className="space-y-3">
                <CopyField label="Session ID" value={selectedSession.id} mono />
                <CopyField label="Reference" value={selectedSession.reference} />

                <div className="flex justify-between items-center py-2 border-b">
                  <span className="text-sm text-muted-foreground">Provider</span>
                  <span className="text-sm capitalize">{selectedSession.lightning_provider}</span>
                </div>

                <div className="flex justify-between items-center py-2 border-b">
                  <span className="text-sm text-muted-foreground">Created</span>
                  <span className="text-sm">{formatDate(selectedSession.created_at)}</span>
                </div>

                <div className="flex justify-between items-center py-2 border-b">
                  <span className="text-sm text-muted-foreground">Expires At</span>
                  <span className="text-sm">{formatDate(selectedSession.expires_at)}</span>
                </div>

                {selectedSession.paid_at && (
                  <div className="flex justify-between items-center py-2 border-b">
                    <span className="text-sm text-muted-foreground">Paid At</span>
                    <span className="text-sm">{formatDate(selectedSession.paid_at)}</span>
                  </div>
                )}

                {selectedSession.settled_at && (
                  <div className="flex justify-between items-center py-2 border-b">
                    <span className="text-sm text-muted-foreground">Settled At</span>
                    <span className="text-sm">{formatDate(selectedSession.settled_at)}</span>
                  </div>
                )}

                {selectedSession.invoice_id && (
                  <CopyField label="Invoice ID" value={selectedSession.invoice_id} mono />
                )}

                {selectedSession.payment_link_id && (
                  <CopyField label="Payment Link ID" value={selectedSession.payment_link_id} mono />
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setSelectedSession(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
