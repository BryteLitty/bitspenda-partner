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
  className?: string;
}

export function StatCard({ label, value, hint, icon, badge, to, emphasis, loading, className }: StatCardProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {badge ?? (icon && <span aria-hidden="true" className="text-muted-foreground [&_svg]:h-4 [&_svg]:w-4">{icon}</span>)}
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
    'relative block min-w-0 rounded-xl border bg-card p-4 shadow-card sm:p-5',
    emphasis && 'before:absolute before:inset-y-3 before:left-0 before:w-1 before:rounded-r before:bg-brand',
    to && 'transition-colors hover:border-input focus-visible:outline-2 focus-visible:outline-ring',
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
