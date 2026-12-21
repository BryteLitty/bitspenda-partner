import type { TeamRole } from '@/api/team';

export const ROLES: { value: TeamRole; label: string; description: string }[] = [
  { value: 'owner', label: 'Owner', description: 'Everything, including managing the team.' },
  { value: 'admin', label: 'Admin', description: 'Everything except the team: payouts, wallets, checkout and settings.' },
  { value: 'developer', label: 'Developer', description: 'API keys and webhooks, and can see everything. Can’t move money.' },
  { value: 'viewer', label: 'Viewer', description: 'Can see everything, but can’t change anything.' },
];

export function roleLabel(role?: string): string {
  return ROLES.find((r) => r.value === role)?.label ?? 'Owner';
}

/** A problem with an invite's email address, or '' when it looks fine. */
export function inviteEmailProblem(email: string): string {
  const e = email.trim();
  if (!e) return 'Enter an email address';
  if (e.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return 'Enter a valid email address';
  return '';
}
