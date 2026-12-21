import { useEffect, useState, useCallback } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  LayoutDashboard,
  LogOut,
  KeyRound,
  Key,
  ArrowLeftRight,
  Webhook,
  Wallet,
  Bitcoin,
  ShoppingCart,
  Link2,
  Settings,
  Shield,
  FileText,
  UserCircle,
  ChevronsLeft,
  ChevronsRight,
  Menu,
  X,
  Bell,
  BadgeCheck,
  Moon,
  Sun,
  ChevronDown,
  Users,
  type LucideIcon,
  FlaskConical,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IN_APP_TEST_MODE, IS_SANDBOX, IS_SANDBOX_BUILD, LIVE_DASHBOARD_URL, setTestMode } from '@/lib/sandbox';
import { TestModeSwitch } from '@/features/sandbox/TestModeSwitch';
import { SandboxBar } from '@/features/sandbox/SandboxBar';
import { VerificationBar } from '@/features/kyb/VerificationBar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { clearTestSession, useAuthStore } from '@/stores/authStore';
import * as authApi from '@/api/auth';
import * as payoutsApi from '@/api/payouts';
import * as messagingApi from '@/api/messaging';
import * as onrampApi from '@/api/onramp';
import type { TenantStatus } from '@/types/payout';
import type { PlatformMessage } from '@/types/messaging';
import { PlatformBanner } from './PlatformBanner';
import { ErrorBoundary } from './ErrorBoundary';
import { LiquidBackdrop } from '@/components/brand/LiquidBackdrop';
import { NotificationCenter } from '@/features/notifications/NotificationCenter';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

interface LayoutProps {
  children: React.ReactNode;
}

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  /** Shown only when the API says this tenant has on-ramp enabled. */
  onramp?: boolean;
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Overview',
    items: [
      { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { name: 'Transactions', href: '/payouts', icon: ArrowLeftRight },
      { name: 'Wallet', href: '/wallet', icon: Wallet },
      { name: 'On-ramp', href: '/onramp', icon: Bitcoin, onramp: true },
    ],
  },
  {
    title: 'Checkout',
    items: [
      { name: 'Payments', href: '/checkout/sessions', icon: ShoppingCart },
      { name: 'Payment Links', href: '/checkout/links', icon: Link2 },
      { name: 'Checkout Settings', href: '/checkout/settings', icon: Settings },
    ],
  },
  {
    title: 'Developers',
    items: [
      { name: 'API Keys', href: '/api-keys', icon: Key },
      { name: 'Webhooks', href: '/settings/webhook', icon: Webhook },
      ...(IS_SANDBOX ? [{ name: 'Test values', href: '/sandbox/test-values', icon: FlaskConical }] : []),
    ],
  },
  {
    title: 'Account',
    items: [
      { name: 'Account', href: '/account', icon: UserCircle },
      { name: 'Team', href: '/team', icon: Users },
      { name: 'Verification', href: '/kyb', icon: BadgeCheck },
      { name: 'Notifications', href: '/notifications', icon: Bell },
      // Sign-in security lives on live: the sandbox has no passwords or second factors of its own.
      ...(IS_SANDBOX ? [] : [{ name: 'Security', href: '/security', icon: KeyRound }]),
      { name: 'Sessions', href: '/sessions', icon: Shield },
      { name: 'Audit Logs', href: '/audit-logs', icon: FileText },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);
const SIDEBAR_COLLAPSED_KEY = 'sidebar-collapsed';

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

function isActivePath(pathname: string, href: string) {
  return pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`));
}

function NavLinks({ pathname, collapsed, onramp }: { pathname: string; collapsed: boolean; onramp: boolean }) {
  return (
    <div className="space-y-5">
      {NAV_SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => onramp || !i.onramp) })).map((section) => (
        <div key={section.title}>
          {collapsed ? (
            <div className="mx-3 mb-2 border-t" aria-hidden="true" />
          ) : (
            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{section.title}</p>
          )}
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    to={item.href}
                    title={collapsed ? item.name : undefined}
                    aria-label={collapsed ? item.name : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group relative flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                      active ? 'bg-primary text-primary-foreground shadow-card' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                      collapsed && 'justify-center px-2',
                    )}
                  >
                    <item.icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Brand({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link to="/dashboard" className={cn('flex items-center gap-2.5', collapsed && 'justify-center')} aria-label="BitSpenda Partner, go to dashboard">
      <img src="/logo.png" alt="" className="h-7 w-7 shrink-0 object-contain" />
      {!collapsed && (
        <span className="truncate font-heading text-sm font-semibold">
          BitSpenda <span className="font-normal text-muted-foreground">Partner</span>
        </span>
      )}
    </Link>
  );
}

export function Layout({ children }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { admin, setAdmin, logout, refreshToken } = useAuthStore();
  const { resolved: theme, toggle: toggleTheme } = useTheme();
  const [tenant, setTenant] = useState<TenantStatus | null>(null);
  const [banners, setBanners] = useState<PlatformMessage[]>([]);
  const [collapsed, setCollapsed] = useState(() => safeGetItem(SIDEBAR_COLLAPSED_KEY) === 'true');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [onrampOn, setOnrampOn] = useState(false);

  useEffect(() => {
    payoutsApi.getTenantStatus().then(setTenant).catch(() => {});
  }, []);

  // The On-ramp link shows only when the API lets this tenant read its orders.
  useEffect(() => {
    onrampApi.onrampAvailable().then(setOnrampOn);
  }, []);

  // The admin profile backs the header and account pages on every route, not just the dashboard.
  useEffect(() => {
    if (!admin) authApi.getProfile().then(setAdmin).catch(() => {});
  }, [admin, setAdmin]);

  useEffect(() => {
    messagingApi.getBanners().then(setBanners).catch(() => {});
  }, []);

  const handleDismissBanner = useCallback(async (id: string) => {
    try {
      await messagingApi.dismissBanner(id);
      setBanners((prev) => prev.filter((b) => b.id !== id));
    } catch {
      // Ignore errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      safeSetItem(SIDEBAR_COLLAPSED_KEY, String(!c));
      return !c;
    });
  };

  const handleLogout = async () => {
    // Read the current token at click time: it may have been rotated by a silent refresh.
    const token = useAuthStore.getState().refreshToken ?? refreshToken;
    try {
      if (token) await authApi.logout(token);
    } catch {
      // The local session ends regardless; the server token expires on its own.
    } finally {
      // Test mode has no sign-in of its own: signing out of it returns to live. Its sign-in is
      // cleared from storage only, so the sign-in page doesn't flash before live loads.
      if (IN_APP_TEST_MODE) {
        clearTestSession();
        setTestMode(false);
      } else {
        logout();
        if (IS_SANDBOX_BUILD) window.location.assign(`${LIVE_DASHBOARD_URL}/dashboard`);
        else navigate('/login');
      }
    }
  };

  const displayName =
    admin?.first_name || admin?.last_name ? `${admin.first_name || ''} ${admin.last_name || ''}`.trim() : admin?.email || '';
  const initials = (displayName || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const currentPage = ALL_NAV_ITEMS.find((i) => isActivePath(location.pathname, i.href))?.name;

  return (
    <div className="min-h-screen">
      {IS_SANDBOX ? <SandboxBar /> : <VerificationBar />}
      <LiquidBackdrop variant="still" />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow-overlay">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        aria-label="Main navigation"
        className={cn(
          'glass-strong glass-chrome fixed inset-y-3 left-3 z-40 hidden flex-col rounded-[1.75rem] transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className={cn('flex h-14 items-center border-b', collapsed ? 'justify-center px-2' : 'px-4')}>
          <Brand collapsed={collapsed} />
        </div>
        {/* The active pill keeps clear of the rounded rim: under an overlay's scrim the sidebar's
            glass edge fades, and a pill running up to it reads as spilling out of the sidebar. */}
        <nav className={cn('flex-1 overflow-y-auto py-4', collapsed ? 'px-2' : 'px-4')}>
          <NavLinks pathname={location.pathname} collapsed={collapsed} onramp={onrampOn} />
        </nav>
        <div className="border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            className={cn('w-full text-muted-foreground', collapsed ? 'justify-center px-2' : 'justify-start')}
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronsRight aria-hidden="true" className="h-4 w-4" /> : <ChevronsLeft aria-hidden="true" className="h-4 w-4" />}
            {!collapsed && 'Collapse'}
          </Button>
        </div>
      </aside>

      {/* Mobile navigation drawer (Radix dialog: focus trap, Escape, focus return) */}
      <DialogPrimitive.Root open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim lg:hidden" />
          <DialogPrimitive.Content className="glass-strong glass-overlay fixed inset-y-3 left-3 z-50 flex w-72 max-w-[85vw] flex-col rounded-2xl focus:outline-none lg:hidden">
            <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
            <div className="flex h-14 items-center justify-between border-b px-4">
              <Brand />
              <DialogPrimitive.Close asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Close navigation">
                  <X aria-hidden="true" className="h-4 w-4" />
                </Button>
              </DialogPrimitive.Close>
            </div>
            <nav className="flex-1 overflow-y-auto px-2 py-4" aria-label="Main navigation" onClick={(e) => {
              if ((e.target as HTMLElement).closest('a')) setMobileMenuOpen(false);
            }}>
              <NavLinks pathname={location.pathname} collapsed={false} onramp={onrampOn} />
            </nav>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div className={cn('flex min-h-screen flex-col transition-[padding] duration-200', collapsed ? 'lg:pl-[5.5rem]' : 'lg:pl-[16.5rem]')}>
        <header className="glass-strong glass-chrome sticky top-3 z-30 mx-3 rounded-full lg:ml-0">
          <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
            <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" onClick={() => setMobileMenuOpen(true)} aria-label="Open navigation">
              <Menu aria-hidden="true" className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{tenant?.name ?? ' '}</p>
              {currentPage && <p className="truncate text-xs text-muted-foreground lg:hidden">{currentPage}</p>}
            </div>
            <div className="flex items-center gap-1">
              <TestModeSwitch />
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              >
                {theme === 'dark' ? <Sun aria-hidden="true" className="h-[1.15rem] w-[1.15rem]" /> : <Moon aria-hidden="true" className="h-[1.15rem] w-[1.15rem]" />}
              </Button>
              <NotificationCenter />
              <Popover open={userMenuOpen} onOpenChange={setUserMenuOpen}>
                <PopoverTrigger asChild>
                  <Button variant="ghost" className="ml-1 h-9 gap-2 px-1.5" aria-label={`Account menu${displayName ? `, ${displayName}` : ''}`}>
                    <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-subtle text-xs font-semibold text-brand-text">
                      {initials}
                    </span>
                    <span className="hidden max-w-[12rem] truncate text-sm font-medium md:inline" data-testid="header-identity">
                      {admin?.email ?? ''}
                    </span>
                    <ChevronDown aria-hidden="true" className="hidden h-3.5 w-3.5 text-muted-foreground md:block" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-64 p-1.5">
                  <div className="px-2.5 py-2">
                    <p className="truncate text-sm font-medium">{displayName || 'Signed in'}</p>
                    {admin?.email && <p className="truncate text-xs text-muted-foreground">{admin.email}</p>}
                    {tenant?.name && <p className="mt-1 truncate text-xs text-muted-foreground">{tenant.name}</p>}
                  </div>
                  <div className="my-1 border-t" />
                  <Link to="/account" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-accent">
                    <UserCircle aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                    Account
                  </Link>
                  {!IS_SANDBOX && (
                    <Link to="/security" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-accent">
                      <KeyRound aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                      Security
                    </Link>
                  )}
                  <div className="my-1 border-t" />
                  <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-negative hover:bg-negative-subtle">
                    <LogOut aria-hidden="true" className="h-4 w-4" />
                    {IS_SANDBOX ? 'Leave test mode' : 'Sign out'}
                  </button>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </header>

        {banners.length > 0 && (
          <div>
            {banners.map((banner) => (
              <PlatformBanner key={banner.id} message={banner} onDismiss={handleDismissBanner} />
            ))}
          </div>
        )}

        <main id="main" tabIndex={-1} className="flex-1 px-4 py-6 focus:outline-none lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-7xl">
            <ErrorBoundary resetKey={location.pathname}>{children}</ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
