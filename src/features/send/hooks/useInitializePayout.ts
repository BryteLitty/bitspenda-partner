import { useState, useCallback } from 'react';
import type { Payout, InitializePayoutRequest } from '@/types/payout';
import * as payoutsApi from '@/api/payouts';
import { getErrorMessage } from '@/api/client';

interface UseInitializePayoutResult {
  initializePayout: (quoteId: string, data: InitializePayoutRequest) => Promise<Payout | null>;
  loading: boolean;
  error: string | null;
  clearError: () => void;
}

export function useInitializePayout(): UseInitializePayoutResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const initializePayout = useCallback(
    async (quoteId: string, data: InitializePayoutRequest): Promise<Payout | null> => {
      setLoading(true);
      setError(null);

      try {
        const result = await payoutsApi.initializePayout(quoteId, data);
        return result;
      } catch (err) {
        setError(getErrorMessage(err));
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  return { initializePayout, loading, error, clearError };
}
