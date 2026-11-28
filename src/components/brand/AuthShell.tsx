import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { LiquidBackdrop } from './LiquidBackdrop';
import { GlassCoin } from './GlassArt';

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
      <LiquidBackdrop />

      {/* Decorative glass coins */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <GlassCoin kind="btc" size={300} className="float-slow absolute -right-10 top-16 hidden opacity-95 md:block lg:right-[8%]" />
        <GlassCoin kind="usdt" size={360} className="float-slower absolute -bottom-24 -left-20 hidden opacity-90 md:block lg:left-[4%]" />
        <GlassCoin kind="usdc" size={170} className="float-slower absolute left-[18%] top-[10%] hidden opacity-90 lg:block" />
        <GlassCoin kind="btc" size={120} className="float-slow absolute bottom-[12%] right-[22%] hidden opacity-70 lg:block" />
        <GlassCoin kind="btc" size={96} className="float-slow absolute -right-6 top-[11%] opacity-80 md:hidden" />
        <GlassCoin kind="usdt" size={120} className="float-slower absolute -bottom-8 -left-8 opacity-70 md:hidden" />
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
