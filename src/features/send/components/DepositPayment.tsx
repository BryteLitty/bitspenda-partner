import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { depositQRValue } from '@/lib/branta';
import { BrantaNote } from '@/components/shared/BrantaNote';
import { AlertTriangle, Clock, Coins, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { CopyButton } from '@/components/shared/CopyButton';
import type { Payout } from '@/types/payout';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { formatStablecoin } from '@/lib/stablecoin';
import { depositChainLabel, depositCreditLabel, depositNetworkWarning } from '@/lib/deposit-payout';
import { cn } from '@/lib/utils';
import { formatTime } from '../utils';
import { PayoutStatusDisplay } from './PayoutStatus';

/** Seconds left until `iso`, ticking once a second; null without a time. */
function useSecondsUntil(iso: string | undefined, active: boolean): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!iso || !active) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [iso, active]);
  if (!iso) return null;
  const end = new Date(iso).getTime();
  if (Number.isNaN(end)) return null;
  return Math.max(0, Math.floor((end - now) / 1000));
}

const STATUS_TEXT: Record<string, string> = {
  initiated: 'Getting your deposit address…',
  awaiting_deposit: 'Waiting for your deposit. This updates on its own.',
  processing: 'Deposit received. Sending the payout to the recipient.',
  completed: 'Payout complete.',
  expired: 'This payout expired before the deposit arrived.',
  failed: 'This payout failed.',
};

interface DepositPaymentProps {
  result: Payout;
  /** The coin chosen on the form; the payout's own from_asset wins when present. */
  asset: string;
  currencySymbol: string;
  accountNumber: string;
  isPolling: boolean;
  onStartAgain: () => void;
  onDone: () => void;
  /** Leave without paying: nothing is sent to the recipient unless the deposit arrives in time. */
  onCancel: () => void;
}

/**
 * A payout paid by an on-chain deposit: where to send the coin and exactly how much, until when,
 * and the payout's live status (awaiting deposit → processing → completed, or expired / failed).
 */
export function DepositPayment({ result, asset: chosenAsset, currencySymbol, accountNumber, isPolling, onStartAgain, onDone, onCancel }: DepositPaymentProps) {
  const asset = result.from_asset && result.from_asset !== 'BTC' ? result.from_asset : chosenAsset;
  const status = result.status;
  const awaiting = status === 'awaiting_deposit' || status === 'initiated';
  const secondsLeft = useSecondsUntil(result.deposit_expires_at, awaiting);
  // The exact amount, as the API returned it: never rounded, it is what must arrive.
  const amountToSend = result.amount_to_send ?? result.total_amount ?? result.amount;
  const credit = result.deposit_credit;
  // Part of the amount has arrived: say so, and how much is still missing.
  const received = Number(result.amount_received ?? 0) > 0 ? result.amount_received : undefined;
  const remaining = received && Number(result.amount_remaining ?? 0) > 0 ? result.amount_remaining : undefined;

  return (
    <div className="space-y-4">
      <div role="status" aria-live="polite" aria-label="Payout status" className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
        <StatusBadge status={status} />
        <span className="text-muted-foreground">{STATUS_TEXT[status] ?? 'Checking the payout…'}</span>
        {isPolling && <Loader2 aria-hidden="true" className="ml-auto h-4 w-4 animate-spin text-muted-foreground" />}
      </div>

      {awaiting && (
        <>
          <div className="text-center">
            <h3 className="text-lg font-semibold">Send {asset} to pay this payout</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              From any wallet or exchange, on {depositChainLabel(result.deposit_chain)}.
            </p>
            {secondsLeft !== null && (
              secondsLeft > 0 ? (
                <div
                  className={cn(
                    'mt-2 inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium',
                    secondsLeft < 120 ? 'bg-negative-subtle text-negative-subtle-foreground' : 'bg-warning-subtle text-warning-subtle-foreground',
                  )}
                >
                  <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>
                    Send within <span className="num" data-testid="deposit-countdown">{formatTime(secondsLeft)}</span>
                  </span>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">The deposit window has closed. Checking whether your deposit arrived…</p>
              )
            )}
          </div>

          {result.deposit_address ? (
            <>
              <div className="flex justify-center rounded-lg border bg-white p-4" role="img" aria-label="Deposit address QR code">
                <QRCodeSVG value={depositQRValue(result.deposit_address, asset, result.branta)} size={180} level="M" includeMargin />
              </div>
              <BrantaNote branta={result.branta} asset={asset} />

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Deposit address</span>
                  <CopyButton value={result.deposit_address} label="Deposit address" showText />
                </div>
                <p data-testid="payout-deposit-address" className="break-all rounded-lg bg-muted p-3 font-mono text-sm">{result.deposit_address}</p>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">The deposit address is on its way. This updates on its own.</p>
          )}

          {received && remaining && (
            <div role="status" data-testid="payout-partial-deposit" className="rounded-lg border border-warning/25 bg-warning-subtle p-3 text-sm text-warning-subtle-foreground">
              <p className="font-medium">
                We received <span className="num">{received}</span> {asset}. Send <span className="num">{remaining}</span> {asset} more to complete this payout.
              </p>
              <p className="mt-1 text-xs">Send the rest to the same address before the deposit window closes. The payout goes out once the full amount has arrived.</p>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Amount to send</span>
              <CopyButton value={amountToSend} label="Amount to send" showText />
            </div>
            <p className="rounded-lg bg-muted p-3 text-center">
              <span data-testid="payout-amount-to-send" className="num font-mono text-xl font-semibold">{amountToSend}</span>
              <span className="ml-1.5 text-sm font-medium text-muted-foreground">{asset}</span>
            </p>
            <p className="text-xs text-muted-foreground">Send exactly this amount. Network fees from your wallet come on top: the full amount must arrive.</p>
          </div>

          <div role="note" className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-subtle p-3 text-sm text-warning-subtle-foreground">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{depositNetworkWarning(asset, result.deposit_chain)}</p>
          </div>
        </>
      )}

      {(status === 'processing' || status === 'completed' || status === 'failed') && (
        <PayoutStatusDisplay status={status} result={result} currencySymbol={currencySymbol} accountNumber={accountNumber} />
      )}

      {status === 'expired' && (
        <div className="py-4 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <Clock aria-hidden="true" className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold">Payout expired</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            The deposit window closed before the full amount arrived, so nothing was sent to the recipient.
            Any amount we received will be credited back to your {asset} balance automatically after a check. This can take up to about an hour.
          </p>
        </div>
      )}

      {credit && <DepositCreditNote credit={credit} />}

      <div className="text-sm text-muted-foreground">
        {formatCurrency(result.settlement_amount, result.to_currency)} to {accountNumber}
      </div>

      {status === 'awaiting_deposit' && (
        <div className="text-center">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="text-muted-foreground">
                Cancel payment
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Cancel this payment?</AlertDialogTitle>
                <AlertDialogDescription>
                  Don't send anything to this address. The payout goes out only if the full amount arrives before the
                  deposit window closes. If you've already sent it, the payout may still go through; anything that arrives
                  after the window closes is credited back to your {asset} balance.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep waiting</AlertDialogCancel>
                <AlertDialogAction onClick={onCancel} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  Yes, cancel
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      {status === 'completed' && (
        <Button type="button" onClick={onDone} className="w-full">Done</Button>
      )}
      {(status === 'expired' || status === 'failed') && (
        <Button type="button" onClick={onStartAgain} className="w-full">Start again</Button>
      )}
    </div>
  );
}

/** What came back to the stablecoin balance from a deposit-funded payout's deposit. */
export function DepositCreditNote({ credit }: { credit: NonNullable<Payout['deposit_credit']> }) {
  return (
    <div data-testid="deposit-credit" className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
      <Coins aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="font-medium">{depositCreditLabel(credit)}</p>
        <p className="num text-muted-foreground">
          {formatStablecoin(credit.amount, credit.asset)} · {formatDateTime(credit.created_at)}
        </p>
      </div>
    </div>
  );
}
