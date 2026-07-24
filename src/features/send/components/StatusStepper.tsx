import { Loader2, Zap, CircleDot, Send, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

type StepStatus = 'pending' | 'active' | 'completed' | 'failed';

interface StatusStepperProps {
  status: string;
  hasInvoice: boolean;
}

export function StatusStepper({ status, hasInvoice }: StatusStepperProps) {
  const getPaymentStatus = (): StepStatus => {
    if (status === 'awaiting_payment') return 'active';
    if (['processing', 'completed'].includes(status)) return 'completed';
    return 'pending';
  };

  const getSendingStatus = (): StepStatus => {
    if (status === 'processing') return 'active';
    if (status === 'completed') return 'completed';
    return 'pending';
  };

  const getDoneStatus = (): StepStatus => {
    if (status === 'completed') return 'completed';
    if (['failed', 'expired', 'cancelled'].includes(status)) return 'failed';
    return 'pending';
  };

  const getConnectorColor = (fromStatus: StepStatus, toStatus: StepStatus): string => {
    if (toStatus === 'completed' || fromStatus === 'completed') return 'bg-green-500';
    if (toStatus === 'active') return 'bg-orange-500';
    return 'bg-muted';
  };

  const invoiceStatus: StepStatus = hasInvoice ? 'completed' : 'pending';
  const paymentStatus = getPaymentStatus();
  const sendingStatus = getSendingStatus();
  const doneStatus = getDoneStatus();

  return (
    <div className="flex items-center justify-between px-2">
      <StatusStep icon={<Zap className="h-4 w-4" />} label="Invoice" status={invoiceStatus} />
      <Connector color={getConnectorColor(invoiceStatus, paymentStatus)} />
      <StatusStep icon={<CircleDot className="h-4 w-4" />} label="Payment" status={paymentStatus} />
      <Connector color={getConnectorColor(paymentStatus, sendingStatus)} />
      <StatusStep icon={<Send className="h-4 w-4" />} label="Sending" status={sendingStatus} />
      <Connector color={getConnectorColor(sendingStatus, doneStatus)} />
      <StatusStep icon={<CheckCircle className="h-4 w-4" />} label="Done" status={doneStatus} />
    </div>
  );
}

function Connector({ color }: { color: string }) {
  return <div className={cn('flex-1 h-0.5 mx-2', color)} />;
}

function StatusStep({
  icon,
  label,
  status,
}: {
  icon: React.ReactNode;
  label: string;
  status: StepStatus;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={cn(
          'w-8 h-8 rounded-full flex items-center justify-center transition-colors',
          status === 'completed' && 'bg-green-500 text-white',
          status === 'active' && 'bg-orange-500 text-white animate-pulse',
          status === 'failed' && 'bg-red-500 text-white',
          status === 'pending' && 'bg-muted text-muted-foreground'
        )}
      >
        {status === 'active' ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      </div>
      <span
        className={cn(
          'text-xs',
          status === 'completed' && 'text-green-600 font-medium',
          status === 'active' && 'text-orange-600 font-medium',
          status === 'failed' && 'text-red-600 font-medium',
          status === 'pending' && 'text-muted-foreground'
        )}
      >
        {label}
      </span>
    </div>
  );
}
