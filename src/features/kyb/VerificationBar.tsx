import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import * as kybApi from '@/api/kyb';
import { getErrorMessage } from '@/api/client';
import { TEST_MODE_AVAILABLE, TEST_REASON_KEY } from '@/lib/sandbox';
import { cn } from '@/lib/utils';
import type { KYBStatus, KYBStatusResponse } from '@/types/kyb';
import { reverifyMessage } from './reverifyMessage';
import { enterTestMode } from '@/features/sandbox/testMode';

const MESSAGES: Record<Exclude<KYBStatus, 'approved'>, { text: string; action: string; tone: string }> = {
  pending: {
    text: "Live payments are off until your business is verified.",
    action: 'Verify your business',
    tone: 'bg-warning-subtle text-warning-subtle-foreground',
  },
  submitted: {
    text: "We're reviewing your business verification, usually within 1–2 business days. Live payments turn on once it's approved.",
    action: 'See verification',
    tone: 'bg-info-subtle text-info-subtle-foreground',
  },
  rejected: {
    text: 'Your business verification needs attention, so live payments are off.',
    action: 'Fix verification',
    tone: 'bg-negative-subtle text-negative-subtle-foreground',
  },
};

/** Live dashboard only: while the business isn't verified, says live payments are off and
 *  points to verification and to test mode, where everything works with test data. */
export function VerificationBar() {
  const { pathname } = useLocation();
  const [kyb, setKyb] = useState<KYBStatusResponse | null>(null);
  const [opening, setOpening] = useState(false);

  // Read again on each page, so submitting documents or an approval shows without a reload.
  useEffect(() => {
    let current = true;
    kybApi.getKYBStatus().then(
      (s) => current && setKyb(s),
      () => {}, // keep what's shown: a failed read says nothing about verification
    );
    return () => {
      current = false;
    };
  }, [pathname]);

  const status: KYBStatus | undefined = kyb?.status;
  if (!kyb || !status || status === 'approved') return null;
  const message = reverifyMessage(kyb) ?? MESSAGES[status];
  if (!message) return null;

  const openTestMode = async () => {
    setOpening(true);
    try {
      try {
        localStorage.setItem(TEST_REASON_KEY, 'unverified'); // the Test mode bar says why
      } catch {
        // Only the bar's wording depends on it.
      }
      await enterTestMode();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setOpening(false);
    }
  };

  return (
    <div
      role="status"
      aria-label="Business verification"
      className={cn('flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-1.5 text-center text-xs font-medium', message.tone)}
    >
      <span>{message.text}</span>
      <span className="flex items-center gap-3">
        {pathname !== '/kyb' && (
          <Link to="/kyb" className="underline underline-offset-2 hover:no-underline">
            {message.action}
          </Link>
        )}
        {TEST_MODE_AVAILABLE && (
          <button type="button" onClick={openTestMode} disabled={opening} className="underline underline-offset-2 hover:no-underline disabled:opacity-60">
            {opening ? 'Opening test mode…' : 'Build in test mode'}
          </button>
        )}
      </span>
    </div>
  );
}
