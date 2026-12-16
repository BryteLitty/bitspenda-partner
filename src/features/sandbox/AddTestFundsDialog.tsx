import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { getErrorMessage } from '@/api/client';
import * as sandboxApi from '@/api/sandbox';
import * as stablecoinApi from '@/api/stablecoin';
import type { DepositAddress } from '@/types/stablecoin';

const AMOUNT = /^[0-9]{1,7}(\.[0-9]{1,6})?$/;

/** Test mode: lands test USDT or USDC on one of the business's deposit addresses, which then
 *  goes through the same deposit webhook, checks and credit as a real deposit. */
export function AddTestFundsDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone?: () => void }) {
  const [addresses, setAddresses] = useState<DepositAddress[] | null>(null);
  const [address, setAddress] = useState('');
  const [currency, setCurrency] = useState<'USDT' | 'USDC'>('USDT');
  const [amount, setAmount] = useState('100');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    stablecoinApi.listDepositAddresses().then(
      (r) => {
        const list = r.addresses ?? [];
        setAddresses(list);
        setAddress((cur) => cur || list[0]?.address || '');
      },
      () => setAddresses([]),
    );
  }, [open]);

  const chosen = addresses?.find((a) => a.address === address);
  const assets = (chosen?.assets ?? ['USDT', 'USDC']).filter((a): a is 'USDT' | 'USDC' => a === 'USDT' || a === 'USDC');
  const amountOK = AMOUNT.test(amount) && Number(amount) > 0 && Number(amount) <= 100_000;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address || !amountOK) return;
    setBusy(true);
    try {
      await sandboxApi.simulateDeposit(address, amount, assets.includes(currency) ? currency : assets[0]);
      toast.success('Test deposit sent. It shows in your balance once checked, usually within a minute.');
      onOpenChange(false);
      onDone?.();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Add test funds</DialogTitle>
            <DialogDescription>Sends test stablecoins to one of your deposit addresses, with the same webhook as a real deposit.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {addresses && addresses.length === 0 ? (
              <p className="text-sm text-muted-foreground">Create a deposit address on the Wallet page first, then add test funds to it.</p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="test-funds-address">Deposit address</Label>
                  <select
                    id="test-funds-address"
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  >
                    {(addresses ?? []).map((a) => (
                      <option key={a.address} value={a.address}>
                        {a.chain.toUpperCase()} · {a.address.slice(0, 8)}…{a.address.slice(-6)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-[1fr_auto] gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="test-funds-amount">Amount</Label>
                    <Input
                      id="test-funds-amount"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value.trim())}
                      aria-invalid={!amountOK}
                      aria-describedby="test-funds-amount-help"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="test-funds-currency">Coin</Label>
                    <select
                      id="test-funds-currency"
                      className="h-9 rounded-md border bg-background px-3 text-sm"
                      value={assets.includes(currency) ? currency : assets[0]}
                      onChange={(e) => setCurrency(e.target.value as 'USDT' | 'USDC')}
                    >
                      {assets.map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p id="test-funds-amount-help" className="text-xs text-muted-foreground">
                  Up to 100,000, with at most 6 decimals.
                </p>
              </>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">Cancel</Button>
            </DialogClose>
            <Button type="submit" disabled={busy || !address || !amountOK}>
              {busy ? 'Sending…' : 'Add test funds'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
