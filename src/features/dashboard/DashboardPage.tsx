import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useAuthStore } from '@/stores/authStore';
import * as authApi from '@/api/auth';
import * as payoutsApi from '@/api/payouts';
import { getErrorMessage } from '@/api/client';
import type { Payout, PayoutStats } from '@/types/payout';
import { ArrowRight, Send, RefreshCw, AlertCircle, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CreatePayoutModal } from './CreatePayoutModal';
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

const STATUS_STYLES: Record<string, string> = {
  completed: 'bg-green-50 text-green-700',
  processing: 'bg-blue-50 text-blue-700',
  awaiting_payment: 'bg-amber-50 text-amber-700',
  quote: 'bg-gray-100 text-gray-600',
  failed: 'bg-red-50 text-red-700',
  expired: 'bg-gray-100 text-gray-500',
};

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
  const [recentPayouts, setRecentPayouts] = useState<Payout[]>([]);
  const [allPayouts, setAllPayouts] = useState<Payout[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedPayout, setSelectedPayout] = useState<Payout | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const promises: Promise<unknown>[] = [
        payoutsApi.getPayoutStats(),
        payoutsApi.listPayouts({ page: 1, per_page: 5 }),
        payoutsApi.listPayouts({ page: 1, per_page: 100 }), // For charts
      ];

      if (!admin) {
        promises.push(authApi.getProfile());
      }

      const results = await Promise.all(promises);
      setStats(results[0] as PayoutStats);
      setRecentPayouts((results[1] as { data: Payout[] }).data);
      setAllPayouts((results[2] as { data: Payout[] }).data);

      if (!admin && results[3]) {
        setAdmin(results[3] as NonNullable<typeof admin>);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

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

      {/* Stats */}
      {stats && (
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-6">
          {/* Volume - Hero Card */}
          <div className="col-span-2 lg:col-span-3 rounded-xl bg-gradient-to-br from-[#F7931A] to-[#974F23] p-6 text-white relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-white/5 rounded-full translate-y-1/2 -translate-x-1/2" />
            <div className="relative">
              <p className="text-sm text-white/80">Total Volume</p>
              <p className="text-4xl font-bold mt-2">${parseFloat(stats.total_volume_usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-xs text-white/60 mt-2">Lifetime transaction volume</p>
            </div>
          </div>

          {/* Total Transactions */}
          <div className="col-span-1 lg:col-span-1 rounded-xl bg-gray-900 p-4 text-white relative overflow-hidden">
            <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
            <div className="relative">
              <p className="text-xs text-white/60">Transactions</p>
              <p className="text-2xl font-bold mt-1">{stats.total_payouts}</p>
            </div>
          </div>

          {/* Completed */}
          <div className="col-span-1 lg:col-span-1 rounded-xl bg-green-50 p-4 relative overflow-hidden">
            <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-green-100 rounded-full" />
            <div className="relative">
              <p className="text-xs text-green-600/70">Completed</p>
              <p className="text-2xl font-bold mt-1 text-green-600">{stats.completed_payouts}</p>
            </div>
          </div>

          {/* Failed */}
          <div className="col-span-2 lg:col-span-1 rounded-xl bg-red-50 p-4 relative overflow-hidden">
            <div className="absolute -top-4 -left-4 w-16 h-16 bg-red-100 rounded-full" />
            <div className="relative">
              <p className="text-xs text-red-600/70">Failed</p>
              <p className="text-2xl font-bold mt-1 text-red-600">{stats.failed_payouts}</p>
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
              <Link to="/payouts">
                <Button variant="ghost" size="sm">
                  View All
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>

          {recentPayouts.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No payouts yet
            </p>
          ) : (
            <div className="space-y-3">
              {recentPayouts.map((payout) => (
                <button
                  key={payout.id}
                  onClick={() => setSelectedPayout(payout)}
                  className="w-full flex items-center justify-between p-3 rounded-lg border hover:bg-gray-50 hover:border-gray-300 transition-colors text-left"
                >
                  <div className="flex items-center gap-4">
                    <div>
                      <p className="text-sm font-medium">
                        {payout.tenant_reference || payout.quote_id.slice(0, 8)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        ${payout.usd_amount || payout.amount}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-medium px-2 py-1 rounded ${STATUS_STYLES[payout.status] || 'bg-gray-100 text-gray-600'}`}>
                      {payout.status}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(payout.created_at)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {showCreateModal && (
        <CreatePayoutModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={handlePayoutSuccess}
        />
      )}

      {selectedPayout && (
        <PayoutDetailModal
          payout={selectedPayout}
          onClose={() => setSelectedPayout(null)}
        />
      )}
    </div>
  );
}
