import { useEffect, useState, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Loader2, Clock } from 'lucide-react';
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
import { StatusStepper } from '../components/StatusStepper';
import { PayoutStatusDisplay, NoInvoiceDisplay } from '../components/PayoutStatus';
import { CopyButton } from '../components/CopyButton';
import { isTerminalStatus, type Country } from '../constants';
import { formatTime, formatAmount } from '../utils';
import type { Payout, Bank } from '@/types/payout';
import * as payoutsApi from '@/api/payouts';
import { cn } from '@/lib/utils';

interface ReceiptStepProps {
  result: Payout;
  country: Country;
  accountNumber: string;
  selectedBank: Bank | undefined;
  onResultUpdate: (result: Payout) => void;
  onTryAgain: () => void;
  onDone: () => void;
}

export function ReceiptStep({
  result,
  country,
  accountNumber,
  selectedBank,
  onResultUpdate,
  onTryAgain,
  onDone,
}: ReceiptStepProps) {
  const [invoiceTimeLeft, setInvoiceTimeLeft] = useState<number | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);
  const resultIdRef = useRef<string>(result.id);

  // Update ref when result changes
  useEffect(() => {
    resultIdRef.current = result.id;
  }, [result.id]);

  // Invoice expiry timer
  useEffect(() => {
    if (!result.expires_at || isTerminalStatus(result.status)) {
      setInvoiceTimeLeft(null);
      return;
    }

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((new Date(result.expires_at!).getTime() - Date.now()) / 1000));
      setInvoiceTimeLeft(remaining);
      if (remaining <= 0 && result.status === 'awaiting_payment') {
        onResultUpdate({ ...result, status: 'expired' });
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [result.expires_at, result.status, onResultUpdate, result]);

  // Poll for payment status updates
  useEffect(() => {
    if (isTerminalStatus(result.status)) {
      setIsPolling(false);
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      return;
    }

    setIsPolling(true);

    const pollStatus = async () => {
      try {
        const updated = await payoutsApi.getPayout(resultIdRef.current);
        onResultUpdate(updated);

        if (isTerminalStatus(updated.status) && pollingRef.current) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
          setIsPolling(false);
        }
      } catch {
        // Silently handle polling errors
      }
    };

    pollingRef.current = setInterval(pollStatus, 3000);
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [result.status, onResultUpdate]);

  const showTryAgain =
    ['failed', 'expired', 'cancelled'].includes(result.status) ||
    (!result.customer_invoice && !['completed', 'processing', 'awaiting_payment'].includes(result.status));

  return (
    <div className="space-y-6 max-w-md mx-auto">
      <StatusStepper status={result.status} hasInvoice={!!result.customer_invoice} />

      {/* Status displays */}
      {['completed', 'failed', 'processing', 'expired'].includes(result.status) && (
        <PayoutStatusDisplay
          status={result.status}
          result={result}
          currencySymbol={country.currencySymbol}
          accountNumber={accountNumber}
        />
      )}

      {/* Awaiting Payment - Show QR */}
      {result.status === 'awaiting_payment' && result.customer_invoice && (
        <>
          <div className="text-center">
            <h3 className="text-lg font-semibold">Pay Lightning Invoice</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Scan or copy the invoice to complete payment
            </p>
            {invoiceTimeLeft !== null && invoiceTimeLeft > 0 && (
              <div
                className={cn(
                  'mt-2 inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium',
                  invoiceTimeLeft < 60 ? 'bg-negative-subtle text-negative-subtle-foreground' : 'bg-warning-subtle text-warning-subtle-foreground'
                )}
              >
                <Clock className="h-3.5 w-3.5" />
                Expires in {formatTime(invoiceTimeLeft)}
              </div>
            )}
          </div>

          <div className="flex justify-center p-4 bg-white rounded-lg border">
            <QRCodeSVG value={result.customer_invoice} size={180} level="M" includeMargin />
          </div>

          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <div className="text-sm text-muted-foreground">Amount to pay</div>
            <div className="text-xl font-bold">
              {result.customer_sats
                ? `${Number(result.customer_sats).toLocaleString()} sats`
                : `$${result.total_amount || result.usd_amount || result.amount}`}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              = ${result.total_amount || result.usd_amount || result.amount} USD
            </div>
          </div>

          <div className="space-y-2">
            <Label>Lightning Invoice</Label>
            <div className="relative">
              <div className="p-3 bg-muted rounded-lg text-xs font-mono break-all max-h-24 overflow-y-auto">
                {result.customer_invoice}
              </div>
              <CopyButton value={result.customer_invoice} className="absolute top-2 right-2" />
            </div>
          </div>

          {isPolling && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Waiting for payment...
            </div>
          )}

          <div className="text-center pt-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  className="text-sm text-muted-foreground hover:text-warning underline-offset-2 hover:underline"
                >
                  Made a mistake? Cancel payment
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancel this payment?</AlertDialogTitle>
                  <AlertDialogDescription>
                    If you've already sent the payment from your wallet, it may still be processed. The invoice will
                    expire automatically if not paid.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep waiting</AlertDialogCancel>
                  <AlertDialogAction onClick={onTryAgain} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Yes, cancel
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </>
      )}

      {/* No invoice generated */}
      {!result.customer_invoice && !['completed', 'failed', 'processing', 'expired'].includes(result.status) && (
        <NoInvoiceDisplay />
      )}

      <hr />

      {/* Recipient summary */}
      <div className="space-y-2">
        <div className="text-sm font-medium">Recipient</div>
        <div className="text-sm text-muted-foreground">
          {formatAmount(result.settlement_amount, country.currencySymbol)} {country.currency} → {accountNumber}
          {selectedBank && ` (${selectedBank.name})`}
        </div>
      </div>

      {/* Action buttons */}
      {showTryAgain ? (
        <Button type="button" onClick={onTryAgain} className="w-full">
          Try Again
        </Button>
      ) : result.status === 'completed' ? (
        <Button type="button" onClick={onDone} className="w-full">
          Done
        </Button>
      ) : null}
    </div>
  );
}
