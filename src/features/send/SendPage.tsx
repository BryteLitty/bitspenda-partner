import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { usePayoutStore, type SendStep } from '@/stores/payoutStore';
import { useBanks } from './hooks/useBanks';
import { useQuote } from './hooks/useQuote';
import { useInitializePayout } from './hooks/useInitializePayout';
import { StepIndicator } from './components/StepIndicator';
import { CountryStep } from './steps/CountryStep';
import { AmountStep } from './steps/AmountStep';
import { ConfirmStep } from './steps/ConfirmStep';
import { ReceiptStep } from './steps/ReceiptStep';
import { validatePayoutDetails } from './utils';
import type { Country } from './constants';

const STEPS = ['Country', 'Details', 'Confirm', 'Receipt'];

export function SendPage() {
  const navigate = useNavigate();

  const {
    currentStep,
    selectedCountry,
    formData,
    quote,
    result,
    setStep,
    nextStep,
    prevStep,
    setCountry,
    setFormData,
    setQuote,
    setResult,
    reset,
  } = usePayoutStore();

  const { banks, loading: banksLoading } = useBanks(selectedCountry.code);
  const { createQuote, loading: quoteLoading, error: quoteError, clearError: clearQuoteError } = useQuote();
  const {
    initializePayout,
    loading: initLoading,
    error: initError,
    clearError: clearInitError,
  } = useInitializePayout();

  // Reset on mount
  useEffect(() => {
    reset();
  }, [reset]);

  const selectedBank = banks.find((b) => b.code === formData.bankCode);

  const handleSelectCountry = (country: Country) => {
    setCountry(country);
    nextStep();
  };

  const handleGetQuote = async () => {
    clearQuoteError();

    const validationError = validatePayoutDetails(
      formData.amount,
      formData.accountNumber,
      formData.accountName,
      formData.bankCode,
      formData.network,
      selectedCountry
    );

    if (validationError) {
      // Show error via the hook's error state
      return;
    }

    const quoteResult = await createQuote({
      from_asset: 'BTC',
      to_currency: selectedCountry.currency,
      country: selectedCountry.code,
      source: 'onchain',
      chain: 'lightning',
      settlement_amount: formData.amount,
      settlement_currency: selectedCountry.currency,
    });

    if (quoteResult) {
      setQuote(quoteResult);
      nextStep();
    }
  };

  const handleConfirm = async () => {
    if (!quote) return;
    clearInitError();

    const payoutResult = await initializePayout(quote.quote_id, {
      beneficiary: {
        type: selectedCountry.paymentType,
        account_number: formData.accountNumber,
        account_name: selectedCountry.requiresAccountName ? formData.accountName : undefined,
        bank_code: selectedCountry.code === 'NG' ? formData.bankCode : undefined,
        country: selectedCountry.code,
        network:
          selectedCountry.paymentType === 'mobile_money' ? selectedCountry.network || formData.network : undefined,
      },
    });

    if (payoutResult) {
      setResult(payoutResult);
      nextStep();
    }
  };

  const handleTryAgain = () => {
    reset();
  };

  const handleDone = () => {
    reset();
    navigate('/dashboard');
  };

  const handleBackFromAmount = () => {
    prevStep();
    clearQuoteError();
  };

  const handleBackFromConfirm = () => {
    setStep(1 as SendStep);
    clearInitError();
  };

  // Compute validation error for AmountStep display
  const amountValidationError = validatePayoutDetails(
    formData.amount,
    formData.accountNumber,
    formData.accountName,
    formData.bankCode,
    formData.network,
    selectedCountry
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Send Money</h1>
        <p className="text-sm text-muted-foreground mt-1">Send money to bank accounts or mobile wallets</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          {currentStep < 3 && (
            <div className="mb-8">
              <StepIndicator currentStep={currentStep} steps={STEPS} />
            </div>
          )}

          {currentStep === 0 && <CountryStep selectedCountry={selectedCountry} onSelect={handleSelectCountry} />}

          {currentStep === 1 && (
            <AmountStep
              country={selectedCountry}
              amount={formData.amount}
              accountNumber={formData.accountNumber}
              accountName={formData.accountName}
              bankCode={formData.bankCode}
              network={formData.network}
              banks={banks}
              banksLoading={banksLoading}
              loading={quoteLoading}
              error={quoteError || (formData.amount && amountValidationError ? amountValidationError : null)}
              onAmountChange={(value) => setFormData({ amount: value })}
              onAccountNumberChange={(value) => setFormData({ accountNumber: value })}
              onAccountNameChange={(value) => setFormData({ accountName: value })}
              onBankChange={(code) => setFormData({ bankCode: code })}
              onNetworkChange={(network) => setFormData({ network })}
              onBack={handleBackFromAmount}
              onSubmit={handleGetQuote}
            />
          )}

          {currentStep === 2 && quote && (
            <ConfirmStep
              quote={quote}
              country={selectedCountry}
              accountNumber={formData.accountNumber}
              accountName={formData.accountName}
              selectedBank={selectedBank}
              network={formData.network}
              loading={initLoading}
              error={initError}
              onBack={handleBackFromConfirm}
              onConfirm={handleConfirm}
            />
          )}

          {currentStep === 3 && result && (
            <ReceiptStep
              result={result}
              country={selectedCountry}
              accountNumber={formData.accountNumber}
              selectedBank={selectedBank}
              onResultUpdate={setResult}
              onTryAgain={handleTryAgain}
              onDone={handleDone}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
