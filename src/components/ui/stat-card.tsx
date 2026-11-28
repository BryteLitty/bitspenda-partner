import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  /** Secondary line under the value, e.g. "4,823,117 sats" or "Lifetime". */
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  /** Optional badge next to the label (e.g. wallet status). */
  badge?: React.ReactNode;
  /** Makes the whole card a link. */
  to?: string;
  /** Emphasised card (at most one per row): brand accent bar. */
  emphasis?: boolean;
  loading?: boolean;
  /** Small decorative artwork for the top-right slot (e.g. a coin); replaces the icon and sits beside the badge. */
  art?: React.ReactNode;
  className?: string;
}

export function StatCard({ label, value, hint, icon, badge, to, emphasis, loading, art, className }: StatCardProps) {
  const body = (
    <>
      {/* A child, not ::before: .glass-sheen owns ::before, and the fallbacks hide it. */}
      {emphasis && <span aria-hidden="true" data-emphasis-bar="" className="pointer-events-none absolute inset-y-3 left-0 w-1 rounded-r bg-brand" />}
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {/* The badge and the art show side by side, so the coin doesn't vanish once a status loads. */}
        {(badge || art || icon) && (
          <div className="flex shrink-0 items-center gap-2">
            {badge}
            {art ? (
              <span aria-hidden="true" className="-mr-1 -mt-1">{art}</span>
            ) : (
              !badge && icon && <span aria-hidden="true" className="text-muted-foreground [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
            )}
          </div>
        )}
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-3 h-8 w-32" />
          <Skeleton className="mt-2 h-4 w-24" />
        </>
      ) : (
        <>
          <p className="num mt-2 truncate font-heading text-2xl font-semibold tracking-tight text-card-foreground sm:text-[1.75rem]">{value}</p>
          {hint && <p className="num mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
        </>
      )}
    </>
  );
  const classes = cn(
    'glass glass-sheen relative block min-w-0 overflow-hidden rounded-3xl p-5 sm:p-6',
    to && 'transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-ring',
    className,
  );
  return to ? (
    <Link to={to} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
