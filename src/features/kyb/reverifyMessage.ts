import type { KYBStatusResponse } from '../../types/kyb.ts';

function formatDay(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** What the verification bar says when BitSpenda asked an approved business to verify again. */
export function reverifyMessage(s: KYBStatusResponse): { text: string; action: string; tone: string } | null {
  const r = s.reverification;
  if (!r) return null;
  const until = `Live payments stay on until ${formatDay(r.deadline) ?? 'the deadline'}.`;
  const text =
    s.status === 'submitted'
      ? `Thanks, we're reviewing your verification. ${r.live_active ? until : 'Live payments turn back on once it is approved.'}`
      : `BitSpenda needs you to verify your business again: ${r.reason} ${r.live_active ? until : 'Live payments are paused until you do.'}`;
  return {
    text,
    action: s.status === 'submitted' ? 'See verification' : 'Verify now',
    tone: r.live_active ? 'bg-warning-subtle text-warning-subtle-foreground' : 'bg-negative-subtle text-negative-subtle-foreground',
  };
}
