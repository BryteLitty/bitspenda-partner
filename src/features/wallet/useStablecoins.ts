import { useState } from 'react';
import { useAsync } from '@/hooks/useAsync';
import * as stablecoinApi from '@/api/stablecoin';
import type { StablecoinCollection, StablecoinWithdrawal } from '@/types/stablecoin';
import { STABLECOIN_NETWORKS } from '@/lib/stablecoin';

const LIST_LIMIT = 50;

/**
 * The stablecoin side of the wallet (USDT / USDC): balances, deposit addresses, deposits,
 * every balance movement (activity), withdrawals and collections, plus which of its dialogs is open. `enabled` stays false, and
 * nothing else is requested, while the API answers 403 (stablecoins not enabled) or 404.
 */
export function useStablecoins() {
  // The open dialog and the coin it was opened for (picked in the wallet's Receive / Send chooser).
  const [dialog, setDialog] = useState<{ kind: 'deposit' | 'withdraw' | 'collect'; asset: string } | null>(null);
  const [selectedWithdrawal, setSelectedWithdrawal] = useState<StablecoinWithdrawal | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<StablecoinCollection | null>(null);

  const balances = useAsync(
    () => stablecoinApi.getStablecoinBalances().catch((err) => {
      if (stablecoinApi.isStablecoinUnavailable(err)) return [];
      throw err;
    }),
    'stablecoin-balances',
  );
  const enabled = !!balances.data?.length;

  const addresses = useAsync(() => (enabled ? stablecoinApi.listDepositAddresses() : Promise.resolve(null)), `stablecoin-addresses:${enabled}`);
  const deposits = useAsync(() => (enabled ? stablecoinApi.listStablecoinDeposits(LIST_LIMIT) : Promise.resolve([])), `stablecoin-deposits:${enabled}`);
  // null: the API has no activity list yet (404), so the tab is not shown.
  const activity = useAsync(() => (enabled ? stablecoinApi.listStablecoinActivity(LIST_LIMIT) : Promise.resolve(null)), `stablecoin-activity:${enabled}`);
  const withdrawals = useAsync(() => (enabled ? stablecoinApi.listStablecoinWithdrawals(LIST_LIMIT) : Promise.resolve([])), `stablecoin-withdrawals:${enabled}`);
  // null: the collection routes answer 404, so collections are switched off on this platform.
  const collections = useAsync(
    () => (enabled
      ? stablecoinApi.listCollections(LIST_LIMIT).catch((err) => {
          if (stablecoinApi.isCollectionsUnavailable(err)) return null;
          throw err;
        })
      : Promise.resolve(null)),
    `stablecoin-collections:${enabled}`,
  );

  const reload = () => {
    balances.reload();
    addresses.reload();
    deposits.reload();
    activity.reload();
    withdrawals.reload();
    collections.reload();
  };

  return {
    enabled,
    /** A failure other than "not enabled" while loading the balances. */
    error: enabled ? null : balances.error,
    balances: balances.data ?? [],
    reloadBalances: balances.reload,
    addresses,
    networks: addresses.data?.networks ?? STABLECOIN_NETWORKS,
    deposits,
    activity,
    activityOn: enabled && activity.data !== null && activity.data !== undefined,
    withdrawals,
    collections,
    collectionsOn: enabled && collections.data !== null && collections.data !== undefined,
    refreshing: balances.refreshing || deposits.refreshing || activity.refreshing || withdrawals.refreshing || collections.refreshing,
    reload,
    dialog,
    setDialog,
    selectedWithdrawal,
    setSelectedWithdrawal,
    selectedCollection,
    setSelectedCollection,
  };
}

export type Stablecoins = ReturnType<typeof useStablecoins>;
