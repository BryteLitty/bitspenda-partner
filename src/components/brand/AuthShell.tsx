import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { LiquidBackdrop } from './LiquidBackdrop';
import { CoinIcon } from './CoinIcon';

interface AuthShellProps {
  children: React.ReactNode;
  /** Short line under the card, e.g. "Secure payments powered by Bitcoin Lightning". */
  footnote?: React.ReactNode;
}

/**
 * Shared layout for sign-in, invite, forgot and reset password: liquid backdrop,
 * floating glass coins (BTC, USDT, USDC) and a centred frosted card.
 */
export function AuthShell({ children, footnote = 'Secure payments powered by Bitcoin Lightning' }: AuthShellProps) {
  const { resolved, toggle } = useTheme();
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <LiquidBackdrop variant="drift" />

      {/* Decorative coins: real BTC / USDT / USDC marks, floating at different depths */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <CoinIcon kind="btc" size={148} className="float-slow absolute right-[9%] top-[14%] hidden rotate-[14deg] md:block" />
        <CoinIcon kind="usdt" size={112} className="float-slower absolute bottom-[14%] left-[10%] hidden -rotate-[12deg] md:block" />
        <CoinIcon kind="usdc" size={84} className="float-slower absolute left-[16%] top-[16%] hidden rotate-[8deg] lg:block" />
        {/* Far coins read as distant through lower opacity only: a blur() filter on a floating layer re-runs every frame. */}
        <CoinIcon kind="btc" size={56} className="float-slow absolute bottom-[18%] right-[18%] hidden -rotate-[10deg] opacity-60 lg:block" />
        <CoinIcon kind="usdc" size={44} className="float-slow absolute right-[28%] top-[8%] hidden rotate-[20deg] opacity-50 lg:block" />
        <CoinIcon kind="btc" size={64} className="float-slow absolute -right-3 top-[9%] rotate-[14deg] md:hidden" />
        <CoinIcon kind="usdt" size={52} className="float-slower absolute -left-3 bottom-[8%] -rotate-[12deg] md:hidden" />
      </div>

      <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <Link to="/login" className="flex items-center gap-2.5" aria-label="BitSpenda Partner">
          <img src="/logo.png" alt="" className="h-8 w-8" />
          <span className="font-heading text-base font-semibold">
            BitSpenda <span className="font-normal text-muted-foreground">Partner</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={toggle}
          className="glass flex h-9 w-9 items-center justify-center rounded-full"
          aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {resolved === 'dark' ? <Sun aria-hidden="true" className="h-4 w-4" /> : <Moon aria-hidden="true" className="h-4 w-4" />}
        </button>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-10">
        <div className="w-full max-w-md">
          <div className="glass-strong glass-sheen rounded-[1.75rem] p-7 sm:p-9">{children}</div>
          {footnote && <p className="mt-6 text-center text-xs text-muted-foreground">{footnote}</p>}
        </div>
      </main>
    </div>
  );
}
