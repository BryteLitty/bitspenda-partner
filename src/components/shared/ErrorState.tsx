import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  /** Compact inline banner instead of a centred panel. */
  inline?: boolean;
  className?: string;
}

export function ErrorState({ title = "Couldn't load this data", message, onRetry, inline, className }: ErrorStateProps) {
  if (inline) {
    return (
      <div role="alert" className={cn('flex items-start gap-3 rounded-lg border border-negative/30 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground', className)}>
        <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="flex-1">
          <p className="font-medium">{title}</p>
          {message && <p className="mt-0.5 opacity-90">{message}</p>}
        </div>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Retry
          </Button>
        )}
      </div>
    );
  }
  return (
    <div role="alert" className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div aria-hidden="true" className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-negative-subtle text-negative">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <p className="font-medium text-foreground">{title}</p>
      {message && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{message}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          Try again
        </Button>
      )}
    </div>
  );
}
