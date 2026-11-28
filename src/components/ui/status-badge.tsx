import { cn } from '@/lib/utils';
import { statusLabel, statusTone, type Tone } from '@/lib/status';

const TONE_CLASSES: Record<Tone, { badge: string; dot: string }> = {
  positive: { badge: 'bg-positive-subtle text-positive-subtle-foreground', dot: 'bg-positive' },
  negative: { badge: 'bg-negative-subtle text-negative-subtle-foreground', dot: 'bg-negative' },
  warning: { badge: 'bg-warning-subtle text-warning-subtle-foreground', dot: 'bg-warning' },
  info: { badge: 'bg-info-subtle text-info-subtle-foreground', dot: 'bg-info' },
  neutral: { badge: 'bg-neutral-subtle text-neutral-subtle-foreground', dot: 'bg-muted-foreground' },
};

interface StatusBadgeProps {
  status?: string | null;
  /** Overrides the label derived from the status. */
  label?: string;
  /** Overrides the tone derived from the status. */
  tone?: Tone;
  className?: string;
}

/** Status pill with a coloured dot and a readable label; the colour is never the only signal. */
export function StatusBadge({ status, label, tone, className }: StatusBadgeProps) {
  const t = tone ?? statusTone(status);
  const c = TONE_CLASSES[t];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', c.badge, className)}>
      <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', c.dot)} />
      {label ?? statusLabel(status)}
    </span>
  );
}

export function toneTextClass(tone: Tone): string {
  return { positive: 'text-positive', negative: 'text-negative', warning: 'text-warning', info: 'text-info', neutral: 'text-muted-foreground' }[tone];
}
