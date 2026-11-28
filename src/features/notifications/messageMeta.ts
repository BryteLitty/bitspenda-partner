import { Megaphone, AlertTriangle, Wrench, MessageSquare, type LucideIcon } from 'lucide-react';
import type { Tone } from '@/lib/status';

interface MessageMeta {
  label: string;
  icon: LucideIcon;
  tone: Tone;
}

const META: Record<string, MessageMeta> = {
  announcement: { label: 'Announcement', icon: Megaphone, tone: 'info' },
  alert: { label: 'Alert', icon: AlertTriangle, tone: 'negative' },
  maintenance: { label: 'Maintenance', icon: Wrench, tone: 'warning' },
  custom: { label: 'Message', icon: MessageSquare, tone: 'neutral' },
};

/** Display metadata for a message type. Unknown types render as a plain message instead of crashing. */
export function messageMeta(type: string | null | undefined): MessageMeta {
  return (type && META[type]) || META.custom;
}

export const TONE_SURFACE: Record<Tone, { surface: string; icon: string }> = {
  positive: { surface: 'bg-positive-subtle text-positive-subtle-foreground border-positive/25', icon: 'text-positive' },
  negative: { surface: 'bg-negative-subtle text-negative-subtle-foreground border-negative/25', icon: 'text-negative' },
  warning: { surface: 'bg-warning-subtle text-warning-subtle-foreground border-warning/25', icon: 'text-warning' },
  info: { surface: 'bg-info-subtle text-info-subtle-foreground border-info/25', icon: 'text-info' },
  neutral: { surface: 'bg-neutral-subtle text-neutral-subtle-foreground border-border', icon: 'text-muted-foreground' },
};
