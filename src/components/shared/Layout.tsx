import { useEffect, useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/authStore';
import * as authApi from '@/api/auth';
import * as payoutsApi from '@/api/payouts';
import type { TenantStatus } from '@/types/payout';
import {
  LayoutDashboard,
  User,
  FileText,
  Shield,
  LogOut,
  KeyRound,
  Key,
  CreditCard,
  Webhook,
  Wallet,
  ShoppingCart,
  Link2,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { admin, logout, refreshToken } = useAuthStore();
  const [tenant, setTenant] = useState<TenantStatus | null>(null);

  useEffect(() => {
    payoutsApi.getTenantStatus().then(setTenant).catch(() => {});
  }, []);

  const handleLogout = async () => {
    try {
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } finally {
      logout();
      navigate('/login');
    }
  };

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Wallet', href: '/wallet', icon: Wallet },
    { name: 'Payments', href: '/checkout/sessions', icon: ShoppingCart },
    { name: 'Payment Links', href: '/checkout/links', icon: Link2 },
    { name: 'Checkout Settings', href: '/checkout/settings', icon: Settings },
    { name: 'Transactions', href: '/payouts', icon: CreditCard },
    { name: 'API Keys', href: '/api-keys', icon: Key },
    { name: 'Webhooks', href: '/settings/webhook', icon: Webhook },
    { name: 'Profile', href: '/profile', icon: User },
    { name: 'Security', href: '/security', icon: KeyRound },
    { name: 'Sessions', href: '/sessions', icon: Shield },
    { name: 'Audit Logs', href: '/audit-logs', icon: FileText },
  ];

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 w-64 border-r bg-card">
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex h-16 items-center gap-2 border-b px-6">
            <img src="/logo.png" alt="BitSpenda Partner" className="h-8 w-8 object-contain" />
            <span className="font-bold text-lg">BitSpenda Partner</span>
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-1 p-4">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href ||
                (item.href !== '/dashboard' && location.pathname.startsWith(item.href));
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-gradient-to-r from-[#F7931A] to-[#974F23] text-white'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.name}
                </Link>
              );
            })}
          </nav>

          {/* User info and logout */}
          <div className="border-t p-4">
            <div className="mb-3 truncate text-sm">
              <div className="font-medium">{tenant?.name || 'Loading...'}</div>
              <div className="text-muted-foreground">
                {admin?.first_name || admin?.last_name
                  ? `${admin.first_name || ''} ${admin.last_name || ''}`.trim()
                  : admin?.email || 'Partner'}
              </div>
            </div>
            <Button
              variant="outline"
              className="w-full hover:bg-red-50 hover:text-red-600 hover:border-red-200"
              onClick={handleLogout}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="ml-64 flex-1 flex flex-col h-screen overflow-hidden">
        {/* Fixed Header */}
        <header className="shrink-0 h-16 border-b bg-background">
          <div className="flex h-full items-center justify-between px-6">
            <div className="font-medium">
              {tenant?.name || 'Loading...'}
            </div>
            <div className="text-sm text-muted-foreground">
              {admin?.email}
            </div>
          </div>
        </header>

        {/* Scrollable Page Content */}
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
