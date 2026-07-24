import type { Payout } from '@/types/payout';
import { formatAmount } from '../utils';

interface QuoteSummaryProps {
  quote: Payout;
  currencySymbol: string;
  currency: string;
  countryName: string;
}

export function QuoteSummary({ quote, currencySymbol, currency, countryName }: QuoteSummaryProps) {
  return (
    <div className="space-y-4">
      <div className="text-center p-4 bg-muted/50 rounded-lg">
        <div className="text-2xl font-bold">
          {formatAmount(quote.settlement_amount, currencySymbol)}
        </div>
        <div className="text-sm text-muted-foreground mt-1">
          {countryName} ({currency})
        </div>
      </div>

      <div className="space-y-3">
        <Row label="Amount" value={`$${quote.usd_amount || quote.amount}`} />
        <Row label="Fee" value={`$${quote.fees}`} />
        {quote.total_amount && <Row label="Total" value={`$${quote.total_amount}`} bold />}
        {quote.exchange_rate?.rate && (
          <Row label="Exchange Rate" value={`1 USD = ${quote.exchange_rate.rate} ${currency}`} />
        )}
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={bold ? 'font-semibold' : 'font-medium'}>{value}</span>
    </div>
  );
}
