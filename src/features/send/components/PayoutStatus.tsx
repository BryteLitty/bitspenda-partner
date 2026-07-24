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
          icon={<CheckCircle className="h-8 w-8 text-green-600" />}
          bgColor="bg-green-100"
          title="Payout Complete!"
          titleColor="text-green-600"
          message={`${amount} sent to ${accountNumber}`}
        />
      );

    case 'failed':
      return (
        <StatusCard
          icon={<XCircle className="h-8 w-8 text-red-600" />}
          bgColor="bg-red-100"
          title="Payout Failed"
          titleColor="text-red-600"
          message={result.error_message || 'Something went wrong'}
        />
      );

    case 'processing':
      return (
        <StatusCard
          icon={<Loader2 className="h-8 w-8 text-orange-600 animate-spin" />}
          bgColor="bg-orange-100"
          title="Processing Payout"
          titleColor="text-orange-600"
          message={`Sending ${amount} to ${accountNumber}...`}
        />
      );

    case 'expired':
      return (
        <StatusCard
          icon={<Clock className="h-8 w-8 text-gray-500" />}
          bgColor="bg-gray-100"
          title="Invoice Expired"
          titleColor="text-gray-600"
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
      icon={<AlertCircle className="h-8 w-8 text-orange-600" />}
      bgColor="bg-orange-100"
      title="No Invoice Generated"
      titleColor="text-orange-600"
      message="Please try again or contact support"
    />
  );
}
