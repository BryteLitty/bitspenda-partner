import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ActionTileProps {
  title: string;
  description: string;
  icon: LucideIcon;
  to?: string;
  onClick?: () => void;
}

/** Quick-action tile: a glass card with an icon, title and one-line description. */
export function ActionTile({ title, description, icon: Icon, to, onClick }: ActionTileProps) {
  const classes = cn(
    'glass glass-sheen group relative flex w-full flex-col rounded-3xl p-6 text-left transition-transform duration-300',
    'hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
  );
  const body = (
    <>
      <Icon aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
      <span className="mt-4 font-heading text-base font-semibold text-foreground">{title}</span>
      <span className="mt-1 text-sm text-muted-foreground">{description}</span>
    </>
  );
  return to ? (
    <Link to={to} className={classes}>{body}</Link>
  ) : (
    <button type="button" onClick={onClick} className={classes}>{body}</button>
  );
}
