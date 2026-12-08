import { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import {
  Loader2,
  Clock,
  RefreshCw,
  AlertCircle,
  Search,
  ChevronDown,
} from 'lucide-react';
import * as payoutsApi from '@/api/payouts';
import * as banksApi from '@/api/banks';
import * as stablecoinApi from '@/api/stablecoin';
import * as marketsApi from '@/api/markets';
import { isLimitExceeded } from '@/api/limits';
import { payoutCountries } from '@/features/send/markets';
import { useNameLookup, type NameLookup } from '@/features/send/hooks/useNameLookup';
import axios from 'axios';
import { getErrorMessage } from '@/api/client';
import type { Payout, Bank, InitializePayoutRequest, DepositChain } from '@/types/payout';
import type { StablecoinBalance } from '@/types/stablecoin';
import { cn } from '@/lib/utils';
import { formatUsd, formatCurrency, formatSats, formatNumber, isValidAmountInput } from '@/lib/format';
import { formatStablecoin, isPositiveDecimal } from '@/lib/stablecoin';
import { DEPOSIT_ASSETS, DEPOSIT_CHAINS, chainCarries, defaultChainFor, depositChainLabel, depositPayoutAssets, type DepositAsset } from '@/lib/deposit-payout';

import {
  SUPPORTED_COUNTRIES,
  NETWORK_NAMES,
  isTerminalStatus,
  type Country,
} from '@/features/send/constants';
import {
  usePayoutDraft,
  type Step,
} from '@/features/send/hooks/usePayoutDraft';
import {
  formatTime,
  toPayoutAccountNumber,
  validatePayoutDetails,
} from '@/features/send/utils';
import { PayoutStatusDisplay, NoInvoiceDisplay } from '@/features/send/components/PayoutStatus';
import { StatusStepper } from '@/features/send/components/StatusStepper';
import { CopyButton } from '@/components/shared/CopyButton';
import { LimitExceededAlert } from '@/components/shared/LimitExceededAlert';
import { DepositPayment } from '@/features/send/components/DepositPayment';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

/** Whether the form asks for a typed recipient name: always where there is no name lookup, and
 * as a fallback when the lookup could not confirm one (the engine needs a name for a bank payout). */
function asksForName(country: Country, lookup: NameLookup): boolean {
  return country.requiresAccountName || lookup.status === 'not_found' || lookup.status === 'unavailable';
}

/**
 * True when the API refused a payout funded by a deposit because the platform has not switched it
 * on for this account (403 "... deposit are not enabled for this account").
 */
function isDepositNotEnabled(error: unknown): boolean {
  if (!axios.isAxiosError(error) || error.response?.status !== 403) return false;
  const message = (error.response.data as { error?: { message?: unknown } } | undefined)?.error?.message;
  return typeof message === 'string' && /not enabled|not available/i.test(message);
}

const DEPOSIT_NOT_ENABLED_MESSAGE =
  "Paying on-chain isn't switched on for your account yet. Pay with Bitcoin or a wallet balance instead, or contact BitSpenda support to turn it on.";

/** The recipient name sent with the payout and shown on the confirm step. */
function recipientNameFor(country: Country, lookup: NameLookup, typed: string): string {
  if (lookup.status === 'found') return lookup.name;
  return asksForName(country, lookup) ? typed.trim() : '';
}

export function CreatePayoutSheet({ open, onOpenChange, onSuccess }: Props) {
  // Draft management
  const { loadDraft, clearDraft, saveDraftIfChanged } = usePayoutDraft();

  // Core state
  const [step, setStep] = useState<Step>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // A refusal by the account's limits (422 LIMIT_EXCEEDED), shown with its own heading.
  const [limitError, setLimitError] = useState('');

  // Refs
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  });
  const prevOpenRef = useRef(false);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resultIdRef = useRef<string | null>(null);

  // Form state
  const [selectedCountry, setSelectedCountry] = useState<Country>(SUPPORTED_COUNTRIES[0]);
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  // The destinations this tenant can pay out to (its payout markets); null while loading.
  const [countries, setCountries] = useState<Country[] | null>(null);
  const [amount, setAmount] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [network, setNetwork] = useState('');

  // Paying from a stablecoin balance: 'USDT' or 'USDC'; empty pays over Lightning.
  const [fundingAsset, setFundingAsset] = useState('');
  const [stableBalances, setStableBalances] = useState<StablecoinBalance[]>([]);
  // Stablecoins are on for this account (the balances endpoint answered with wallets).
  const [stablecoinsOn, setStablecoinsOn] = useState(false);
  // Paying on-chain: the payout is funded by a USDT or USDC deposit to an address the API hands out.
  const [onChain, setOnChain] = useState(false);
  const [depositAsset, setDepositAsset] = useState<DepositAsset>('USDT');
  const [depositChain, setDepositChain] = useState<DepositChain>('TRON');
  // The API said paying on-chain is not switched on for this account (403).
  const [depositRefused, setDepositRefused] = useState(false);
  // The coins the platform lets this account pay on-chain with (deposit_payout_enabled on its balance).
  const [depositAssets, setDepositAssets] = useState<DepositAsset[]>([]);

  // Bank state (Nigeria only)
  const [banks, setBanks] = useState<Bank[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksError, setBanksError] = useState(false);
  const [banksNonce, setBanksNonce] = useState(0);
  const [bankSearch, setBankSearch] = useState('');
  const [bankDropdownOpen, setBankDropdownOpen] = useState(false);

  // Quote & Result
  const [quote, setQuote] = useState<Payout | null>(null);
  const [result, setResult] = useState<Payout | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [invoiceTimeLeft, setInvoiceTimeLeft] = useState<number | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  // Computed values
  const selectedBank = banks.find((b) => b.code === bankCode);
  // The account holder's name, looked up for Nigeria bank and Ghana mobile money recipients.
  const nameLookup = useNameLookup(open, selectedCountry, accountNumber, bankCode, network);
  // A typed name: always for countries without a lookup, and as a fallback when the lookup
  // could not confirm a name (the engine needs one for a bank payout).
  const askForName = asksForName(selectedCountry, nameLookup);
  const recipientName = recipientNameFor(selectedCountry, nameLookup, accountName);
  const filteredBanks = bankSearch
    ? banks.filter((b) => b.name.toLowerCase().includes(bankSearch.toLowerCase()))
    : banks;

  // Reset form to initial state
  const resetForm = () => {
    setStep('form');
    setError('');
    setLimitError('');
    setSelectedCountry(SUPPORTED_COUNTRIES[0]);
    setAmount('');
    setAccountNumber('');
    setAccountName('');
    setBankCode('');
    setNetwork(SUPPORTED_COUNTRIES[0].network || '');
    setFundingAsset('');
    setOnChain(false);
    setDepositAsset('USDT');
    setDepositChain('TRON');
    setQuote(null);
    setResult(null);
    setTimeLeft(null);
    setInvoiceTimeLeft(null);
  };

  // Load draft or reset when sheet opens
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      const draft = loadDraft();
      if (draft) {
        const country = SUPPORTED_COUNTRIES.find((c) => c.code === draft.countryCode) || SUPPORTED_COUNTRIES[0];
        setStep(draft.step);
        setSelectedCountry(country);
        setAmount(draft.amount);
        setAccountNumber(draft.accountNumber);
        setAccountName(draft.accountName);
        setBankCode(draft.bankCode);
        setNetwork(draft.network);
        setFundingAsset(draft.fundingAsset ?? '');
        setOnChain(draft.funding === 'deposit');
        setDepositAsset(draft.depositAsset ?? 'USDT');
        setDepositChain(draft.depositChain ?? 'TRON');
        setQuote(draft.quote);
        setError('');
        setLimitError('');

        if (draft.result?.id) {
          payoutsApi.getPayout(draft.result.id)
            .then((updated) => {
              setResult(updated);
              if (isTerminalStatus(updated.status)) clearDraft();
            })
            .catch(() => setResult(draft.result));
        } else {
          setResult(draft.result);
        }
      } else {
        resetForm();
      }
    }
    prevOpenRef.current = open;
  }, [open, loadDraft, clearDraft]);

  // Save draft when state changes
  useEffect(() => {
    if (step === 'form' && !amount && !accountNumber) return;
    if (result && isTerminalStatus(result.status)) {
      clearDraft();
      return;
    }

    const draftKey = `${step}-${selectedCountry.code}-${amount}-${accountNumber}-${fundingAsset}-${onChain ? `${depositAsset}:${depositChain}` : ''}-${result?.id || ''}-${result?.status || ''}`;
    saveDraftIfChanged({
      step,
      countryCode: selectedCountry.code,
      amount,
      accountNumber,
      accountName,
      bankCode,
      network,
      fundingAsset,
      funding: onChain ? 'deposit' : undefined,
      depositAsset,
      depositChain,
      quote,
      result,
    }, draftKey);
  }, [step, selectedCountry.code, amount, accountNumber, accountName, bankCode, network, fundingAsset, onChain, depositAsset, depositChain, quote, result, clearDraft, saveDraftIfChanged]);

  // The countries offered come from the tenant's payout markets. If the list can't be loaded
  // (an older API without it), every built-in country is offered and the API checks the quote.
  useEffect(() => {
    if (!open) return;
    let active = true;
    marketsApi.getPayoutMarkets().then(
      (markets) => active && setCountries(payoutCountries(markets)),
      () => active && setCountries(SUPPORTED_COUNTRIES),
    );
    return () => {
      active = false;
    };
  }, [open]);

  // A selected (or restored) country the tenant can't pay out to falls back to the first one offered.
  useEffect(() => {
    if (!countries || countries.length === 0 || step !== 'form') return;
    const current = countries.find((c) => c.code === selectedCountry.code);
    if (current) {
      if (current !== selectedCountry) setSelectedCountry(current);
      return;
    }
    setSelectedCountry(countries[0]);
    setNetwork(countries[0].network || '');
    setBankCode('');
  }, [countries, selectedCountry, step]);

  // The stablecoin wallets a payout can be paid from: those the platform allows payouts from
  // (a balance without the flag is not allowed). Any failure (stablecoins not enabled answers 403)
  // just leaves Lightning as the only way to pay.
  useEffect(() => {
    if (!open) return;
    let active = true;
    stablecoinApi.getStablecoinBalances().then(
      (balances) => {
        if (!active) return;
        const payable = balances.filter((b) => b.payout_enabled === true);
        setStableBalances(payable);
        setStablecoinsOn(balances.length > 0);
        const onChainAssets = depositPayoutAssets(balances);
        setDepositAssets(onChainAssets);
        // Paying on-chain needs a coin it is switched on for; a restored draft without one falls back to Bitcoin.
        if (onChainAssets.length === 0) setOnChain(false);
        else {
          // A coin that is not switched on moves to one that is, and the network with it.
          setDepositAsset((asset) => (onChainAssets.includes(asset) ? asset : onChainAssets[0]));
          setDepositChain((chain) => (onChainAssets.some((a) => chainCarries(chain, a)) ? chain : defaultChainFor(onChainAssets[0])));
        }
        // A restored draft may name a wallet that is no longer allowed: fall back to Bitcoin.
        setFundingAsset((asset) => (asset && !payable.some((b) => b.asset === asset) ? '' : asset));
      },
      () => {
        if (!active) return;
        setStableBalances([]);
        setStablecoinsOn(false);
        setDepositAssets([]);
        setFundingAsset('');
        setOnChain(false);
      },
    );
    return () => {
      active = false;
    };
  }, [open]);

  // Load banks when Nigeria is selected
  useEffect(() => {
    if (selectedCountry.code !== 'NG') return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setBanksLoading(true);
      setBanksError(false);
    });
    banksApi.getBanks('ng')
      .then((list) => active && setBanks(list))
      .catch(() => active && setBanksError(true))
      .finally(() => active && setBanksLoading(false));
    return () => {
      active = false;
    };
  }, [selectedCountry.code, banksNonce]);

  // Quote expiry timer
  useEffect(() => {
    if (step !== 'confirm' || !quote?.expires_at) return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((new Date(quote.expires_at!).getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [step, quote?.expires_at]);

  // Invoice expiry timer
  useEffect(() => {
    if (step !== 'receipt' || !result?.expires_at) return;
    if (isTerminalStatus(result.status)) {
      setInvoiceTimeLeft(null);
      return;
    }

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((new Date(result.expires_at!).getTime() - Date.now()) / 1000));
      setInvoiceTimeLeft(remaining);
      if (remaining <= 0 && result.status === 'awaiting_payment') {
        clearInterval(interval);
        // The browser clock can be off, and a payment may land at the last second:
        // ask the server for the real status instead of assuming it expired.
        payoutsApi.getPayout(result.id).then(
          (updated) => {
            const status = updated.status === 'awaiting_payment' ? 'expired' : updated.status;
            setResult({ ...updated, status });
            if (isTerminalStatus(status)) clearDraft();
            if (status === 'completed') onSuccessRef.current();
          },
          () => {
            setResult((prev) => (prev ? { ...prev, status: 'expired' } : null));
            clearDraft();
          },
        );
      }
    };

    const interval = setInterval(updateTimer, 1000);
    updateTimer();
    return () => clearInterval(interval);
  }, [step, result?.id, result?.expires_at, result?.status, clearDraft]);

  // Poll for payment status updates
  useEffect(() => {
    // Polling runs while the sheet is open; reopening the sheet restarts it.
    if (!open || step !== 'receipt' || !result?.id) return;

    resultIdRef.current = result.id;

    if (isTerminalStatus(result.status)) {
      setIsPolling(false);
      return;
    }

    setIsPolling(true);

    const pollStatus = async () => {
      const currentId = resultIdRef.current;
      if (!currentId) return;

      try {
        const updated = await payoutsApi.getPayout(currentId);
        setResult(updated);

        if (isTerminalStatus(updated.status)) {
          setIsPolling(false);
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }
          clearDraft();
          if (updated.status === 'completed') onSuccessRef.current();
        }
      } catch {
        // Silently handle polling errors - will retry on next interval
      }
    };

    pollingRef.current = setInterval(pollStatus, 3000);
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [open, step, result?.id, result?.status, clearDraft]);

  // Handlers
  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
      setIsPolling(false);
    }
    onOpenChange(newOpen);
  };

  const handleCancelPayment = () => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    setIsPolling(false);
    clearDraft();
    onOpenChange(false);
  };

  // Cancel before anything is sent (the details or the quote): nothing to undo on the API, the
  // quote just lapses. The draft is dropped so the sheet opens empty next time; closing with the
  // X keeps it.
  const handleCancel = () => {
    clearDraft();
    resetForm();
    handleOpenChange(false);
  };

  const handleSelectCountry = (country: Country) => {
    setSelectedCountry(country);
    setCountryDropdownOpen(false);
    setAmount('');
    setAccountNumber('');
    setAccountName('');
    setBankCode('');
    setNetwork(country.network || '');
    setError('');
  };

  // The recipient as entered. It goes with the quote too, so the payout is listed with the
  // recipient's name before it is confirmed.
  const beneficiary = (): InitializePayoutRequest['beneficiary'] => ({
    type: selectedCountry.paymentType,
    account_number: toPayoutAccountNumber(selectedCountry, accountNumber),
    account_name: selectedCountry.requiresAccountName ? accountName : recipientName || undefined,
    bank_code: selectedCountry.code === 'NG' ? bankCode : undefined,
    country: selectedCountry.code,
    network: selectedCountry.paymentType === 'mobile_money' ? (selectedCountry.network || network) : undefined,
  });

  const handleGetQuote = async () => {
    const validationError = validatePayoutDetails(amount, accountNumber, accountName, bankCode, network, selectedCountry);
    if (validationError) {
      setError(validationError);
      return;
    }
    // The name lookup could not confirm the account holder: the typed name stands in for it.
    if (askForName && !selectedCountry.requiresAccountName && !accountName.trim()) {
      setError("Enter the recipient's name as registered on the account");
      return;
    }

    setLoading(true);
    setError('');
    setLimitError('');

    try {
      const quoteResult = await payoutsApi.createQuote(
        onChain
          ? {
              from_asset: depositAsset,
              to_currency: selectedCountry.currency,
              country: selectedCountry.code,
              source: 'onchain',
              chain: depositChain,
              settlement_amount: amount,
              settlement_currency: selectedCountry.currency,
              funding: 'deposit',
              beneficiary: beneficiary(),
            }
          : fundingAsset
          ? {
              from_asset: fundingAsset,
              to_currency: selectedCountry.currency,
              country: selectedCountry.code,
              source: 'offchain',
              settlement_amount: amount,
              settlement_currency: selectedCountry.currency,
              funding: 'balance',
              beneficiary: beneficiary(),
            }
          : {
              from_asset: 'BTC',
              to_currency: selectedCountry.currency,
              country: selectedCountry.code,
              source: 'onchain',
              chain: 'lightning',
              settlement_amount: amount,
              settlement_currency: selectedCountry.currency,
              beneficiary: beneficiary(),
            },
      );
      setTimeLeft(null);
      setQuote(quoteResult);
      setStep('confirm');
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  };

  // The API's refusal, in the flow: limits get their own notice with the API's message; paying
  // on-chain not being switched on for the account is explained and the option is turned off.
  const showError = (err: unknown) => {
    if (isLimitExceeded(err)) {
      setLimitError(getErrorMessage(err));
    } else if (onChain && isDepositNotEnabled(err)) {
      setDepositRefused(true);
      setOnChain(false);
      setStep('form');
      setError(DEPOSIT_NOT_ENABLED_MESSAGE);
    } else {
      setError(getErrorMessage(err));
    }
  };

  const handleConfirm = async () => {
    // An expired quote is refreshed from the confirm step instead (Get new quote).
    if (!quote || timeLeft === 0) return;

    setLoading(true);
    setError('');
    setLimitError('');

    try {
      // A deposit-funded quote is initialized like a Lightning one; the API answers with the deposit address.
      const pay = fundingAsset && !onChain ? payoutsApi.payFromBalance : payoutsApi.initializePayout;
      const payoutResult = await pay(quote.quote_id, { beneficiary: beneficiary() });
      setResult(payoutResult);
      setStep('receipt');
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  };

  // After an expired or failed on-chain payout: back to the form with the same details, for a new quote.
  const handleStartAgain = () => {
    clearDraft();
    setResult(null);
    setQuote(null);
    setError('');
    setLimitError('');
    setTimeLeft(null);
    setInvoiceTimeLeft(null);
    setStep('form');
  };

  const handleSelectFunding = (choice: { asset: string; onChain: boolean }) => {
    setFundingAsset(choice.onChain ? '' : choice.asset);
    setOnChain(choice.onChain);
    setError('');
  };

  const handleSelectDepositAsset = (asset: DepositAsset) => {
    setDepositAsset(asset);
    if (!chainCarries(depositChain, asset)) setDepositChain(defaultChainFor(asset));
  };

  const handleBack = () => {
    setError('');
    setLimitError('');
    setTimeLeft(null);
    setStep('form');
  };

  const handleTryAgain = () => {
    clearDraft();
    resetForm();
  };

  const handleDone = () => {
    onSuccess();
    handleOpenChange(false);
  };

  // The payout is paid by an on-chain deposit: its receipt is the deposit address and status.
  const isDepositResult = result?.funding === 'deposit' || (onChain && !!result);

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="overflow-y-auto" preventClose>
        <SheetHeader>
          <SheetTitle>
            {step === 'form' && 'Send Money'}
            {step === 'confirm' && 'Confirm Payout'}
            {step === 'receipt' && (isDepositResult && result?.status === 'awaiting_deposit' ? 'Pay on-chain' : 'Receipt')}
          </SheetTitle>
          <SheetDescription>
            {step === 'form' && 'Send money to bank accounts or mobile wallets'}
            {step === 'confirm' && timeLeft !== null && timeLeft > 0 && (
              <span className={cn('flex items-center gap-1', timeLeft < 60 && 'text-negative')}>
                <Clock className="h-3 w-3" />
                Expires in {formatTime(timeLeft)}
              </span>
            )}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-4">
          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
          {limitError && <LimitExceededAlert message={limitError} />}

          {/* Form Step */}
          {step === 'form' && countries === null && (
            <div className="flex justify-center py-8" role="status" aria-label="Loading destinations">
              <LoadingSpinner />
            </div>
          )}
          {step === 'form' && countries?.length === 0 && (
            <div className="rounded-lg border p-4 text-sm">
              <p className="font-medium">No payout destinations yet</p>
              <p className="mt-1 text-muted-foreground">
                Your account can't pay out to a bank or mobile money in any country yet. Contact BitSpenda support to add the countries you need.
              </p>
            </div>
          )}
          {step === 'form' && !!countries?.length && (
            <FormStep
              countries={countries}
              selectedCountry={selectedCountry}
              countryDropdownOpen={countryDropdownOpen}
              setCountryDropdownOpen={setCountryDropdownOpen}
              handleSelectCountry={handleSelectCountry}
              amount={amount}
              setAmount={setAmount}
              accountNumber={accountNumber}
              setAccountNumber={setAccountNumber}
              accountName={accountName}
              setAccountName={setAccountName}
              bankCode={bankCode}
              setBankCode={setBankCode}
              network={network}
              setNetwork={setNetwork}
              fundingAsset={fundingAsset}
              onChain={onChain}
              onSelectFunding={handleSelectFunding}
              stablecoinsOn={stablecoinsOn}
              depositRefused={depositRefused}
              depositAssets={depositAssets}
              depositAsset={depositAsset}
              onSelectDepositAsset={handleSelectDepositAsset}
              depositChain={depositChain}
              setDepositChain={setDepositChain}
              stableBalances={stableBalances}
              banksLoading={banksLoading}
              banksError={banksError}
              retryBanks={() => setBanksNonce((n) => n + 1)}
              selectedBank={selectedBank}
              filteredBanks={filteredBanks}
              bankSearch={bankSearch}
              setBankSearch={setBankSearch}
              bankDropdownOpen={bankDropdownOpen}
              nameLookup={nameLookup}
              setBankDropdownOpen={setBankDropdownOpen}
              loading={loading}
              handleGetQuote={handleGetQuote}
              handleCancel={handleCancel}
            />
          )}

          {/* Confirm Step */}
          {step === 'confirm' && quote && (
            <ConfirmStep
              quote={quote}
              selectedCountry={selectedCountry}
              accountNumber={accountNumber}
              accountName={accountName}
              nameLookup={nameLookup}
              selectedBank={selectedBank}
              network={network}
              fundingAsset={fundingAsset}
              fundingAvailable={stableBalances.find((b) => b.asset === fundingAsset)?.available}
              deposit={onChain ? { asset: depositAsset, chain: depositChain } : null}
              loading={loading}
              timeLeft={timeLeft}
              handleBack={handleBack}
              handleConfirm={handleConfirm}
              handleRefreshQuote={handleGetQuote}
              handleCancel={handleCancel}
            />
          )}

          {/* Receipt Step */}
          {step === 'receipt' && result && isDepositResult && (
            <DepositPayment
              result={result}
              asset={depositAsset}
              currencySymbol={selectedCountry.currencySymbol}
              accountNumber={accountNumber}
              isPolling={isPolling}
              onStartAgain={handleStartAgain}
              onDone={handleDone}
              onCancel={handleCancelPayment}
            />
          )}
          {step === 'receipt' && result && !isDepositResult && (
            <ReceiptStep
              result={result}
              selectedCountry={selectedCountry}
              accountNumber={accountNumber}
              selectedBank={selectedBank}
              fromBalance={!!fundingAsset}
              invoiceTimeLeft={invoiceTimeLeft}
              isPolling={isPolling}
              handleCancelPayment={handleCancelPayment}
              handleTryAgain={handleTryAgain}
              handleDone={handleDone}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// Sub-components for each step
interface FormStepProps {
  nameLookup: NameLookup;
  countries: Country[];
  selectedCountry: Country;
  countryDropdownOpen: boolean;
  setCountryDropdownOpen: (open: boolean) => void;
  handleSelectCountry: (country: Country) => void;
  amount: string;
  setAmount: (amount: string) => void;
  accountNumber: string;
  setAccountNumber: (value: string) => void;
  accountName: string;
  setAccountName: (value: string) => void;
  bankCode: string;
  setBankCode: (code: string) => void;
  network: string;
  setNetwork: (network: string) => void;
  fundingAsset: string;
  onChain: boolean;
  onSelectFunding: (choice: { asset: string; onChain: boolean }) => void;
  /** Stablecoins are on for the account: paying on-chain is offered. */
  stablecoinsOn: boolean;
  /** The API refused paying on-chain for this account; the option stays visible but off. */
  depositRefused: boolean;
  /** The coins paying on-chain is switched on for; the option is offered only when there is one. */
  depositAssets: DepositAsset[];
  depositAsset: DepositAsset;
  onSelectDepositAsset: (asset: DepositAsset) => void;
  depositChain: DepositChain;
  setDepositChain: (chain: DepositChain) => void;
  stableBalances: StablecoinBalance[];
  banksLoading: boolean;
  banksError: boolean;
  retryBanks: () => void;
  selectedBank: Bank | undefined;
  filteredBanks: Bank[];
  bankSearch: string;
  setBankSearch: (search: string) => void;
  bankDropdownOpen: boolean;
  setBankDropdownOpen: (open: boolean) => void;
  loading: boolean;
  handleGetQuote: () => void;
  handleCancel: () => void;
}

function FormStep({
  nameLookup,
  countries,
  selectedCountry,
  countryDropdownOpen,
  setCountryDropdownOpen,
  handleSelectCountry,
  amount,
  setAmount,
  accountNumber,
  setAccountNumber,
  accountName,
  setAccountName,
  bankCode,
  setBankCode,
  network,
  setNetwork,
  fundingAsset,
  onChain,
  onSelectFunding,
  stablecoinsOn,
  depositRefused,
  depositAssets,
  depositAsset,
  onSelectDepositAsset,
  depositChain,
  setDepositChain,
  stableBalances,
  banksLoading,
  banksError,
  retryBanks,
  selectedBank,
  filteredBanks,
  bankSearch,
  setBankSearch,
  bankDropdownOpen,
  setBankDropdownOpen,
  loading,
  handleGetQuote,
  handleCancel,
}: FormStepProps) {
  const askForName = asksForName(selectedCountry, nameLookup);
  return (
    <div className="space-y-4">
      {/* Pay from: which wallet funds the payout, or an on-chain deposit. Shown once stablecoins are on. */}
      {(stableBalances.length > 0 || stablecoinsOn) && (
        <div className="space-y-2">
          <span className="text-sm font-medium" id="payout-funding-label">Pay from</span>
          <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-labelledby="payout-funding-label">
            {[
              { key: 'btc', asset: '', onChain: false, title: 'Bitcoin', detail: 'Pay a Lightning invoice', disabled: false },
              ...stableBalances.map((b) => ({ key: b.asset, asset: b.asset, onChain: false, title: `${b.asset} wallet`, detail: `Available: ${formatStablecoin(b.available, b.asset)}`, disabled: !isPositiveDecimal(b.available) })),
              ...(stablecoinsOn && depositAssets.length > 0
                ? [{ key: 'onchain', asset: '', onChain: true, title: 'Pay on-chain', detail: depositRefused ? 'Not enabled for your account' : `${depositAssets.join(' or ')} from any wallet`, disabled: depositRefused }]
                : []),
            ].map((option) => {
              const checked = option.onChain ? onChain : !onChain && fundingAsset === option.asset;
              return (
                <button
                  key={option.key}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  disabled={option.disabled}
                  onClick={() => onSelectFunding({ asset: option.asset, onChain: option.onChain })}
                  className={cn(
                    'flex items-center gap-2 p-3 border rounded-lg text-left transition-colors hover:border-primary/50 disabled:pointer-events-none disabled:opacity-50',
                    checked ? 'border-primary bg-brand-subtle' : 'border-input'
                  )}
                >
                  <div className={cn(
                    'w-4 h-4 rounded-full border-2 flex items-center justify-center',
                    checked ? 'border-primary' : 'border-muted-foreground'
                  )}>
                    {checked && <div className="w-2 h-2 rounded-full bg-primary" />}
                  </div>
                  <span className="font-medium text-sm">{option.title}</span>
                  <span className="num ml-auto text-xs text-muted-foreground">{option.detail}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Paying on-chain: the coin and the network the deposit is sent on. */}
      {onChain && (
        <div className="space-y-4 rounded-lg border border-input p-3">
          <OptionGroup
            id="payout-deposit-asset"
            label="Coin to send"
            options={DEPOSIT_ASSETS.map((a) => ({ value: a, label: a, disabled: !depositAssets.includes(a) }))}
            value={depositAsset}
            onChange={(v) => onSelectDepositAsset(v as DepositAsset)}
          />
          <OptionGroup
            id="payout-deposit-network"
            label="Deposit network"
            options={DEPOSIT_CHAINS.map((c) => ({ value: c.value, label: c.label, disabled: !chainCarries(c.value, depositAsset) }))}
            value={depositChain}
            onChange={(v) => setDepositChain(v as DepositChain)}
          />
          <p className="text-xs text-muted-foreground">
            {depositAsset === 'USDC' && 'USDC is sent on BSC only. '}
            You'll get a deposit address after you confirm. The payout goes out once your deposit arrives.
          </p>
        </div>
      )}

      {/* Country Dropdown */}
      <div className="space-y-2">
        <Label htmlFor="payout-destination">Destination</Label>
        <div className="relative">
          <button
            id="payout-destination"
            type="button"
            aria-haspopup="listbox"
            aria-expanded={countryDropdownOpen}
            onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
            className="flex items-center justify-between w-full h-10 px-3 text-sm border border-input rounded-md bg-card hover:bg-muted/50"
          >
            <span className="flex items-center gap-2">
              <span>{selectedCountry.flag}</span>
              <span>{selectedCountry.name}</span>
              <span className="text-muted-foreground">({selectedCountry.currency})</span>
            </span>
            <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', countryDropdownOpen && 'rotate-180')} />
          </button>

          {countryDropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setCountryDropdownOpen(false)} />
              <div className="absolute z-50 w-full mt-1 bg-popover border rounded-md shadow-overlay">
                {countries.map((country) => (
                  <button
                    key={country.code}
                    type="button"
                    onClick={() => handleSelectCountry(country)}
                    className={cn(
                      'flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-muted transition-colors',
                      country.code === selectedCountry.code && 'bg-muted'
                    )}
                  >
                    <span>{country.flag}</span>
                    <span>{country.name}</span>
                    <span className="text-muted-foreground">({country.currency})</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {country.paymentType === 'bank' ? 'Bank' : 'Mobile'}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Amount */}
      <div className="space-y-2">
        <Label htmlFor="payout-amount">Amount ({selectedCountry.currency})</Label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            {selectedCountry.currencySymbol}
          </span>
          <Input
            id="payout-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={amount}
            onChange={(e) => {
              if (isValidAmountInput(e.target.value)) setAmount(e.target.value);
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            className={selectedCountry.currencySymbol.length > 1 ? 'pl-14' : 'pl-10'}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Min {formatCurrency(selectedCountry.minAmount, selectedCountry.currency)} · Max {formatCurrency(selectedCountry.maxAmount, selectedCountry.currency)}
        </p>
      </div>

      {/* Bank selector (Nigeria only) */}
      {selectedCountry.code === 'NG' && (
        <div className="space-y-2">
          <Label htmlFor="payout-bank">Bank</Label>
          {banksError ? (
            <div role="alert" className="flex h-10 items-center justify-between rounded-md border border-negative/25 bg-negative-subtle px-3 text-sm text-negative-subtle-foreground">
              Couldn't load banks.
              <Button type="button" variant="ghost" size="sm" onClick={retryBanks}>Retry</Button>
            </div>
          ) : banksLoading ? (
            <div className="flex items-center justify-center h-10 border rounded-md bg-muted">
              <LoadingSpinner size="sm" />
              <span className="ml-2 text-sm text-muted-foreground">Loading banks...</span>
            </div>
          ) : (
            <div className="relative">
              <button
                id="payout-bank"
                type="button"
                aria-haspopup="listbox"
                aria-expanded={bankDropdownOpen}
                onClick={() => setBankDropdownOpen(!bankDropdownOpen)}
                className="flex items-center justify-between w-full h-10 px-3 text-sm border border-input rounded-md bg-card"
              >
                <span className={selectedBank ? '' : 'text-muted-foreground'}>
                  {selectedBank?.name || 'Select bank...'}
                </span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>

              {bankDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setBankDropdownOpen(false)} />
                  <div className="absolute z-50 w-full mt-1 bg-popover border rounded-md shadow-overlay max-h-56 overflow-hidden">
                    <div className="p-2 border-b">
                      <div className="relative">
                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          value={bankSearch}
                          onChange={(e) => setBankSearch(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                          placeholder="Search banks..."
                          aria-label="Search banks"
                          className="pl-8"
                          autoFocus
                        />
                      </div>
                    </div>
                    <div className="overflow-y-auto max-h-40">
                      {filteredBanks.map((bank) => (
                        <button
                          key={bank.code}
                          type="button"
                          onClick={() => {
                            setBankCode(bank.code);
                            setBankDropdownOpen(false);
                            setBankSearch('');
                          }}
                          className={cn(
                            'w-full px-3 py-2 text-left text-sm hover:bg-muted transition-colors',
                            bank.code === bankCode && 'bg-muted font-medium'
                          )}
                        >
                          {bank.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Network selector */}
      {selectedCountry.networks && (
        <div className="space-y-2">
          <span className="text-sm font-medium" id="payout-network-label">Network</span>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="payout-network-label">
            {selectedCountry.networks.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={network === n}
                onClick={() => setNetwork(n)}
                className={cn(
                  'flex items-center gap-2 p-3 border rounded-lg text-left transition-colors hover:border-primary/50',
                  network === n ? 'border-primary bg-brand-subtle' : 'border-input'
                )}
              >
                <div className={cn(
                  'w-4 h-4 rounded-full border-2 flex items-center justify-center',
                  network === n ? 'border-primary' : 'border-muted-foreground'
                )}>
                  {network === n && <div className="w-2 h-2 rounded-full bg-primary" />}
                </div>
                <span className="font-medium text-sm">{NETWORK_NAMES[n] || n.toUpperCase()}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Account/Phone Number */}
      <div className="space-y-2">
        <Label htmlFor="payout-account">{selectedCountry.paymentType === 'bank' ? 'Account Number' : 'Phone Number'}</Label>
        <Input
          id="payout-account"
          inputMode="numeric"
          autoComplete="off"
          type="text"
          placeholder={selectedCountry.placeholder || `Enter ${selectedCountry.accountNumberLength} digits`}
          value={accountNumber}
          onChange={(e) => {
            const value = e.target.value.replace(/\D/g, '');
            if (value.length <= selectedCountry.accountNumberLength) {
              setAccountNumber(value);
            }
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          maxLength={selectedCountry.accountNumberLength}
          aria-describedby={nameLookup.status !== 'none' ? 'payout-account-name' : undefined}
        />
        <NameLookupStatus lookup={nameLookup} />
      </div>

      {/* Account Name */}
      {askForName && (
        <div className="space-y-2">
          <Label htmlFor="payout-name">Recipient Name</Label>
          <Input
            id="payout-name"
            type="text"
            placeholder={selectedCountry.requiresTwoPartName ? 'Enter first and last name' : 'Enter recipient name'}
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          />
          {selectedCountry.requiresTwoPartName && (
            <p className="text-xs text-muted-foreground">
              Enter name as registered on the mobile money account
            </p>
          )}
        </div>
      )}

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={handleCancel} disabled={loading} className="flex-1">
          Cancel
        </Button>
        <Button type="button" onClick={handleGetQuote} disabled={loading} className="flex-1">
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Getting Quote...
            </>
          ) : (
            'Get Quote'
          )}
        </Button>
      </div>
    </div>
  );
}

/** A row of radio buttons (coin, network), styled like the other choices on the form. */
function OptionGroup({ id, label, options, value, onChange }: {
  id: string;
  label: string;
  options: { value: string; label: string; disabled?: boolean }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <span className="text-sm font-medium" id={`${id}-label`}>{label}</span>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby={`${id}-label`}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex items-center gap-2 p-3 border rounded-lg text-left transition-colors hover:border-primary/50 disabled:pointer-events-none disabled:opacity-50',
              value === option.value ? 'border-primary bg-brand-subtle' : 'border-input'
            )}
          >
            <div className={cn(
              'w-4 h-4 shrink-0 rounded-full border-2 flex items-center justify-center',
              value === option.value ? 'border-primary' : 'border-muted-foreground'
            )}>
              {value === option.value && <div className="w-2 h-2 rounded-full bg-primary" />}
            </div>
            <span className="font-medium text-sm">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The looked-up account holder's name (or why there is none), under the account number. */
function NameLookupStatus({ lookup }: { lookup: NameLookup }) {
  if (lookup.status === 'none') return null;
  return (
    <p id="payout-account-name" aria-live="polite" className="flex items-center gap-1.5 text-xs">
      {lookup.status === 'checking' && (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
          Checking the account name…
        </span>
      )}
      {lookup.status === 'found' && <span className="font-medium text-positive">{lookup.name}</span>}
      {lookup.status === 'not_found' && <span className="text-negative">We couldn't confirm the name for this account. Check the number.</span>}
      {lookup.status === 'invalid' && <span className="text-negative">{lookup.message}</span>}
      {lookup.status === 'unavailable' && <span className="text-muted-foreground">Name check unavailable. You can still continue.</span>}
    </p>
  );
}

interface ConfirmStepProps {
  handleCancel: () => void;
  quote: Payout;
  selectedCountry: Country;
  accountNumber: string;
  accountName: string;
  nameLookup: NameLookup;
  selectedBank: Bank | undefined;
  network: string;
  fundingAsset: string;
  fundingAvailable: string | undefined;
  /** Paying on-chain: the coin and network chosen on the form. */
  deposit: { asset: DepositAsset; chain: DepositChain } | null;
  loading: boolean;
  timeLeft: number | null;
  handleBack: () => void;
  handleConfirm: () => void;
  /** Gets a fresh quote for the same details, staying on this step. */
  handleRefreshQuote: () => void;
}

function ConfirmStep({
  handleCancel,
  quote,
  selectedCountry,
  accountNumber,
  accountName,
  nameLookup,
  selectedBank,
  network,
  fundingAsset,
  fundingAvailable,
  deposit,
  loading,
  timeLeft,
  handleBack,
  handleConfirm,
  handleRefreshQuote,
}: ConfirmStepProps) {
  const recipientName = recipientNameFor(selectedCountry, nameLookup, accountName);
  const expired = timeLeft === 0;
  return (
    <div className="space-y-4">
      {expired && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-border bg-muted/50 p-3 text-sm text-muted-foreground">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>This quote has expired because rates move. Get a new quote to see the current amount before you pay.</span>
        </div>
      )}
      <div className="text-center p-4 bg-muted/50 rounded-lg">
        <div className="text-2xl font-bold">
          {formatCurrency(quote.settlement_amount, selectedCountry.currency)}
        </div>
        <div className="text-sm text-muted-foreground mt-1">
          {selectedCountry.name} ({selectedCountry.currency})
        </div>
      </div>

      {deposit ? (
        <DepositQuoteDetails quote={quote} asset={deposit.asset} chain={deposit.chain} currency={selectedCountry.currency} />
      ) : (
      <div className="space-y-3">
        <Row label="Amount" value={formatUsd(quote.usd_amount ?? quote.amount)} />
        <Row label="Fee" value={formatUsd(quote.fees)} />
        {quote.total_amount && <Row label="Total" value={formatUsd(quote.total_amount)} bold />}
        {fundingAsset && <Row label="Paid from" value={`${fundingAsset} wallet`} />}
        {fundingAsset && fundingAvailable && <Row label="Available" value={formatStablecoin(fundingAvailable, fundingAsset)} />}
        {quote.exchange_rate?.rate && (
          <Row label="Exchange Rate" value={`1 USD = ${formatNumber(quote.exchange_rate.rate, 2)} ${selectedCountry.currency}`} />
        )}
      </div>
      )}

      <hr className="border-border" />

      <div className="space-y-3">
        <h4 className="text-sm font-medium">Recipient Details</h4>
        <Row label={selectedCountry.paymentType === 'bank' ? 'Account' : 'Phone'} value={accountNumber} />
        {selectedCountry.requiresAccountName && <Row label="Name" value={accountName} />}
        {!selectedCountry.requiresAccountName && nameLookup.status !== 'none' && (
          <Row label="Name" value={recipientName || (nameLookup.status === 'checking' ? 'Checking…' : nameLookup.status === 'unavailable' ? 'Name check unavailable' : 'Not confirmed')} />
        )}
        {selectedBank && <Row label="Bank" value={selectedBank.name} />}
        {selectedCountry.paymentType === 'mobile_money' && (
          <Row label="Network" value={NETWORK_NAMES[selectedCountry.network || network] || network} />
        )}
      </div>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={handleBack} disabled={loading} className="flex-1">
          Back
        </Button>
        <Button type="button" onClick={expired ? handleRefreshQuote : handleConfirm} disabled={loading} className="flex-1">
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {expired ? 'Getting quote...' : 'Processing...'}
            </>
          ) : expired ? (
            <>
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
              Get new quote
            </>
          ) : deposit ? (
            'Get deposit address'
          ) : fundingAsset ? (
            'Pay from balance'
          ) : (
            'Generate Invoice'
          )}
        </Button>
      </div>
      <div className="text-center">
        <Button type="button" variant="ghost" size="sm" onClick={handleCancel} disabled={loading} className="text-muted-foreground">
          Cancel payout
        </Button>
      </div>
    </div>
  );
}

/**
 * The terms of a quote paid by an on-chain deposit. The amount to send is shown exactly as the API
 * returned it (to the coin's 6 decimals) and can be copied: it is what must arrive.
 */
function DepositQuoteDetails({ quote, asset, chain, currency }: { quote: Payout; asset: string; chain: DepositChain; currency: string }) {
  const amountToSend = quote.amount_to_send ?? quote.total_amount ?? quote.amount;
  const rate = quote.customer_rate
    ? `1 ${asset} = ${formatNumber(quote.customer_rate, 2)} ${currency}`
    : quote.exchange_rate?.rate
      ? `1 USD = ${formatNumber(quote.exchange_rate.rate, 2)} ${currency}`
      : null;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">Amount to send</span>
        <span className="flex items-center gap-1">
          <span className="num font-mono font-semibold" data-testid="quote-amount-to-send">{amountToSend}</span>
          <span className="font-medium">{asset}</span>
          <CopyButton value={amountToSend} label="Amount to send" />
        </span>
      </div>
      <Row label="Fee" value={formatStablecoin(quote.fees, asset)} />
      {rate && <Row label="Rate" value={rate} />}
      <Row label="Network" value={depositChainLabel(chain)} />
      <p className="text-xs text-muted-foreground">
        The fee is included in the amount to send. Send exactly this amount; network fees from your wallet come on top.
      </p>
    </div>
  );
}

interface ReceiptStepProps {
  result: Payout;
  selectedCountry: Country;
  accountNumber: string;
  selectedBank: Bank | undefined;
  /** Paid from a stablecoin balance: there is no Lightning invoice to show or wait for. */
  fromBalance: boolean;
  invoiceTimeLeft: number | null;
  isPolling: boolean;
  handleCancelPayment: () => void;
  handleTryAgain: () => void;
  handleDone: () => void;
}

function ReceiptStep({
  result,
  selectedCountry,
  accountNumber,
  selectedBank,
  fromBalance,
  invoiceTimeLeft,
  isPolling,
  handleCancelPayment,
  handleTryAgain,
  handleDone,
}: ReceiptStepProps) {
  const showTryAgain = ['failed', 'expired', 'cancelled'].includes(result.status) ||
    (!fromBalance && !result.customer_invoice && !['completed', 'processing', 'awaiting_payment'].includes(result.status));
  const hasStatusDisplay = ['completed', 'failed', 'processing', 'expired'].includes(result.status);

  return (
    <div className="space-y-4">
      {!fromBalance && <StatusStepper status={result.status} hasInvoice={!!result.customer_invoice} />}

      {/* Status displays. A payout paid from a balance is in progress until it completes or fails. */}
      {(hasStatusDisplay || fromBalance) && (
        <PayoutStatusDisplay
          status={hasStatusDisplay ? result.status : 'processing'}
          result={result}
          currencySymbol={selectedCountry.currencySymbol}
          accountNumber={accountNumber}
        />
      )}

      {/* Awaiting Payment - Show QR */}
      {result.status === 'awaiting_payment' && result.customer_invoice && (
        <>
          <div className="text-center">
            <h3 className="text-lg font-semibold">Pay Lightning Invoice</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Scan or copy the invoice to complete payment
            </p>
            {invoiceTimeLeft !== null && invoiceTimeLeft > 0 && (
              <div className={cn(
                'mt-2 inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium',
                invoiceTimeLeft < 60 ? 'bg-negative-subtle text-negative-subtle-foreground' : 'bg-warning-subtle text-warning-subtle-foreground'
              )}>
                <Clock className="h-3.5 w-3.5" />
                Expires in {formatTime(invoiceTimeLeft)}
              </div>
            )}
          </div>

          <div className="flex justify-center p-4 bg-white rounded-lg border" aria-label="Lightning invoice QR code" role="img">
            <QRCodeSVG value={result.customer_invoice} size={180} level="M" includeMargin />
          </div>

          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <div className="text-sm text-muted-foreground">Amount to pay</div>
            <div className="text-xl font-bold">
              {result.customer_sats ? formatSats(result.customer_sats) : formatUsd(result.total_amount ?? result.usd_amount ?? result.amount)}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              ≈ {formatUsd(result.total_amount ?? result.usd_amount ?? result.amount)}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Lightning Invoice</span>
              <CopyButton value={result.customer_invoice} label="Invoice" showText />
            </div>
            <div className="p-3 bg-muted rounded-lg text-xs font-mono break-all max-h-24 overflow-y-auto">
              {result.customer_invoice}
            </div>
          </div>

          {isPolling && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Waiting for payment...
            </div>
          )}

          <div className="text-center pt-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  className="text-sm text-muted-foreground hover:text-negative underline-offset-2 hover:underline"
                >
                  Made a mistake? Cancel payment
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancel this payment?</AlertDialogTitle>
                  <AlertDialogDescription>
                    If you've already sent the payment from your wallet, it may still be processed.
                    The invoice will expire automatically if not paid.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep waiting</AlertDialogCancel>
                  <AlertDialogAction onClick={handleCancelPayment} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Yes, cancel
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </>
      )}

      {/* No invoice generated */}
      {!fromBalance && !result.customer_invoice && !hasStatusDisplay && (
        <NoInvoiceDisplay />
      )}

      <hr className="border-border" />

      {/* Recipient summary */}
      <div className="space-y-2">
        <div className="text-sm font-medium">Recipient</div>
        <div className="text-sm text-muted-foreground">
          {formatCurrency(result.settlement_amount, selectedCountry.currency)} → {accountNumber}
          {selectedBank && ` (${selectedBank.name})`}
        </div>
      </div>

      {/* Action buttons */}
      {showTryAgain ? (
        <Button type="button" onClick={handleTryAgain} className="w-full">
          Try Again
        </Button>
      ) : result.status === 'completed' ? (
        <Button type="button" onClick={handleDone} className="w-full">
          Done
        </Button>
      ) : null}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('num', bold ? 'font-semibold' : 'font-medium')}>{value}</span>
    </div>
  );
}
