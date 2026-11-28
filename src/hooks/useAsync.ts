import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '@/api/client';

interface AsyncState<T> {
  data: T | undefined;
  error: string | null;
  /** True until the first response for the current key (and while reloading). */
  loading: boolean;
  /** True while a reload runs and older data is still shown. */
  refreshing: boolean;
  reload: () => void;
  /** Local update after a mutation, without refetching. */
  setData: (updater: (prev: T | undefined) => T | undefined) => void;
}

/**
 * Loads data for `key` and re-loads whenever the key changes or `reload()` is called.
 * Responses for an older key are dropped, so fast paging or filtering can't show stale
 * results. Loading is derived from the key, so no setState runs synchronously in an effect.
 */
export function useAsync<T>(fn: () => Promise<T>, key: string): AsyncState<T> {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  const [nonce, setNonce] = useState(0);
  const requestKey = `${key}#${nonce}`;
  const [state, setState] = useState<{ key: string | null; data: T | undefined; error: string | null }>({
    key: null,
    data: undefined,
    error: null,
  });

  useEffect(() => {
    let active = true;
    fnRef.current().then(
      (data) => active && setState({ key: requestKey, data, error: null }),
      (err) => active && setState((s) => ({ key: requestKey, data: s.data, error: getErrorMessage(err) })),
    );
    return () => {
      active = false;
    };
  }, [requestKey]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback(
    (updater: (prev: T | undefined) => T | undefined) => setState((s) => ({ ...s, data: updater(s.data) })),
    [],
  );

  const pending = state.key !== requestKey;
  return {
    data: state.data,
    error: pending ? null : state.error,
    loading: pending && state.data === undefined,
    refreshing: pending && state.data !== undefined,
    reload,
    setData,
  };
}
