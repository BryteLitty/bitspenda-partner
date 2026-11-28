import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassIcon, type GlassIconName } from './GlassArt';

interface ActionTileProps {
  title: string;
  description: string;
  icon: LucideIcon;
  art: GlassIconName;
  to?: string;
  onClick?: () => void;
}

/** Quick-action tile: a glass card with a large iridescent glyph bleeding off the corner. */
export function ActionTile({ title, description, icon: Icon, art, to, onClick }: ActionTileProps) {
  const classes = cn(
    'glass glass-sheen group relative flex min-h-[8.5rem] w-full overflow-hidden rounded-2xl p-5 text-left transition-transform duration-300',
    'hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
  );
  const body = (
    <>
      <div className="relative z-10 flex max-w-[65%] flex-col">
        <Icon aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
        <span className="mt-4 font-heading text-base font-semibold text-foreground">{title}</span>
        <span className="mt-1 text-sm text-muted-foreground">{description}</span>
      </div>
      <GlassIcon
        name={art}
        size={132}
        className="pointer-events-none absolute -bottom-6 -right-4 opacity-90 drop-shadow-[0_10px_24px_rgb(120_170_230/0.25)] transition-transform duration-500 group-hover:-translate-y-1 group-hover:rotate-[-4deg]"
      />
    </>
  );
  return to ? (
    <Link to={to} className={classes}>{body}</Link>
  ) : (
    <button type="button" onClick={onClick} className={classes}>{body}</button>
  );
}
