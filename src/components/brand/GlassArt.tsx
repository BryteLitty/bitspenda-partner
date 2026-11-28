import { useId } from 'react';
import { cn } from '@/lib/utils';

/*
 * Iridescent "liquid glass" artwork, drawn as layered SVG strokes so it stays crisp
 * at any size and works in every browser (no WebGL, no images):
 *   1. a soft coloured glow, 2. a darker offset stroke for depth,
 *   3. the iridescent glass body, 4. a bright core highlight,
 * all passed through a gentle turbulence displacement for a refracted, fluid edge.
 * Paths use a 24x24 grid. Purely decorative: always aria-hidden.
 */

const PATHS = {
  send: ['M22 2 15 22l-4-9-9-4Z', 'M22 2 11 13'],
  receive: ['M12 3v11', 'm7 9.5 5 5 5-5', 'M3 15v3.5A2.5 2.5 0 0 0 5.5 21h13a2.5 2.5 0 0 0 2.5-2.5V15'],
  convert: [
    'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8',
    'M21 3v5h-5',
    'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16',
    'M8 16H3v5',
  ],
  wallet: ['M19 7V5.5A1.5 1.5 0 0 0 17.5 4h-12A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15', 'M3 6.5A2.5 2.5 0 0 0 5.5 9H20v6h-4a3 3 0 0 1 0-6'],
  link: ['M9 17H7A5 5 0 0 1 7 7h2', 'M15 7h2a5 5 0 1 1 0 10h-2', 'M8 12h8'],
  shield: ['M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z', 'm9 12 2 2 4-4'],
  // Coin symbols, drawn inside a ring (see GlassCoin)
  btc: [
    'M9.2 6.6h4.3a2.55 2.55 0 0 1 0 5.1H9.2',
    'M9.2 11.7h4.9a2.65 2.65 0 0 1 0 5.3H9.2',
    'M9.2 6.6V17',
    'M10.6 5v1.6M13 5v1.6M10.6 17v1.6M13 17v1.6',
  ],
  usdt: ['M6.8 7.4h10.4', 'M12 7.4v10.2', 'M6.2 11.6c0 .95 2.6 1.75 5.8 1.75s5.8-.8 5.8-1.75-2.6-1.75-5.8-1.75-5.8.8-5.8 1.75Z'],
  usdc: ['M12 5.2v13.6', 'M15.4 8.2H10.6a2.2 2.2 0 0 0 0 4.4h2.8a2.2 2.2 0 0 1 0 4.4H8.4'],
} as const;

export type GlassIconName = keyof typeof PATHS;

function GlassDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-iri`} x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="0.22" stopColor="#CFE7FF" />
        <stop offset="0.42" stopColor="#FFFFFF" />
        <stop offset="0.6" stopColor="#FFD7A8" />
        <stop offset="0.78" stopColor="#E7D9FF" />
        <stop offset="1" stopColor="#BFE3FF" />
      </linearGradient>
      <linearGradient id={`${id}-depth`} x1="0" y1="0" x2="0" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#4F78A8" stopOpacity="0.85" />
        <stop offset="1" stopColor="#B4652A" stopOpacity="0.8" />
      </linearGradient>
      <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="0.7" />
      </filter>
      <filter id={`${id}-liquid`} x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.45" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  );
}

function GlassStrokes({ id, paths, weight = 1 }: { id: string; paths: readonly string[]; weight?: number }) {
  const common = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <g filter={`url(#${id}-liquid)`}>
      <g filter={`url(#${id}-glow)`} opacity="0.55">
        {paths.map((d) => (
          <path key={`g${d}`} d={d} {...common} stroke="#8EC8FF" strokeWidth={2.6 * weight} />
        ))}
      </g>
      <g transform="translate(0.28 0.38)">
        {paths.map((d) => (
          <path key={`d${d}`} d={d} {...common} stroke={`url(#${id}-depth)`} strokeWidth={2.1 * weight} />
        ))}
      </g>
      {paths.map((d) => (
        <path key={`b${d}`} d={d} {...common} stroke={`url(#${id}-iri)`} strokeWidth={1.9 * weight} />
      ))}
      {paths.map((d) => (
        <path key={`h${d}`} d={d} {...common} stroke="#FFFFFF" strokeOpacity="0.95" strokeWidth={0.55 * weight} />
      ))}
    </g>
  );
}

interface GlassIconProps {
  name: GlassIconName;
  className?: string;
  size?: number;
}

/** A single glass glyph (send, receive, convert, wallet, link, shield). */
export function GlassIcon({ name, className, size = 96 }: GlassIconProps) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="-1 -1 26 26" width={size} height={size} className={cn('overflow-visible', className)} aria-hidden="true" focusable="false">
      <GlassDefs id={id} />
      <GlassStrokes id={id} paths={PATHS[name]} />
    </svg>
  );
}

const COIN_RING = ['M12 1.6a10.4 10.4 0 1 0 0 20.8a10.4 10.4 0 1 0 0-20.8Z'];
const COIN_INNER = ['M12 3.4a8.6 8.6 0 1 0 0 17.2a8.6 8.6 0 1 0 0-17.2Z'];
const COIN_ARCS = ['M5.3 6.4A8.6 8.6 0 0 1 9.2 3.9', 'M18.7 17.6a8.6 8.6 0 0 1-3.9 2.5'];

interface GlassCoinProps {
  kind: 'btc' | 'usdt' | 'usdc';
  className?: string;
  size?: number;
}

/** A glass coin: refracting ring, frosted face and an iridescent symbol. */
export function GlassCoin({ kind, className, size = 160 }: GlassCoinProps) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="-1 -1 26 26" width={size} height={size} className={cn('overflow-visible', className)} aria-hidden="true" focusable="false">
      <GlassDefs id={id} />
      <radialGradient id={`${id}-face`} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.55" />
        <stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.12" />
        <stop offset="1" stopColor="#CFE7FF" stopOpacity="0.18" />
      </radialGradient>
      <circle cx="12" cy="12" r="10.4" fill={`url(#${id}-face)`} />
      <GlassStrokes id={id} paths={COIN_RING} weight={0.9} />
      <GlassStrokes id={id} paths={kind === 'usdc' ? COIN_ARCS : COIN_INNER} weight={0.45} />
      <GlassStrokes id={id} paths={PATHS[kind]} weight={0.85} />
      <ellipse cx="8.4" cy="6.2" rx="3.4" ry="1.3" transform="rotate(-32 8.4 6.2)" fill="#FFFFFF" opacity="0.35" />
    </svg>
  );
}
