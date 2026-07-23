import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { X, Copy, Check, Loader2, ArrowLeft } from 'lucide-react';
import * as payoutsApi from '@/api/payouts';
import { getErrorMessage } from '@/api/client';
import type { Payout, CreateQuoteRequest, InitializePayoutRequest } from '@/types/payout';

const COUNTRIES = [
  { code: 'NG', name: 'Nigeria', currency: 'NGN' },
  { code: 'GH', name: 'Ghana', currency: 'GHS' },
  { code: 'KE', name: 'Kenya', currency: 'KES' },
];

const BANKS: Record<string, { code: string; name: string }[]> = {
  NG: [
    { code: '044', name: 'Access Bank' },
    { code: '063', name: 'Diamond Bank' },
    { code: '050', name: 'Ecobank' },
    { code: '070', name: 'Fidelity Bank' },
    { code: '011', name: 'First Bank' },
    { code: '214', name: 'FCMB' },
    { code: '058', name: 'GTBank' },
    { code: '030', name: 'Heritage Bank' },
    { code: '301', name: 'Jaiz Bank' },
    { code: '082', name: 'Keystone Bank' },
    { code: '221', name: 'Stanbic IBTC' },
    { code: '232', name: 'Sterling Bank' },
    { code: '032', name: 'Union Bank' },
    { code: '033', name: 'UBA' },
    { code: '215', name: 'Unity Bank' },
    { code: '035', name: 'Wema Bank' },
    { code: '057', name: 'Zenith Bank' },
  ],
  GH: [
    { code: 'absa', name: 'Absa Bank' },
    { code: 'access', name: 'Access Bank' },
    { code: 'cal', name: 'CAL Bank' },
    { code: 'ecobank', name: 'Ecobank' },
    { code: 'fidelity', name: 'Fidelity Bank' },
    { code: 'gcb', name: 'GCB Bank' },
    { code: 'gtb', name: 'GTBank' },
    { code: 'stanbic', name: 'Stanbic Bank' },
    { code: 'zenith', name: 'Zenith Bank' },
  ],
  KE: [
    { code: 'equity', name: 'Equity Bank' },
    { code: 'kcb', name: 'KCB Bank' },
    { code: 'coop', name: 'Co-operative Bank' },
    { code: 'absa', name: 'Absa Bank' },
    { code: 'stanbic', name: 'Stanbic Bank' },
    { code: 'standard', name: 'Standard Chartered' },
  ],
};

const MOBILE_NETWORKS: Record<string, { code: string; name: string }[]> = {
  GH: [
    { code: 'mtn', name: 'MTN Mobile Money' },
    { code: 'vodafone', name: 'Vodafone Cash' },
    { code: 'airtel_tigo', name: 'AirtelTigo Money' },
  ],
  KE: [
    { code: 'mpesa', name: 'M-Pesa' },
    { code: 'airtel', name: 'Airtel Money' },
  ],
};

type Step = 'quote' | 'review' | 'beneficiary' | 'success';

interface Props {
  onClose: () => void;
  onSuccess: () => void;
}

export function CreatePayoutModal({ onClose, onSuccess }: Props) {
  const [step, setStep] = useState<Step>('quote');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Quote form state
  const [country, setCountry] = useState('NG');
  const [amount, setAmount] = useState('');

  // Quote response
  const [quote, setQuote] = useState<Payout | null>(null);
  const [expiresIn, setExpiresIn] = useState(0);

  // Beneficiary form state
  const [beneficiaryType, setBeneficiaryType] = useState<'bank' | 'mobile_money'>('bank');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [network, setNetwork] = useState('');
  const [reference, setReference] = useState('');

  // Final payout
  const [payout, setPayout] = useState<Payout | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedCountry = COUNTRIES.find(c => c.code === country);
  const banks = BANKS[country] || [];
  const networks = MOBILE_NETWORKS[country] || [];

  // Timer for quote expiration
  useEffect(() => {
    if (step !== 'review' || !quote?.expires_at) return;

    const updateTimer = () => {
      const now = new Date().getTime();
      const expires = new Date(quote.expires_at!).getTime();
      const remaining = Math.max(0, Math.floor((expires - now) / 1000));
      setExpiresIn(remaining);

      if (remaining === 0) {
        setError('Quote expired. Please create a new one.');
        setStep('quote');
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [step, quote]);

  const handleCreateQuote = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const request: CreateQuoteRequest = {
        from_asset: 'USDT',
        to_currency: selectedCountry!.currency,
        country: country,
        source: 'offchain',
        settlement_amount: amount,
        settlement_currency: selectedCountry!.currency,
      };

      const result = await payoutsApi.createQuote(request);
      setQuote(result);
      setStep('review');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleInitialize = async () => {
    if (!quote) return;

    if (!accountNumber) {
      setError('Please enter account number');
      return;
    }

    if (beneficiaryType === 'bank' && !bankCode) {
      setError('Please select a bank');
      return;
    }

    if (beneficiaryType === 'mobile_money' && !network) {
      setError('Please select a network');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const request: InitializePayoutRequest = {
        beneficiary: {
          type: beneficiaryType,
          account_number: accountNumber,
          account_name: accountName || undefined,
          bank_code: beneficiaryType === 'bank' ? bankCode : undefined,
          country: country,
          network: beneficiaryType === 'mobile_money' ? network : undefined,
        },
        reference: reference || undefined,
      };

      const result = await payoutsApi.initializePayout(quote.quote_id, request);
      setPayout(result);
      setStep('success');
      onSuccess();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const copyInvoice = () => {
    if (payout?.customer_invoice) {
      navigator.clipboard.writeText(payout.customer_invoice);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-background rounded-lg border w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-2">
            {(step === 'review' || step === 'beneficiary') && (
              <button
                onClick={() => setStep(step === 'beneficiary' ? 'review' : 'quote')}
                className="p-1 hover:bg-muted rounded"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <h2 className="text-lg font-semibold">
              {step === 'quote' && 'Create Payout'}
              {step === 'review' && 'Review Quote'}
              {step === 'beneficiary' && 'Beneficiary Details'}
              {step === 'success' && 'Payment Required'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {/* Step 1: Quote Form */}
          {step === 'quote' && (
            <>
              <div className="space-y-2">
                <Label>Country</Label>
                <select
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    setBankCode('');
                    setNetwork('');
                  }}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label>Amount ({selectedCountry?.currency})</Label>
                <Input
                  type="number"
                  placeholder="Enter amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  min="0"
                  step="0.01"
                />
              </div>

              <Button
                onClick={handleCreateQuote}
                disabled={loading || !amount}
                className="w-full"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Get Quote
              </Button>
            </>
          )}

          {/* Step 2: Review Quote */}
          {step === 'review' && quote && (
            <>
              <div className="rounded-md bg-muted/50 p-4 space-y-3">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Settlement Amount</span>
                  <span className="font-medium">{quote.settlement_amount} {quote.to_currency}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">USD Amount</span>
                  <span className="font-medium">${quote.usd_amount || quote.amount}</span>
                </div>
                {quote.exchange_rate?.rate && (
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Exchange Rate</span>
                    <span className="text-sm">{quote.exchange_rate.rate}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Fees</span>
                  <span className="text-sm">${quote.fees}</span>
                </div>
                <hr />
                <div className="flex justify-between">
                  <span className="text-sm font-medium">Total to Pay</span>
                  <span className="font-bold">${quote.total_amount}</span>
                </div>
              </div>

              <div className={`text-center text-sm ${expiresIn < 60 ? 'text-red-600' : 'text-muted-foreground'}`}>
                Quote expires in {formatTime(expiresIn)}
              </div>

              <Button
                onClick={() => setStep('beneficiary')}
                className="w-full"
              >
                Continue
              </Button>
            </>
          )}

          {/* Step 3: Beneficiary Form */}
          {step === 'beneficiary' && (
            <>
              <div className="space-y-2">
                <Label>Payment Type</Label>
                <div className="flex gap-2">
                  <Button
                    variant={beneficiaryType === 'bank' ? 'default' : 'outline'}
                    onClick={() => setBeneficiaryType('bank')}
                    className="flex-1"
                    size="sm"
                  >
                    Bank Transfer
                  </Button>
                  {networks.length > 0 && (
                    <Button
                      variant={beneficiaryType === 'mobile_money' ? 'default' : 'outline'}
                      onClick={() => setBeneficiaryType('mobile_money')}
                      className="flex-1"
                      size="sm"
                    >
                      Mobile Money
                    </Button>
                  )}
                </div>
              </div>

              {beneficiaryType === 'bank' && (
                <div className="space-y-2">
                  <Label>Bank</Label>
                  <select
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Select bank</option>
                    {banks.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {beneficiaryType === 'mobile_money' && (
                <div className="space-y-2">
                  <Label>Network</Label>
                  <select
                    value={network}
                    onChange={(e) => setNetwork(e.target.value)}
                    className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Select network</option>
                    {networks.map((n) => (
                      <option key={n.code} value={n.code}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-2">
                <Label>Account Number</Label>
                <Input
                  placeholder={beneficiaryType === 'mobile_money' ? 'Phone number' : 'Account number'}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Account Name (optional)</Label>
                <Input
                  placeholder="Recipient name"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Reference (optional)</Label>
                <Input
                  placeholder="Your reference"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>

              <Button
                onClick={handleInitialize}
                disabled={loading}
                className="w-full"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Payout
              </Button>
            </>
          )}

          {/* Step 4: Success */}
          {step === 'success' && payout && (
            <>
              <div className="text-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-yellow-100 flex items-center justify-center mx-auto">
                  <span className="text-2xl">&#9889;</span>
                </div>
                <h3 className="font-semibold">Payout Created</h3>
                <p className="text-sm text-muted-foreground">
                  Pay the Lightning invoice below to complete the payout.
                </p>
              </div>

              <div className="rounded-md bg-muted/50 p-4 space-y-3">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Amount</span>
                  <span className="font-medium">{payout.customer_sats} sats</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Status</span>
                  <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-yellow-100 text-yellow-800">
                    {payout.status}
                  </span>
                </div>
              </div>

              {payout.customer_invoice && (
                <div className="space-y-2">
                  <Label>Lightning Invoice</Label>
                  <div className="relative">
                    <Input
                      value={payout.customer_invoice}
                      readOnly
                      className="pr-10 font-mono text-xs"
                    />
                    <button
                      onClick={copyInvoice}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-muted rounded"
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-green-600" />
                      ) : (
                        <Copy className="h-4 w-4 text-muted-foreground" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <Button onClick={onClose} variant="outline" className="w-full">
                Close
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
