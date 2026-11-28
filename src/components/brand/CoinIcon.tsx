import { useId } from 'react';
import { cn } from '@/lib/utils';

export type CoinKind = 'btc' | 'usdt' | 'usdc';

// Logo marks keep their official brand colours (Bitcoin, Tether, USD Coin); they are not UI tokens.
const COINS: Record<CoinKind, { color: string; shade: string }> = {
  // eslint-disable-next-line no-restricted-syntax -- official Bitcoin logo orange; coin logos keep their exact brand colours
  btc: { color: '#F7931A', shade: '#C46F06' },
  usdt: { color: '#26A17B', shade: '#1A7A5C' },
  usdc: { color: '#2775CA', shade: '#1B559A' },
};

// Bitcoin mark (public-domain logo geometry), 24x24, drawn white on the disc. The path already
// carries the logo's 14° tilt, so it is drawn as is (no extra rotate).
const BTC_MARK =
  'M17.29 10.29c.24-1.59-.97-2.45-2.64-3.03l.54-2.15-1.31-.33-.53 2.1c-.34-.08-.7-.16-1.06-.24l.53-2.13-1.32-.33-.54 2.16c-.29-.06-.57-.13-.84-.2l-1.82-.45-.35 1.41s.98.22.96.24c.53.13.63.49.61.77l-1.48 5.92c-.07.17-.24.41-.61.32.01.02-.96-.24-.96-.24l-.66 1.51 1.71.43.94.24-.55 2.19 1.32.33.54-2.17c.36.1.7.19 1.05.27l-.54 2.16 1.32.33.55-2.19c2.24.42 3.93.25 4.64-1.78.57-1.63-.03-2.58-1.21-3.19.86-.2 1.5-.76 1.68-1.93Zm-3 4.22c-.41 1.64-3.16.75-4.05.53l.72-2.9c.89.22 3.76.67 3.33 2.37Zm.41-4.24c-.37 1.49-2.66.74-3.4.55l.65-2.64c.74.19 3.14.53 2.75 2.09Z';

function Mark({ kind }: { kind: CoinKind }) {
  if (kind === 'btc') return <path d={BTC_MARK} fill="#FFFFFF" />;
  if (kind === 'usdt') {
    return (
      <g fill="#FFFFFF">
        <rect x="6.6" y="6.4" width="10.8" height="2.2" rx="0.3" />
        <rect x="10.85" y="6.4" width="2.3" height="11.4" rx="0.3" />
        <ellipse cx="12" cy="11.55" rx="5.9" ry="1.55" fill="none" stroke="#FFFFFF" strokeWidth="1.05" />
      </g>
    );
  }
  return (
    <g fill="none" stroke="#FFFFFF" strokeLinecap="round">
      <path d="M8.2 5.6A7.4 7.4 0 0 0 8.2 18.4" strokeWidth="1.25" />
      <path d="M15.8 5.6a7.4 7.4 0 0 1 0 12.8" strokeWidth="1.25" />
      <path d="M12 6.6v10.8" strokeWidth="1.15" />
      <path d="M14.6 9.1c-.4-.8-1.4-1.3-2.6-1.3-1.5 0-2.6.8-2.6 1.9 0 2.6 5.3 1.3 5.3 4 0 1.1-1.2 1.9-2.7 1.9-1.3 0-2.4-.6-2.8-1.5" strokeWidth="1.15" />
    </g>
  );
}

interface CoinIconProps {
  kind: CoinKind;
  size?: number;
  className?: string;
  /** Decorative by default; pass a label to expose it to assistive tech. */
  label?: string;
}

/**
 * A real coin logo (BTC, USDT, USDC) with a subtle 3D finish: rim, top light, soft shadow.
 * The shadow is a gradient drawn inside the SVG, not a CSS drop-shadow() filter: the coins
 * float (transform animation), and a filter on a moving layer re-runs every frame.
 */
export function CoinIcon({ kind, size = 48, className, label }: CoinIconProps) {
  const id = useId().replace(/:/g, '');
  const coin = COINS[kind];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      overflow="visible"
      className={cn('shrink-0', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}-light`} cx="0.32" cy="0.25" r="0.85">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0.08" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.18" />
        </radialGradient>
        <radialGradient id={`${id}-shadow`}>
          <stop offset="0.55" stopColor="#000000" stopOpacity="0.22" />
          <stop offset="1" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* soft contact shadow, offset down like the old 0 8px 16px drop shadow */}
      <ellipse cx="12" cy="16" rx="15" ry="14" fill={`url(#${id}-shadow)`} />
      {/* edge (gives thickness) */}
      <circle cx="12" cy="12.45" r="11.4" fill={coin.shade} />
      {/* face */}
      <circle cx="12" cy="12" r="11.4" fill={coin.color} />
      <circle cx="12" cy="12" r="10.2" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="0.4" />
      <Mark kind={kind} />
      {/* top light and rim highlight */}
      <circle cx="12" cy="12" r="11.4" fill={`url(#${id}-light)`} />
      <path d="M3.4 8.2A9.6 9.6 0 0 1 9.6 2.8" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="0.55" strokeLinecap="round" />
    </svg>
  );
}

