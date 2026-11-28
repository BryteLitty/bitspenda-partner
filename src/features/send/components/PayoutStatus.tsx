import { CheckCircle, XCircle, Clock, Loader2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Payout } from '@/types/payout';
import { formatAmount } from '../utils';

interface StatusDisplayProps {
  status: string;
  result: Payout;
  currencySymbol: string;
  accountNumber: string;
}

export function PayoutStatusDisplay({ status, result, currencySymbol, accountNumber }: StatusDisplayProps) {
  const amount = formatAmount(result.settlement_amount, currencySymbol);

  switch (status) {
    case 'completed':
      return (
        <StatusCard
          icon={<CheckCircle className="h-8 w-8 text-positive" />}
          bgColor="bg-positive-subtle"
          title="Payout Complete!"
          titleColor="text-positive"
          message={`${amount} sent to ${accountNumber}`}
        />
      );

    case 'failed':
      return (
        <StatusCard
          icon={<XCircle className="h-8 w-8 text-negative" />}
          bgColor="bg-negative-subtle"
          title="Payout Failed"
          titleColor="text-negative"
          message={result.error_message || 'Something went wrong'}
        />
      );

    case 'processing':
      return (
        <StatusCard
          icon={<Loader2 className="h-8 w-8 text-warning animate-spin" />}
          bgColor="bg-warning-subtle"
          title="Processing Payout"
          titleColor="text-warning"
          message={`Sending ${amount} to ${accountNumber}...`}
        />
      );

    case 'expired':
      return (
        <StatusCard
          icon={<Clock className="h-8 w-8 text-muted-foreground" />}
          bgColor="bg-muted"
          title="Invoice Expired"
          titleColor="text-muted-foreground"
          message="The payment window has closed. Please create a new payout."
        />
      );

    default:
      return null;
  }
}

interface StatusCardProps {
  icon: React.ReactNode;
  bgColor: string;
  title: string;
  titleColor: string;
  message: string;
}

function StatusCard({ icon, bgColor, title, titleColor, message }: StatusCardProps) {
  return (
    <div className="text-center py-4">
      <div className={cn('mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-4', bgColor)}>
        {icon}
      </div>
      <h3 className={cn('text-lg font-semibold', titleColor)}>{title}</h3>
      <p className="text-sm text-muted-foreground mt-1">{message}</p>
    </div>
  );
}

export function NoInvoiceDisplay() {
  return (
    <StatusCard
      icon={<AlertCircle className="h-8 w-8 text-warning" />}
      bgColor="bg-warning-subtle"
      title="No Invoice Generated"
      titleColor="text-warning"
      message="Please try again or contact support"
    />
  );
}
