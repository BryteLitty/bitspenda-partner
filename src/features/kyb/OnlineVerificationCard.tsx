import { useState } from 'react';
import { Building2, ExternalLink, ShieldCheck, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { getErrorMessage } from '@/api/client';
import {
  checkStatusLabel,
  startBusinessCheck,
  startIdentityCheck,
  type VerificationOverview,
} from '@/api/verification';

type Props = {
  overview: VerificationOverview;
  /** The business's KYB status; checks can only start while it's pending or rejected. */
  editable: boolean;
  onError: (message: string) => void;
};

const TONE: Record<'muted' | 'info' | 'positive', string> = {
  muted: 'text-muted-foreground',
  info: 'text-info-subtle-foreground',
  positive: 'text-positive-subtle-foreground',
};

export function OnlineVerificationCard({ overview, editable, onError }: Props) {
  const [opening, setOpening] = useState<'kyb' | 'kyc' | null>(null);

  const open = async (which: 'kyb' | 'kyc') => {
    onError('');
    setOpening(which);
    try {
      const res = which === 'kyb' ? await startBusinessCheck() : await startIdentityCheck();
      window.location.assign(res.url);
    } catch (err) {
      onError(getErrorMessage(err));
      setOpening(null);
    }
  };

  // Identity comes first: the business check opens once your identity is approved.
  // An engine that doesn't report identity_approved yet leaves the business check open.
  const businessLocked = overview.identity_approved === false;
  const steps = [
    {
      key: 'kyc' as const,
      icon: UserRound,
      title: 'Your identity',
      text: 'Scan your ID and take a quick selfie. It takes about two minutes. Once approved, live payments turn on with starter limits.',
      status: overview.kyc_check_status,
      action: 'Verify identity',
      locked: false,
    },
    {
      key: 'kyb' as const,
      icon: Building2,
      title: 'Business check',
      text: businessLocked
        ? 'Opens once your identity is approved. We then confirm your company with the official business registry.'
        : 'We confirm your company with the official business registry, using the registration number below. Once approved, your limits go up.',
      status: overview.kyb_check_status,
      action: 'Verify business',
      locked: businessLocked,
    },
  ];

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="mb-1 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-muted-foreground" />
          <h2 className="font-semibold">Verify online</h2>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          Two quick checks with our verification partner, Didit, in this order. BitSpenda reviews each one:
          your identity turns on live payments, and your business raises your limits.
        </p>
        <ol className="divide-y rounded-lg border">
          {steps.map((s, i) => {
            const st = checkStatusLabel(s.status);
            const Icon = s.icon;
            return (
              <li key={s.key} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex flex-1 items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    {i + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2 font-medium">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      {s.title}
                    </div>
                    <p className="text-sm text-muted-foreground">{s.text}</p>
                    <p className={`mt-1 text-xs font-medium ${TONE[st.tone]}`}>{st.label}</p>
                  </div>
                </div>
                {editable && !st.done && (
                  <Button
                    onClick={() => void open(s.key)}
                    disabled={opening !== null || s.locked}
                    variant={s.locked ? 'outline' : 'default'}
                    className="shrink-0 sm:w-40"
                  >
                    {opening === s.key ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <>
                        {s.status === 'In Progress' ? 'Continue' : s.action}
                        <ExternalLink className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
        {!overview.manual_allowed && (
          <p className="mt-3 text-xs text-muted-foreground">
            Can't verify online? Contact BitSpenda support and we can let you upload documents instead.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
