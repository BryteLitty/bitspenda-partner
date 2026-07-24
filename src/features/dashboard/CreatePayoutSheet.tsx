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
  AlertCircle,
  Search,
  ChevronDown,
} from 'lucide-react';
import * as payoutsApi from '@/api/payouts';
import * as banksApi from '@/api/banks';
import { getErrorMessage } from '@/api/client';
import type { Payout, Bank } from '@/types/payout';
import { cn } from '@/lib/utils';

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
  formatAmount,
  validatePayoutDetails,
} from '@/features/send/utils';
import { PayoutStatusDisplay, NoInvoiceDisplay } from '@/features/send/components/PayoutStatus';
import { StatusStepper } from '@/features/send/components/StatusStepper';
import { CopyButton } from '@/features/send/components/CopyButton';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function CreatePayoutSheet({ open, onOpenChange, onSuccess }: Props) {
  // Draft management
  const { loadDraft, clearDraft, saveDraftIfChanged } = usePayoutDraft();

  // Core state
  const [step, setStep] = useState<Step>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Refs
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;
  const prevOpenRef = useRef(false);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);
  const resultIdRef = useRef<string | null>(null);

  // Form state
  const [selectedCountry, setSelectedCountry] = useState<Country>(SUPPORTED_COUNTRIES[0]);
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [network, setNetwork] = useState('');

  // Bank state (Nigeria only)
  const [banks, setBanks] = useState<Bank[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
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
  const filteredBanks = bankSearch
    ? banks.filter((b) => b.name.toLowerCase().includes(bankSearch.toLowerCase()))
    : banks;

  // Reset form to initial state
  const resetForm = () => {
    setStep('form');
    setError('');
    setSelectedCountry(SUPPORTED_COUNTRIES[0]);
    setAmount('');
    setAccountNumber('');
    setAccountName('');
    setBankCode('');
    setNetwork(SUPPORTED_COUNTRIES[0].network || '');
    setQuote(null);
    setResult(null);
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
        setQuote(draft.quote);
        setError('');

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

    const draftKey = `${step}-${selectedCountry.code}-${amount}-${accountNumber}-${result?.id || ''}-${result?.status || ''}`;
    saveDraftIfChanged({
      step,
      countryCode: selectedCountry.code,
      amount,
      accountNumber,
      accountName,
      bankCode,
      network,
      quote,
      result,
    }, draftKey);
  }, [step, selectedCountry.code, amount, accountNumber, accountName, bankCode, network, quote, result, clearDraft, saveDraftIfChanged]);

  // Load banks when Nigeria is selected
  useEffect(() => {
    if (selectedCountry.code === 'NG') {
      setBanksLoading(true);
      banksApi.getBanks('ng')
        .then(setBanks)
        .catch(() => {})
        .finally(() => setBanksLoading(false));
    }
  }, [selectedCountry.code]);

  // Quote expiry timer
  useEffect(() => {
    if (step !== 'confirm' || !quote?.expires_at) return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((new Date(quote.expires_at!).getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) setError('Quote has expired. Please go back and get a new quote.');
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
        setResult((prev) => (prev ? { ...prev, status: 'expired' } : null));
        clearDraft();
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [step, result?.expires_at, result?.status, clearDraft]);

  // Poll for payment status updates
  useEffect(() => {
    if (step !== 'receipt' || !result?.id) return;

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
  }, [step, result?.id, result?.status, clearDraft]);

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

  const handleGetQuote = async () => {
    const validationError = validatePayoutDetails(amount, accountNumber, accountName, bankCode, network, selectedCountry);
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const quoteResult = await payoutsApi.createQuote({
        from_asset: 'BTC',
        to_currency: selectedCountry.currency,
        country: selectedCountry.code,
        source: 'onchain',
        chain: 'lightning',
        settlement_amount: amount,
        settlement_currency: selectedCountry.currency,
      });
      setQuote(quoteResult);
      setStep('confirm');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!quote || timeLeft === 0) {
      setError('Quote has expired. Please go back and get a new quote.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payoutResult = await payoutsApi.initializePayout(quote.quote_id, {
        beneficiary: {
          type: selectedCountry.paymentType,
          account_number: accountNumber,
          account_name: selectedCountry.requiresAccountName ? accountName : undefined,
          bank_code: selectedCountry.code === 'NG' ? bankCode : undefined,
          country: selectedCountry.code,
          network: selectedCountry.paymentType === 'mobile_money' ? (selectedCountry.network || network) : undefined,
        },
      });
      setResult(payoutResult);
      setStep('receipt');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    setError('');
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

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="overflow-y-auto" preventClose>
        <SheetHeader>
          <SheetTitle>
            {step === 'form' && 'Send Money'}
            {step === 'confirm' && 'Confirm Payout'}
            {step === 'receipt' && 'Receipt'}
          </SheetTitle>
          <SheetDescription>
            {step === 'form' && 'Send money to bank accounts or mobile wallets'}
            {step === 'confirm' && timeLeft !== null && timeLeft > 0 && (
              <span className={cn('flex items-center gap-1', timeLeft < 60 && 'text-red-600')}>
                <Clock className="h-3 w-3" />
                Expires in {formatTime(timeLeft)}
              </span>
            )}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Form Step */}
          {step === 'form' && (
            <FormStep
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
              banksLoading={banksLoading}
              selectedBank={selectedBank}
              filteredBanks={filteredBanks}
              bankSearch={bankSearch}
              setBankSearch={setBankSearch}
              bankDropdownOpen={bankDropdownOpen}
              setBankDropdownOpen={setBankDropdownOpen}
              loading={loading}
              handleGetQuote={handleGetQuote}
            />
          )}

          {/* Confirm Step */}
          {step === 'confirm' && quote && (
            <ConfirmStep
              quote={quote}
              selectedCountry={selectedCountry}
              accountNumber={accountNumber}
              accountName={accountName}
              selectedBank={selectedBank}
              network={network}
              loading={loading}
              timeLeft={timeLeft}
              handleBack={handleBack}
              handleConfirm={handleConfirm}
            />
          )}

          {/* Receipt Step */}
          {step === 'receipt' && result && (
            <ReceiptStep
              result={result}
              selectedCountry={selectedCountry}
              accountNumber={accountNumber}
              selectedBank={selectedBank}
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
  banksLoading: boolean;
  selectedBank: Bank | undefined;
  filteredBanks: Bank[];
  bankSearch: string;
  setBankSearch: (search: string) => void;
  bankDropdownOpen: boolean;
  setBankDropdownOpen: (open: boolean) => void;
  loading: boolean;
  handleGetQuote: () => void;
}

function FormStep({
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
  banksLoading,
  selectedBank,
  filteredBanks,
  bankSearch,
  setBankSearch,
  bankDropdownOpen,
  setBankDropdownOpen,
  loading,
  handleGetQuote,
}: FormStepProps) {
  return (
    <div className="space-y-4">
      {/* Country Dropdown */}
      <div className="space-y-2">
        <Label>Destination</Label>
        <div className="relative">
          <button
            type="button"
            onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
            className="flex items-center justify-between w-full h-10 px-3 text-sm border rounded-md bg-background hover:bg-muted/50"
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
              <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg">
                {SUPPORTED_COUNTRIES.map((country) => (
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
        <Label>Amount ({selectedCountry.currency})</Label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            {selectedCountry.currencySymbol}
          </span>
          <Input
            type="number"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            className="pl-10"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Min: {selectedCountry.currencySymbol}{selectedCountry.minAmount.toLocaleString()} | Max: {selectedCountry.currencySymbol}{selectedCountry.maxAmount.toLocaleString()}
        </p>
      </div>

      {/* Bank selector (Nigeria only) */}
      {selectedCountry.code === 'NG' && (
        <div className="space-y-2">
          <Label>Bank</Label>
          {banksLoading ? (
            <div className="flex items-center justify-center h-10 border rounded-md bg-muted">
              <LoadingSpinner size="sm" />
              <span className="ml-2 text-sm text-muted-foreground">Loading banks...</span>
            </div>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setBankDropdownOpen(!bankDropdownOpen)}
                className="flex items-center justify-between w-full h-10 px-3 text-sm border rounded-md bg-background"
              >
                <span className={selectedBank ? '' : 'text-muted-foreground'}>
                  {selectedBank?.name || 'Select bank...'}
                </span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>

              {bankDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setBankDropdownOpen(false)} />
                  <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-56 overflow-hidden">
                    <div className="p-2 border-b">
                      <div className="relative">
                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          value={bankSearch}
                          onChange={(e) => setBankSearch(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                          placeholder="Search banks..."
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
          <Label>Network</Label>
          <div className="grid grid-cols-2 gap-2">
            {selectedCountry.networks.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNetwork(n)}
                className={cn(
                  'flex items-center gap-2 p-3 border rounded-lg text-left transition-colors hover:border-[#F7931A]/50',
                  network === n ? 'border-[#F7931A] bg-[#F7931A]/5' : 'border-input'
                )}
              >
                <div className={cn(
                  'w-4 h-4 rounded-full border-2 flex items-center justify-center',
                  network === n ? 'border-[#F7931A]' : 'border-muted-foreground'
                )}>
                  {network === n && <div className="w-2 h-2 rounded-full bg-[#F7931A]" />}
                </div>
                <span className="font-medium text-sm">{NETWORK_NAMES[n] || n.toUpperCase()}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Account/Phone Number */}
      <div className="space-y-2">
        <Label>{selectedCountry.paymentType === 'bank' ? 'Account Number' : 'Phone Number'}</Label>
        <Input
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
        />
      </div>

      {/* Account Name */}
      {selectedCountry.requiresAccountName && (
        <div className="space-y-2">
          <Label>Recipient Name</Label>
          <Input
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

      <Button type="button" onClick={handleGetQuote} disabled={loading} className="w-full">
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
  );
}

interface ConfirmStepProps {
  quote: Payout;
  selectedCountry: Country;
  accountNumber: string;
  accountName: string;
  selectedBank: Bank | undefined;
  network: string;
  loading: boolean;
  timeLeft: number | null;
  handleBack: () => void;
  handleConfirm: () => void;
}

function ConfirmStep({
  quote,
  selectedCountry,
  accountNumber,
  accountName,
  selectedBank,
  network,
  loading,
  timeLeft,
  handleBack,
  handleConfirm,
}: ConfirmStepProps) {
  return (
    <div className="space-y-4">
      <div className="text-center p-4 bg-muted/50 rounded-lg">
        <div className="text-2xl font-bold">
          {formatAmount(quote.settlement_amount, selectedCountry.currencySymbol)}
        </div>
        <div className="text-sm text-muted-foreground mt-1">
          {selectedCountry.name} ({selectedCountry.currency})
        </div>
      </div>

      <div className="space-y-3">
        <Row label="Amount" value={`$${quote.usd_amount || quote.amount}`} />
        <Row label="Fee" value={`$${quote.fees}`} />
        {quote.total_amount && <Row label="Total" value={`$${quote.total_amount}`} bold />}
        {quote.exchange_rate?.rate && (
          <Row label="Exchange Rate" value={`1 USD = ${quote.exchange_rate.rate} ${selectedCountry.currency}`} />
        )}
      </div>

      <hr />

      <div className="space-y-3">
        <h4 className="text-sm font-medium">Recipient Details</h4>
        <Row label={selectedCountry.paymentType === 'bank' ? 'Account' : 'Phone'} value={accountNumber} />
        {selectedCountry.requiresAccountName && <Row label="Name" value={accountName} />}
        {selectedBank && <Row label="Bank" value={selectedBank.name} />}
        {selectedCountry.paymentType === 'mobile_money' && (
          <Row label="Network" value={NETWORK_NAMES[selectedCountry.network || network] || network} />
        )}
      </div>

      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={handleBack} disabled={loading} className="flex-1">
          Back
        </Button>
        <Button type="button" onClick={handleConfirm} disabled={loading || timeLeft === 0} className="flex-1">
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Processing...
            </>
          ) : timeLeft === 0 ? (
            'Quote Expired'
          ) : (
            'Generate Invoice'
          )}
        </Button>
      </div>
    </div>
  );
}

interface ReceiptStepProps {
  result: Payout;
  selectedCountry: Country;
  accountNumber: string;
  selectedBank: Bank | undefined;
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
  invoiceTimeLeft,
  isPolling,
  handleCancelPayment,
  handleTryAgain,
  handleDone,
}: ReceiptStepProps) {
  const showTryAgain = ['failed', 'expired', 'cancelled'].includes(result.status) ||
    (!result.customer_invoice && !['completed', 'processing', 'awaiting_payment'].includes(result.status));

  return (
    <div className="space-y-4">
      <StatusStepper status={result.status} hasInvoice={!!result.customer_invoice} />

      {/* Status displays */}
      {['completed', 'failed', 'processing', 'expired'].includes(result.status) && (
        <PayoutStatusDisplay
          status={result.status}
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
                invoiceTimeLeft < 60 ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'
              )}>
                <Clock className="h-3.5 w-3.5" />
                Expires in {formatTime(invoiceTimeLeft)}
              </div>
            )}
          </div>

          <div className="flex justify-center p-4 bg-white rounded-lg border">
            <QRCodeSVG value={result.customer_invoice} size={180} level="M" includeMargin />
          </div>

          <div className="text-center p-3 bg-muted/50 rounded-lg">
            <div className="text-sm text-muted-foreground">Amount to pay</div>
            <div className="text-xl font-bold">
              {result.customer_sats ? `${Number(result.customer_sats).toLocaleString()} sats` : `$${result.total_amount || result.usd_amount || result.amount}`}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              ≈ ${result.total_amount || result.usd_amount || result.amount} USD
            </div>
          </div>

          <div className="space-y-2">
            <Label>Lightning Invoice</Label>
            <div className="relative">
              <div className="p-3 bg-muted rounded-lg text-xs font-mono break-all max-h-24 overflow-y-auto">
                {result.customer_invoice}
              </div>
              <CopyButton value={result.customer_invoice} className="absolute top-2 right-2" />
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
                  className="text-sm text-muted-foreground hover:text-orange-600 underline-offset-2 hover:underline"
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
                  <AlertDialogAction onClick={handleCancelPayment} className="bg-red-600 hover:bg-red-700">
                    Yes, cancel
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </>
      )}

      {/* No invoice generated */}
      {!result.customer_invoice && !['completed', 'failed', 'processing', 'expired'].includes(result.status) && (
        <NoInvoiceDisplay />
      )}

      <hr />

      {/* Recipient summary */}
      <div className="space-y-2">
        <div className="text-sm font-medium">Recipient</div>
        <div className="text-sm text-muted-foreground">
          {formatAmount(result.settlement_amount, selectedCountry.currencySymbol)} {selectedCountry.currency} → {accountNumber}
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
      <span className={bold ? 'font-semibold' : 'font-medium'}>{value}</span>
    </div>
  );
}
