import { useEffect, useState } from 'react';
import axios from 'axios';
import * as banksApi from '@/api/banks';
import type { Country } from '../constants';

/*
 * Looks up the account holder's name for a payout recipient once the details are complete:
 * Nigeria bank (10 digits and a bank), Ghana bank (number and a bank) and Ghana mobile money
 * (10 digits). Other countries have no lookup. The lookup waits for typing to pause, and a
 * number already looked up (with the same bank or network) is not asked again.
 */

export type NameLookup =
  | { status: 'none' } // this country or method has no lookup, or the details are incomplete
  | { status: 'checking' }
  | { status: 'found'; name: string }
  | { status: 'not_found' } // 422: the provider could not resolve the account
  | { status: 'invalid'; message: string } // 400: the number is not valid
  | { status: 'unavailable' }; // 503, network error or anything else: not blocking

type Settled = Exclude<NameLookup, { status: 'none' } | { status: 'checking' }>;

const DEBOUNCE_MS = 500;

function lookupFor(country: Country, accountNumber: string, bankCode: string, network: string): (() => Promise<{ account_name: string }>) | null {
  if (country.code === 'NG' && country.paymentType === 'bank') {
    return accountNumber.length === 10 && bankCode ? () => banksApi.resolveAccountName(accountNumber, bankCode) : null;
  }
  if (country.code === 'GH' && country.paymentType === 'bank') {
    return accountNumber.length >= 10 && bankCode ? () => banksApi.resolveGhanaBankName(accountNumber, bankCode) : null;
  }
  if (country.code === 'GH' && country.paymentType === 'mobile_money') {
    const net = country.network || network;
    return accountNumber.length === 10 && net ? () => banksApi.resolveMomoName(accountNumber, net) : null;
  }
  return null;
}

function settle(err: unknown): Settled {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    if (status === 422) return { status: 'not_found' };
    if (status === 400) {
      const message = err.response?.data?.error?.message;
      return { status: 'invalid', message: typeof message === 'string' && message ? message : 'Check the account number.' };
    }
  }
  return { status: 'unavailable' };
}

export function useNameLookup(enabled: boolean, country: Country, accountNumber: string, bankCode: string, network: string): NameLookup {
  const ready = enabled && lookupFor(country, accountNumber, bankCode, network) !== null;
  const key = ready ? [country.code, country.paymentType, bankCode, country.network || network, accountNumber].join(':') : '';
  // Answers so far, by recipient details: the same number and bank (or network) is asked once.
  const [results, setResults] = useState<Record<string, Settled>>({});
  const known = key ? results[key] : undefined;

  useEffect(() => {
    if (!key || known) return;
    const lookup = lookupFor(country, accountNumber, bankCode, network);
    if (!lookup) return;
    // Typing on cancels the wait; an answer that arrives after the details changed is still
    // remembered for its own details.
    const timer = setTimeout(() => {
      lookup().then(
        (res) => {
          const name = res.account_name?.trim();
          return name ? ({ status: 'found', name } as const) : ({ status: 'not_found' } as const);
        },
        settle,
      ).then((result: Settled) => setResults((r) => ({ ...r, [key]: result })));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key, known, country, accountNumber, bankCode, network]);

  if (!key) return { status: 'none' };
  return known ?? { status: 'checking' };
}
