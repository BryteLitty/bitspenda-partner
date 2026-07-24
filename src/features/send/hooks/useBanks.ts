import { useState, useEffect } from 'react';
import type { Bank } from '@/types/payout';
import * as banksApi from '@/api/banks';

interface UseBanksResult {
  banks: Bank[];
  loading: boolean;
  error: string | null;
}

export function useBanks(countryCode: string): UseBanksResult {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Only fetch banks for Nigeria
    if (countryCode !== 'NG') {
      setBanks([]);
      return;
    }

    setLoading(true);
    setError(null);

    banksApi
      .getBanks('ng')
      .then(setBanks)
      .catch((err) => {
        setError(err.message || 'Failed to load banks');
        setBanks([]);
      })
      .finally(() => setLoading(false));
  }, [countryCode]);

  return { banks, loading, error };
}
