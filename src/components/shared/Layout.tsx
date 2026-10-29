import { useEffect, useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/authStore';
import * as authApi from '@/api/auth';
import * as payoutsApi from '@/api/payouts';
import type { TenantStatus } from '@/types/payout';
import {
  LayoutDashboard,
  LogOut,
  KeyRound,
  Key,
  CreditCard,
  Webhook,
  Wallet,
  ShoppingCart,
  Link2,
  Settings,
  Shield,
  FileText,
  UserCircle,
  ChevronLeft,
  ChevronRight,
  Menu,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface LayoutProps {
  children: React.ReactNode;
}

const SIDEBAR_COLLAPSED_KEY = 'sidebar-collapsed';

// Safe localStorage helpers
function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors (private browsing, quota exceeded)
  }
}

export function Layout({ children }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { admin, logout, refreshToken } = useAuthStore();
  const [tenant, setTenant] = useState<TenantStatus | null>(null);
  const [collapsed, setCollapsed] = useState(() => {
    const saved = safeGetItem(SIDEBAR_COLLAPSED_KEY);
    return saved === 'true';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    payoutsApi.getTenantStatus().then(setTenant).catch(() => {});
  }, []);

  useEffect(() => {
    safeSetItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
  }, [collapsed]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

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
    { name: 'Account', href: '/account', icon: UserCircle },
    { name: 'Security', href: '/security', icon: KeyRound },
    { name: 'Sessions', href: '/sessions', icon: Shield },
    { name: 'Audit Logs', href: '/audit-logs', icon: FileText },
  ];

  const NavLinks = () => (
    <>
      {navigation.map((item) => {
        const isActive = location.pathname === item.href ||
          (item.href !== '/dashboard' && location.pathname.startsWith(item.href));
        return (
          <Link
            key={item.name}
            to={item.href}
            title={collapsed ? item.name : undefined}
            className={cn(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-gradient-to-r from-[#F7931A] to-[#974F23] text-white'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              collapsed && 'justify-center px-2'
            )}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{item.name}</span>}
          </Link>
        );
      })}
    </>
  );

  return (
    <div className="flex min-h-screen">
      {/* Mobile menu overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 border-r bg-card transition-all duration-300',
          collapsed ? 'w-16' : 'w-56',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className={cn(
            'flex h-14 items-center border-b px-3',
            collapsed ? 'justify-center' : 'gap-2'
          )}>
            <img src="/logo.png" alt="BitSpenda" className="h-7 w-7 object-contain shrink-0" />
            {!collapsed && (
              <span className="font-bold text-sm truncate">BitSpenda Partner</span>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-1 p-2 overflow-y-auto">
            <NavLinks />
          </nav>

          {/* User info and logout */}
          <div className="border-t p-2">
            {!collapsed && (
              <div className="mb-2 px-2 truncate text-xs">
                <div className="font-medium truncate">{tenant?.name || 'Loading...'}</div>
                <div className="text-muted-foreground truncate">
                  {admin?.first_name || admin?.last_name
                    ? `${admin.first_name || ''} ${admin.last_name || ''}`.trim()
                    : admin?.email || 'Partner'}
                </div>
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              className={cn(
                'w-full hover:bg-red-50 hover:text-red-600 hover:border-red-200',
                collapsed && 'px-2'
              )}
              onClick={handleLogout}
              title={collapsed ? 'Sign Out' : undefined}
            >
              <LogOut className={cn('h-4 w-4', !collapsed && 'mr-2')} />
              {!collapsed && 'Sign Out'}
            </Button>
          </div>

          {/* Collapse toggle */}
          <div className="border-t p-2 hidden lg:block">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4 mr-2" />
                  Collapse
                </>
              )}
            </Button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className={cn(
        'flex-1 flex flex-col h-screen overflow-hidden transition-all duration-300',
        collapsed ? 'lg:ml-16' : 'lg:ml-56'
      )}>
        {/* Header */}
        <header className="shrink-0 h-14 border-b bg-background">
          <div className="flex h-full items-center justify-between px-4">
            <div className="flex items-center gap-3">
              {/* Mobile menu button */}
              <Button
                variant="ghost"
                size="sm"
                className="lg:hidden"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </Button>
              <span className="font-medium text-sm truncate">
                {tenant?.name || 'Loading...'}
              </span>
            </div>
            <div className="text-sm text-muted-foreground truncate">
              {admin?.email}
            </div>
          </div>
        </header>

        {/* Scrollable Page Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
