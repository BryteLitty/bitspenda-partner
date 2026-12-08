import { useCallback, useRef } from 'react';
import type { DepositChain, Payout } from '@/types/payout';

const STORAGE_KEY = 'payout_draft';

export type Step = 'form' | 'confirm' | 'receipt';

export interface PayoutDraft {
  step: Step;
  countryCode: string;
  amount: string;
  accountNumber: string;
  accountName: string;
  bankCode: string;
  network: string;
  /** 'USDT' or 'USDC' when the payout is paid from that balance; empty for Lightning. */
  fundingAsset?: string;
  /** 'deposit' when the payout is paid on-chain, by a deposit of depositAsset on depositChain. */
  funding?: 'deposit';
  depositAsset?: 'USDT' | 'USDC';
  depositChain?: DepositChain;
  quote: Payout | null;
  result: Payout | null;
}

export function usePayoutDraft() {
  const lastSavedKeyRef = useRef<string>('');

  const saveDraft = useCallback((draft: PayoutDraft) => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const loadDraft = useCallback((): PayoutDraft | null => {
    try {
      const stored = sessionStorage.getItem(STORAGE_KEY);
      if (!stored) return null;
      return JSON.parse(stored) as PayoutDraft;
    } catch {
      return null;
    }
  }, []);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
      lastSavedKeyRef.current = '';
    } catch {
      // Ignore storage errors
    }
  }, []);

  const saveDraftIfChanged = useCallback((
    draft: PayoutDraft,
    key: string
  ) => {
    if (key === lastSavedKeyRef.current) return;
    lastSavedKeyRef.current = key;
    saveDraft(draft);
  }, [saveDraft]);

  return { saveDraft, loadDraft, clearDraft, saveDraftIfChanged };
}
