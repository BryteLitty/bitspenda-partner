import type { KYBStatusResponse } from '../../types/kyb.ts';

function formatDay(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** The admin's reason without trailing full stops, so it reads inside a sentence; empty if nothing is left. */
function cleanReason(reason: string): string {
  return reason.trim().replace(/[.\s]+$/, '');
}

/** What the Verification page's status card says while a re-verification is open, or null. */
export function reverifyStatusCard(s: KYBStatusResponse): { title: string; text: string } | null {
  const r = s.reverification;
  if (!r) return null;
  const live = r.live_active
    ? `Live payments stay on until ${formatDay(r.deadline) ?? 'the deadline'}.`
    : 'Live payments are paused until you are verified again.';
  if (s.status === 'submitted') {
    return { title: 'Re-verification under review', text: `Thanks, we're reviewing your checks. ${live}` };
  }
  const reason = cleanReason(r.reason);
  return {
    title: 'Verification needed again',
    text: `BitSpenda asked you to verify your business again${reason ? `: ${reason}` : ''}. ${live} Start with Your identity below.`,
  };
}

/** What the verification bar says when BitSpenda asked an approved business to verify again. */
export function reverifyMessage(s: KYBStatusResponse): { text: string; action: string; tone: string } | null {
  const r = s.reverification;
  if (!r) return null;
  const until = `Live payments stay on until ${formatDay(r.deadline) ?? 'the deadline'}.`;
  const reason = cleanReason(r.reason);
  const text =
    s.status === 'submitted'
      ? `Thanks, we're reviewing your verification. ${r.live_active ? until : 'Live payments turn back on once it is approved.'}`
      : `BitSpenda needs you to verify your business again${reason ? `: ${reason}` : ''}. ${r.live_active ? until : 'Live payments are paused until you do.'}`;
  return {
    text,
    action: s.status === 'submitted' ? 'See verification' : 'Verify now',
    tone: r.live_active ? 'bg-warning-subtle text-warning-subtle-foreground' : 'bg-negative-subtle text-negative-subtle-foreground',
  };
}
