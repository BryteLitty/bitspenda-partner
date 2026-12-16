import { useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Mail, Trash2, UserPlus, X } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { getErrorMessage } from '@/api/client';
import { useAsync } from '@/hooks/useAsync';
import * as teamApi from '@/api/team';
import type { Team, TeamMember, TeamRole } from '@/api/team';
import { formatDateTime } from '@/lib/format';
import { IS_SANDBOX } from '@/lib/sandbox';
import { ROLES, inviteEmailProblem, roleLabel } from './roles';

const selectClass = 'h-9 w-full rounded-md border border-input bg-glass-control px-3 text-sm';

function displayName(m: { first_name?: string; last_name?: string; email: string }) {
  const name = [m.first_name, m.last_name].filter(Boolean).join(' ');
  return name || m.email;
}

function RoleBadge({ role }: { role: TeamRole }) {
  return <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium">{roleLabel(role)}</span>;
}

/** Mounted only while open, so every invite starts from an empty form. */
function InviteDialog({ onClose, onInvited }: { onClose: () => void; onInvited: () => void }) {
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<TeamRole>('viewer');
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const problem = inviteEmailProblem(email);

  const submit = async () => {
    setTouched(true);
    if (problem) return;
    setSaving(true);
    try {
      await teamApi.inviteMember({
        email: email.trim(),
        first_name: firstName.trim() || undefined,
        last_name: lastName.trim() || undefined,
        role,
      });
      toast.success(`Invitation sent to ${email.trim()}`);
      onInvited();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a team member</DialogTitle>
          <DialogDescription>They get an email with a link to set their password. The link works for 7 days.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="invite-email">Email</Label>
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder="name@yourbusiness.com"
                maxLength={255}
                aria-invalid={touched && !!problem}
              />
              {touched && problem && <p className="text-sm text-negative">{problem}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="invite-first">First name (optional)</Label>
                <Input id="invite-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={100} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="invite-last">Last name (optional)</Label>
                <Input id="invite-last" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={100} />
              </div>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Role</legend>
              {ROLES.map((r) => (
                <label key={r.value} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary">
                  <input
                    type="radio"
                    name="invite-role"
                    value={r.value}
                    checked={role === r.value}
                    onChange={() => setRole(r.value)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block text-sm font-medium">{r.label}</span>
                    <span className="block text-xs text-muted-foreground">{r.description}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={submit} disabled={saving}>
            {saving ? 'Sending…' : 'Send invitation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TeamPage() {
  const { data: team, error, loading, reload } = useAsync<Team>(teamApi.getTeam, 'team');
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [busy, setBusy] = useState('');

  const me = team?.members.find((m) => m.you);
  // In test mode the team mirrors live and is managed there.
  const isOwner = !IS_SANDBOX && (me?.role ?? 'owner') === 'owner';
  const used = (team?.members.length ?? 0) + (team?.invites.length ?? 0);
  const full = !!team && used >= team.max_size;

  const changeRole = async (m: TeamMember, role: TeamRole) => {
    if (role === m.role) return;
    setBusy(m.id);
    try {
      await teamApi.changeRole(m.id, role);
      toast.success(`${displayName(m)}'s role is now ${roleLabel(role)}`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    if (!removing) return;
    const m = removing;
    setRemoving(null);
    setBusy(m.id);
    try {
      await teamApi.removeMember(m.id);
      toast.success(`${displayName(m)} was removed and signed out`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const cancelInvite = async (id: string, email: string) => {
    setBusy(id);
    try {
      await teamApi.cancelInvite(id);
      toast.success(`Invitation to ${email} cancelled`);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  if (loading && !team) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <PageHeader
          title="Team"
          description={team ? `${team.members.length} ${team.members.length === 1 ? 'member' : 'members'}${team.invites.length ? `, ${team.invites.length} invited` : ''}` : 'People who can use this dashboard'}
        />
        {isOwner && team && (
          <Button onClick={() => setInviting(true)} disabled={full} title={full ? `A team can have at most ${team.max_size} members and invitations` : undefined}>
            <UserPlus className="mr-2 h-4 w-4" />
            Invite
          </Button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {team && IS_SANDBOX && (
        <p className="text-sm text-muted-foreground">
          Test mode uses your live team and roles. Invite, remove or change members on the live dashboard.
        </p>
      )}
      {team && !isOwner && !IS_SANDBOX && (
        <p className="text-sm text-muted-foreground">
          Your role is {roleLabel(me?.role)}. Only an owner can invite, remove or change the role of team members.
        </p>
      )}

      {team && (
        <Card>
          <CardContent className="pt-6">
            <ul className="divide-y">
              {team.members.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{displayName(m)}</span>
                      {m.you && <span className="rounded bg-positive-subtle px-2 py-0.5 text-xs font-medium text-positive">You</span>}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.email} · {m.last_login_at ? `Last signed in ${formatDateTime(m.last_login_at)}` : 'Not signed in yet'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isOwner && !m.you ? (
                      <>
                        <select
                          aria-label={`Role of ${displayName(m)}`}
                          value={m.role}
                          disabled={busy === m.id}
                          onChange={(e) => changeRole(m, e.target.value as TeamRole)}
                          className={`${selectClass} w-32`}
                        >
                          {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${displayName(m)}`}
                          disabled={busy === m.id}
                          onClick={() => setRemoving(m)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <RoleBadge role={m.role} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {team && team.invites.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <h2 className="mb-2 text-sm font-semibold">Pending invitations</h2>
            <ul className="divide-y">
              {team.invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{displayName(i)}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {i.email} · expires {formatDateTime(i.expires_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <RoleBadge role={i.role} />
                    {isOwner && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Cancel the invitation to ${i.email}`}
                        disabled={busy === i.id}
                        onClick={() => cancelInvite(i.id, i.email)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="pt-6">
          <h2 className="mb-3 text-sm font-semibold">What each role can do</h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            {ROLES.map((r) => (
              <div key={r.value}>
                <dt className="text-sm font-medium">{r.label}</dt>
                <dd className="text-xs text-muted-foreground">{r.description}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {inviting && <InviteDialog onClose={() => setInviting(false)} onInvited={reload} />}

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing ? displayName(removing) : ''}?</AlertDialogTitle>
            <AlertDialogDescription>
              They're signed out everywhere and can't use the dashboard any more. API keys they created keep working: revoke them on
              the API Keys page if needed. To add them back later, contact BitSpenda support.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
