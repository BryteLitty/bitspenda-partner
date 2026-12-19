import { useEffect, useState } from 'react';
import { Check, Gauge } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import * as limitsApi from '@/api/limits';
import { cn } from '@/lib/utils';
import type { TenantLimits } from '@/types/limits';
import { LEVELS, limitsLine, nextStep } from './levels';

/** Where the business stands: its verification level, what each level unlocks, and its limits now. */
export function VerificationLevelCard({ level }: { level: number }) {
  const [limits, setLimits] = useState<TenantLimits | null>(null);

  useEffect(() => {
    let current = true;
    limitsApi.getTenantLimits().then(
      (l) => current && setLimits(l),
      () => {}, // the levels still show without the account's own limits
    );
    return () => {
      current = false;
    };
  }, [level]);

  const line = level > 0 ? limitsLine(limits) : null;
  const next = nextStep(level);

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="mb-3 flex items-center gap-2">
          <Gauge className="h-5 w-5 text-muted-foreground" />
          <h2 className="font-semibold">Verification level {level} of 2</h2>
        </div>
        <ol className="space-y-2" aria-label="Verification levels">
          {LEVELS.map((l) => {
            const reached = level >= l.level;
            const isCurrent = level === l.level;
            return (
              <li
                key={l.level}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'flex items-start gap-3 rounded-md border p-3 text-sm',
                  isCurrent ? 'border-primary bg-primary/5' : 'border-border',
                  !reached && 'text-muted-foreground',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-medium',
                    reached ? 'bg-primary text-primary-foreground' : 'bg-muted',
                  )}
                >
                  {reached ? <Check className="h-3 w-3" /> : l.level}
                </span>
                <div>
                  <p className="font-medium">
                    Level {l.level}: {l.title}
                  </p>
                  <p className="text-muted-foreground">{l.unlocks}</p>
                </div>
              </li>
            );
          })}
        </ol>
        {(line || next) && (
          <p className="mt-3 text-sm text-muted-foreground">
            {[line, next].filter(Boolean).join(' ')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
