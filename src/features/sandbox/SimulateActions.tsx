import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/api/client';
import { IS_SANDBOX } from '@/lib/sandbox';
import { cn } from '@/lib/utils';

export interface SimulateAction {
  label: string;
  /** Shown once the simulator has accepted it. */
  done: string;
  run: () => Promise<void>;
  tone?: 'negative';
}

/** Test-mode buttons that settle something the way a customer or provider would. Renders
 *  nothing outside the sandbox build. */
export function SimulateActions({ actions, onDone, className }: { actions: SimulateAction[]; onDone?: () => void; className?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!IS_SANDBOX || actions.length === 0) return null;
  const run = async (a: SimulateAction) => {
    setBusy(a.label);
    try {
      await a.run();
      toast.success(a.done);
      onDone?.();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div role="group" aria-label="Test mode: simulate" className={cn('flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-brand/60 bg-brand-subtle/60 p-3', className)}>
      <span className="flex items-center gap-1.5 text-xs font-medium text-brand-text">
        <FlaskConical aria-hidden="true" className="h-3.5 w-3.5" />
        Simulate
      </span>
      {actions.map((a) => (
        <Button
          key={a.label}
          size="sm"
          variant="outline"
          className={cn(a.tone === 'negative' && 'text-negative')}
          disabled={busy !== null}
          onClick={() => run(a)}
        >
          {busy === a.label ? 'Working…' : a.label}
        </Button>
      ))}
    </div>
  );
}
