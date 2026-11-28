import * as React from 'react';
import { cn } from '@/lib/utils';

/*
 * Accessible data table. Amount columns use <Th numeric>/<Td numeric> so figures are
 * right-aligned with tabular digits. Every table needs a caption (visually hidden is fine).
 * For clickable rows, put a <RowAction> in the first cell: it stretches over the row
 * and is a real button/link, so rows work with the keyboard and screen readers.
 */

export function TableContainer({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('relative w-full overflow-x-auto', className)} {...props} />;
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn('w-full caption-bottom border-collapse text-sm', className)} {...props} />;
}

export function TableCaption({ className, hidden, ...props }: React.HTMLAttributes<HTMLTableCaptionElement> & { hidden?: boolean }) {
  return <caption className={cn(hidden ? 'sr-only' : 'mt-3 text-left text-xs text-muted-foreground', className)} {...props} />;
}

export function THead({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn('border-b border-glass-divider bg-glass-head', className)} {...props} />;
}

export function TBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('divide-y divide-glass-divider', className)} {...props} />;
}

export function Tr({ className, interactive, ...props }: React.HTMLAttributes<HTMLTableRowElement> & { interactive?: boolean }) {
  return (
    <tr
      className={cn(interactive && 'relative cursor-pointer transition-colors hover:bg-glass-hover focus-within:bg-glass-hover', className)}
      {...props}
    />
  );
}

export function Th({ className, numeric, scope = 'col', ...props }: React.ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <th
      scope={scope}
      className={cn(
        'h-10 whitespace-nowrap px-4 text-left align-middle text-xs font-medium uppercase tracking-wide text-muted-foreground',
        numeric && 'text-right',
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, numeric, ...props }: React.TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return <td className={cn('px-4 py-3 align-middle', numeric && 'num whitespace-nowrap text-right', className)} {...props} />;
}

/** Invisible full-row hit area that is a real, focusable button. */
export const RowAction = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement>>(
  ({ className, children, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      className={cn('text-left after:absolute after:inset-0 after:content-[""] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring', className)}
      {...props}
    >
      {children}
    </button>
  ),
);
RowAction.displayName = 'RowAction';

/** Skeleton rows while a table loads. */
export function TableSkeletonRows({ rows = 5, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden="true">
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="px-4 py-3">
              <div className={cn('h-4 animate-pulse rounded bg-foreground/10', c === 0 ? 'w-28' : 'w-20', c === cols - 1 && 'ml-auto')} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
