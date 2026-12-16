import { useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { getErrorMessage } from '@/api/client';
import * as freezeApi from '@/api/walletFreeze';
import { useAsync } from '@/hooks/useAsync';
import { formatDate } from '@/lib/format';

const CONFIRM_WORD = 'FREEZE';

/** Lets the business freeze all of its wallets at once. Only BitSpenda can unfreeze them. */
export function DangerZone() {
  const [reloadKey, setReloadKey] = useState(0);
  const status = useAsync(() => freezeApi.getFreezeStatus(), `wallet-freeze:${reloadKey}`);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Hidden while the API does not offer it, or while it loads.
  if (!status.data) return null;

  const frozen = status.data.wallets.filter((w) => w.frozen);
  const since = frozen.map((w) => w.frozen_at).filter(Boolean).sort()[0];

  const freeze = async () => {
    if (!reason.trim()) return setError('Tell us why you are freezing your wallets');
    if (confirm !== CONFIRM_WORD) return setError(`Type ${CONFIRM_WORD} to confirm`);
    setSaving(true);
    setError('');
    try {
      await freezeApi.freezeWallets(reason.trim());
      toast.success('Your wallets are frozen', { description: 'BitSpenda has been alerted.' });
      setOpen(false);
      setReloadKey((n) => n + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-negative/40">
      <CardContent className="space-y-4 pt-6">
        <div>
          <h2 className="font-medium text-negative">Danger zone</h2>
          <p className="text-sm text-muted-foreground">For when you think your account or API keys are compromised.</p>
        </div>

        {status.data.frozen ? (
          <div role="status" className="space-y-2 rounded-lg border border-negative/25 bg-negative-subtle p-4 text-sm text-negative-subtle-foreground">
            <p className="flex items-center gap-2 font-medium">
              <Lock className="h-4 w-4 shrink-0" />
              Your wallets are frozen{since ? ` since ${formatDate(since)}` : ''}
            </p>
            <p>Withdrawals, payments and payouts from {frozen.map((w) => w.asset).join(', ')} are stopped. Incoming payments are still credited.</p>
            {frozen[0]?.frozen_reason && <p className="break-words">Reason: {frozen[0].frozen_reason}</p>}
            <p>Only BitSpenda can unfreeze them. Contact BitSpenda support when it is safe to do so.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-lg border border-negative/25 p-4 sm:flex-row sm:items-center">
            <div className="flex-1 space-y-1 text-sm">
              <p className="font-medium">Freeze all wallets</p>
              <p className="text-muted-foreground">
                Stops withdrawals, Lightning payments and payouts from your BTC, USDT and USDC balances at once. Incoming payments are still credited.
                You can't unfreeze them yourself: only BitSpenda can.
              </p>
            </div>
            <Button variant="destructive" onClick={() => { setOpen(true); setReason(''); setConfirm(''); setError(''); }}>
              Freeze wallets
            </Button>
          </div>
        )}
      </CardContent>

      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Freeze all your wallets?</DialogTitle>
              <DialogDescription>
                Money stops leaving your wallets straight away. BitSpenda and all your admins are told. Only BitSpenda can unfreeze them.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-4">
              {error && (
                <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="freeze-reason">Why are you freezing them?</Label>
                <Input id="freeze-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g., An API key may have leaked" autoFocus />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="freeze-confirm">Type {CONFIRM_WORD} to confirm</Label>
                <Input id="freeze-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
              </div>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button variant="destructive" onClick={freeze} disabled={saving || confirm !== CONFIRM_WORD || !reason.trim()}>
                {saving ? <LoadingSpinner size="sm" /> : 'Freeze wallets'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Card>
  );
}
