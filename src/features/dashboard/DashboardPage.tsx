import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useAuthStore } from '@/stores/authStore';
import * as authApi from '@/api/auth';
import * as payoutsApi from '@/api/payouts';
import * as walletApi from '@/api/wallet';
import * as kybApi from '@/api/kyb';
import { getErrorMessage } from '@/api/client';
import type { Payout, PayoutStats } from '@/types/payout';
import type { WalletBalance, Invoice, Payment } from '@/types/wallet';
import type { KYBStatus } from '@/types/kyb';
import { ArrowRight, Send, RefreshCw, AlertCircle, ChevronRight, Zap, ArrowDownLeft, ArrowUpRight, BadgeCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CreatePayoutSheet } from './CreatePayoutSheet';
import { PayoutDetailModal } from './PayoutDetailModal';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

// Unified transaction type
type TransactionType = 'payout' | 'deposit' | 'wallet_payment';

interface UnifiedTransaction {
  id: string;
  type: TransactionType;
  amount: string;
  status: string;
  reference: string;
  created_at: string;
  original: Payout | Invoice | Payment;
}

const STATUS_STYLES: Record<string, string> = {
  completed: 'bg-green-50 text-green-700',
  processing: 'bg-blue-50 text-blue-700',
  awaiting_payment: 'bg-amber-50 text-amber-700',
  quote: 'bg-gray-100 text-gray-600',
  failed: 'bg-red-50 text-red-700',
  expired: 'bg-gray-100 text-gray-500',
  credited: 'bg-green-50 text-green-700',
  paid: 'bg-green-50 text-green-700',
  pending: 'bg-amber-50 text-amber-700',
  created: 'bg-gray-100 text-gray-600',
  dispatching: 'bg-blue-50 text-blue-700',
};

const TYPE_STYLES: Record<TransactionType, { bg: string; icon: React.ReactNode; label: string }> = {
  payout: { bg: 'bg-orange-100 text-orange-700', icon: <Send className="h-3 w-3" />, label: 'Payout' },
  deposit: { bg: 'bg-green-100 text-green-700', icon: <ArrowDownLeft className="h-3 w-3" />, label: 'Deposit' },
  wallet_payment: { bg: 'bg-blue-100 text-blue-700', icon: <ArrowUpRight className="h-3 w-3" />, label: 'Payment' },
};

const SATS_PER_BTC = 100_000_000;

function satsToUsd(sats: number, btcRate: number): number {
  return (sats / SATS_PER_BTC) * btcRate;
}

function formatUsd(amount: number): string {
  if (amount < 0.01) return '< $0.01';
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

// Generate chart data from completed payouts only
function generateChartData(payouts: Payout[]) {
  const last7Days: { date: string; volume: number; count: number }[] = [];
  const today = new Date();

  for (let i = 6; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = date.toLocaleDateString('en-US', { weekday: 'short' });
    last7Days.push({ date: dateStr, volume: 0, count: 0 });
  }

  // Only count completed/successful transactions
  const completedPayouts = payouts.filter((p) => p.status === 'completed');

  // Aggregate by day
  completedPayouts.forEach((payout) => {
    const payoutDate = new Date(payout.created_at);
    const dayIndex = 6 - Math.floor((today.getTime() - payoutDate.getTime()) / (1000 * 60 * 60 * 24));
    if (dayIndex >= 0 && dayIndex < 7) {
      last7Days[dayIndex].volume += parseFloat(payout.usd_amount || payout.amount || '0');
      last7Days[dayIndex].count += 1;
    }
  });

  return last7Days;
}

export function DashboardPage() {
  const { admin, setAdmin } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<PayoutStats | null>(null);
  const [allPayouts, setAllPayouts] = useState<Payout[]>([]);
  const [walletBalance, setWalletBalance] = useState<WalletBalance | null>(null);
  const [walletInvoices, setWalletInvoices] = useState<Invoice[]>([]);
  const [walletPayments, setWalletPayments] = useState<Payment[]>([]);
  const [btcRate, setBtcRate] = useState<number>(0);
  const [kybStatus, setKybStatus] = useState<KYBStatus | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedPayout, setSelectedPayout] = useState<Payout | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const promises: Promise<unknown>[] = [
        payoutsApi.getPayoutStats(),
        payoutsApi.listPayouts({ page: 1, per_page: 100 }), // For charts and recent
        walletApi.getBalance().catch(() => null),
        walletApi.getBTCRate().catch(() => ({ btc_usd: 0 })),
        walletApi.listInvoices(20, 0).catch(() => ({ data: [], total: 0 })),
        walletApi.listPayments(20, 0).catch(() => ({ data: [], total: 0 })),
        kybApi.getKYBStatus().catch(() => null),
      ];

      if (!admin) {
        promises.push(authApi.getProfile());
      }

      const results = await Promise.all(promises);
      setStats(results[0] as PayoutStats);
      setAllPayouts((results[1] as { data: Payout[] }).data);
      setWalletBalance(results[2] as WalletBalance | null);
      setBtcRate((results[3] as { btc_usd: number }).btc_usd);
      setWalletInvoices((results[4] as { data: Invoice[] }).data || []);
      setWalletPayments((results[5] as { data: Payment[] }).data || []);
      if (results[6]) {
        setKybStatus((results[6] as { status: KYBStatus }).status);
      }

      if (!admin && results[7]) {
        setAdmin(results[7] as NonNullable<typeof admin>);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Combine all transactions into unified format
  const recentTransactions: UnifiedTransaction[] = [
    ...allPayouts.map((p): UnifiedTransaction => ({
      id: p.id,
      type: 'payout',
      amount: `$${p.usd_amount || p.amount}`,
      status: p.status,
      reference: p.tenant_reference || p.quote_id.slice(0, 8),
      created_at: p.created_at,
      original: p,
    })),
    ...walletInvoices.map((inv): UnifiedTransaction => ({
      id: inv.id,
      type: 'deposit',
      amount: `${inv.amount_sats.toLocaleString()} sats`,
      status: inv.status,
      reference: inv.reference || inv.description.slice(0, 20),
      created_at: inv.created_at,
      original: inv,
    })),
    ...walletPayments.map((pay): UnifiedTransaction => ({
      id: pay.id,
      type: 'wallet_payment',
      amount: `${pay.amount_sats?.toLocaleString() || 0} sats`,
      status: pay.status,
      reference: pay.reference,
      created_at: pay.created_at,
      original: pay,
    })),
  ]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 10);

  useEffect(() => {
    loadData();
  }, []);

  const handlePayoutSuccess = () => {
    loadData();
  };

  const chartData = generateChartData(allPayouts);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          {admin?.first_name && (
            <p className="text-sm text-muted-foreground">Welcome back, {admin.first_name}</p>
          )}
        </div>
        <Button onClick={() => setShowCreateModal(true)} size="sm">
          <Send className="mr-1 h-4 w-4" />
          Send
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* KYB Status Banner */}
      {kybStatus && kybStatus !== 'approved' && (
        <Link to="/kyb">
          <div className={`flex items-center gap-3 rounded-lg border p-4 transition-colors hover:opacity-90 ${
            kybStatus === 'rejected'
              ? 'border-red-200 bg-red-50 text-red-700'
              : kybStatus === 'submitted'
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
          }`}>
            <BadgeCheck className="h-5 w-5 shrink-0" />
            <div className="flex-1">
              <p className="font-medium">
                {kybStatus === 'rejected' && 'KYB Verification Rejected'}
                {kybStatus === 'submitted' && 'KYB Verification In Progress'}
                {kybStatus === 'pending' && 'KYB Verification Required'}
              </p>
              <p className="text-sm opacity-80">
                {kybStatus === 'rejected' && 'Please review the rejection reason and resubmit your documents.'}
                {kybStatus === 'submitted' && 'Your documents are being reviewed. This usually takes 1-2 business days.'}
                {kybStatus === 'pending' && 'Complete your business verification to enable transactions.'}
              </p>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0" />
          </div>
        </Link>
      )}

      {/* Stats Grid - 5 boxes in a row */}
      {stats && (
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
          {/* Wallet Balance - Box 1 */}
          <Link to="/wallet" className="block group col-span-1">
            <div className="h-full rounded-xl bg-gradient-to-br from-[#F7931A] to-[#E8820C] p-4 text-white relative overflow-hidden transition-all hover:shadow-lg">
              <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
              <div className="relative h-full flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs text-white/80">Account Balance</p>
                  {walletBalance?.status === 'active' ? (
                    <span className="px-1.5 py-0.5 bg-white/20 rounded-full text-[9px]">Active</span>
                  ) : walletBalance?.status === 'frozen' ? (
                    <span className="px-1.5 py-0.5 bg-red-500/40 rounded-full text-[9px]">Frozen</span>
                  ) : null}
                </div>
                <p className="text-4xl font-extrabold mt-auto tracking-tight">
                  {walletBalance && btcRate > 0
                    ? formatUsd(satsToUsd(walletBalance.available_sats, btcRate))
                    : '$0.00'}
                </p>
                {walletBalance && (
                  <p className="text-white/60 mt-1 flex items-center gap-1 text-xs">
                    <Zap className="h-3 w-3" />
                    <span className="font-mono">{walletBalance.available_sats.toLocaleString()}</span>
                    <span className="text-white/40">sats</span>
                  </p>
                )}
              </div>
            </div>
          </Link>

          {/* Total Volume - Box 2 */}
          <div className="col-span-1 rounded-xl bg-amber-100 p-4 relative overflow-hidden">
            <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-amber-200 rounded-full" />
            <div className="relative">
              <p className="text-xs text-amber-700/70">Total Volume</p>
              <p className="text-3xl font-bold mt-2 text-amber-900">${parseFloat(stats.total_volume_usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-[10px] text-amber-700/50 mt-1">Lifetime volume</p>
            </div>
          </div>

          {/* Total Transactions - Box 3 */}
          <div className="col-span-1 rounded-xl bg-gray-900 p-4 text-white relative overflow-hidden">
            <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
            <div className="relative">
              <p className="text-xs text-white/60">Transactions</p>
              <p className="text-3xl font-bold mt-2">{stats.total_payouts + walletInvoices.length + walletPayments.length}</p>
              <p className="text-[10px] text-white/40 mt-1">All types</p>
            </div>
          </div>

          {/* Deposits - Box 4 */}
          <div className="col-span-1 rounded-xl bg-green-50 p-4 relative overflow-hidden">
            <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-green-100 rounded-full" />
            <div className="relative">
              <p className="text-xs text-green-600/70">Deposits</p>
              <p className="text-3xl font-bold mt-2 text-green-600">{walletInvoices.filter(i => i.status === 'credited' || i.status === 'paid').length}</p>
              <p className="text-[10px] text-green-600/50 mt-1">Received</p>
            </div>
          </div>

          {/* Payouts - Box 5 */}
          <div className="col-span-1 rounded-xl bg-blue-50 p-4 relative overflow-hidden">
            <div className="absolute -top-4 -left-4 w-16 h-16 bg-blue-100 rounded-full" />
            <div className="relative">
              <p className="text-xs text-blue-600/70">Payouts</p>
              <p className="text-3xl font-bold mt-2 text-blue-600">{stats.completed_payouts}</p>
              <p className="text-[10px] text-blue-600/50 mt-1">Completed</p>
            </div>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Volume Chart */}
        <Card>
          <CardContent className="pt-6">
            <h2 className="font-medium mb-4">Volume (Last 7 Days)</h2>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="volumeGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F7931A" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#F7931A" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#888" />
                  <YAxis tick={{ fontSize: 12 }} stroke="#888" tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb' }}
                    formatter={(value) => [`$${Number(value).toFixed(2)}`, 'Volume']}
                  />
                  <Area
                    type="monotone"
                    dataKey="volume"
                    stroke="#F7931A"
                    strokeWidth={2}
                    fill="url(#volumeGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Transactions Chart */}
        <Card>
          <CardContent className="pt-6">
            <h2 className="font-medium mb-4">Daily Transactions</h2>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#888" />
                  <YAxis tick={{ fontSize: 12 }} stroke="#888" />
                  <Tooltip
                    contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb' }}
                    formatter={(value) => [value, 'Transactions']}
                  />
                  <Bar dataKey="count" fill="#F7931A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-medium">Recent Transactions</h2>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" onClick={loadData} className="h-8 w-8">
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Link to="/transactions">
                <Button variant="ghost" size="sm">
                  View All
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>

          {recentTransactions.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No transactions yet
            </p>
          ) : (
            <div className="space-y-3">
              {recentTransactions.map((tx) => (
                <button
                  key={`${tx.type}-${tx.id}`}
                  onClick={() => {
                    if (tx.type === 'payout') {
                      setSelectedPayout(tx.original as Payout);
                    }
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-lg border hover:bg-gray-50 hover:border-gray-300 transition-colors text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${TYPE_STYLES[tx.type].bg}`}>
                      {TYPE_STYLES[tx.type].icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium">{tx.reference}</p>
                        <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${TYPE_STYLES[tx.type].bg}`}>
                          {TYPE_STYLES[tx.type].label}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">{tx.amount}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-medium px-2 py-1 rounded ${STATUS_STYLES[tx.status] || 'bg-gray-100 text-gray-600'}`}>
                      {tx.status}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(tx.created_at)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <CreatePayoutSheet
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        onSuccess={handlePayoutSuccess}
      />

      {selectedPayout && (
        <PayoutDetailModal
          payout={selectedPayout}
          onClose={() => setSelectedPayout(null)}
        />
      )}
    </div>
  );
}
