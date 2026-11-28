import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, Clock, AlertCircle } from 'lucide-react';
import { QuoteSummary } from '../components/QuoteSummary';
import { NETWORK_NAMES, type Country } from '../constants';
import { formatTime } from '../utils';
import type { Payout, Bank } from '@/types/payout';
import { cn } from '@/lib/utils';

interface ConfirmStepProps {
  quote: Payout;
  country: Country;
  accountNumber: string;
  accountName: string;
  selectedBank: Bank | undefined;
  network: string;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onConfirm: () => void;
}

export function ConfirmStep({
  quote,
  country,
  accountNumber,
  accountName,
  selectedBank,
  network,
  loading,
  error,
  onBack,
  onConfirm,
}: ConfirmStepProps) {
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!quote.expires_at) return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((new Date(quote.expires_at!).getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [quote.expires_at]);

  const isExpired = timeLeft === 0;

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-semibold">Confirm Payout</h2>
        {timeLeft !== null && timeLeft > 0 && (
          <div className={cn('mt-2 inline-flex items-center gap-1 text-sm', timeLeft < 60 && 'text-negative')}>
            <Clock className="h-4 w-4" />
            Quote expires in {formatTime(timeLeft)}
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="max-w-md mx-auto space-y-6">
        <QuoteSummary
          quote={quote}
          currencySymbol={country.currencySymbol}
          currency={country.currency}
          countryName={country.name}
        />

        <hr />

        <div className="space-y-3">
          <h4 className="text-sm font-medium">Recipient Details</h4>
          <Row label={country.paymentType === 'bank' ? 'Account' : 'Phone'} value={accountNumber} />
          {country.requiresAccountName && accountName && <Row label="Name" value={accountName} />}
          {selectedBank && <Row label="Bank" value={selectedBank.name} />}
          {country.paymentType === 'mobile_money' && (
            <Row label="Network" value={NETWORK_NAMES[country.network || network] || network} />
          )}
        </div>

        <div className="flex gap-3 pt-4">
          <Button type="button" variant="outline" onClick={onBack} disabled={loading} className="flex-1">
            Back
          </Button>
          <Button type="button" onClick={onConfirm} disabled={loading || isExpired} className="flex-1">
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : isExpired ? (
              'Quote Expired'
            ) : (
              'Generate Invoice'
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
