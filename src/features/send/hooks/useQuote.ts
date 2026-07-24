import { useState, useCallback } from 'react';
import type { Payout, CreateQuoteRequest } from '@/types/payout';
import * as payoutsApi from '@/api/payouts';
import { getErrorMessage } from '@/api/client';

interface UseQuoteResult {
  createQuote: (data: CreateQuoteRequest) => Promise<Payout | null>;
  loading: boolean;
  error: string | null;
  clearError: () => void;
}

export function useQuote(): UseQuoteResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const createQuote = useCallback(async (data: CreateQuoteRequest): Promise<Payout | null> => {
    setLoading(true);
    setError(null);

    try {
      const quote = await payoutsApi.createQuote(data);
      return quote;
    } catch (err) {
      setError(getErrorMessage(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return { createQuote, loading, error, clearError };
}
