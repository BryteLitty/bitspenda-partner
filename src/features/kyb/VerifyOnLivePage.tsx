import { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/PageHeader';
import { getErrorMessage } from '@/api/client';
import { leaveTestMode } from '@/features/sandbox/testMode';

/** Test mode's Verification page. Documents belong to the live business, never the sandbox,
 *  so this only takes the member to live verification. */
export function VerifyOnLivePage() {
  const [opening, setOpening] = useState(false);
  const goVerify = async () => {
    setOpening(true);
    try {
      await leaveTestMode('/kyb');
    } catch (err) {
      toast.error(getErrorMessage(err));
      setOpening(false);
    }
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Verification" description="Business verification turns on live payments" />
      <Card className="flex flex-col items-start gap-3 p-6">
        <BadgeCheck aria-hidden="true" className="h-6 w-6 text-primary" />
        <p className="text-sm font-medium">Verification happens on live</p>
        <p className="text-sm text-muted-foreground">
          Your business documents go to BitSpenda from the live dashboard. You stay signed in, and you can come back to
          test mode any time with the switch at the top.
        </p>
        <Button onClick={goVerify} disabled={opening} size="sm">
          {opening ? 'Opening live…' : 'Go to live verification'}
        </Button>
      </Card>
    </div>
  );
}
