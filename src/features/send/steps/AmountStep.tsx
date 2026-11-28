import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, AlertCircle } from 'lucide-react';
import { BankSelector } from '../components/BankSelector';
import { NetworkSelector } from '../components/NetworkSelector';
import type { Country } from '../constants';
import type { Bank } from '@/types/payout';

interface AmountStepProps {
  country: Country;
  amount: string;
  accountNumber: string;
  accountName: string;
  bankCode: string;
  network: string;
  banks: Bank[];
  banksLoading: boolean;
  loading: boolean;
  error: string | null;
  onAmountChange: (value: string) => void;
  onAccountNumberChange: (value: string) => void;
  onAccountNameChange: (value: string) => void;
  onBankChange: (code: string) => void;
  onNetworkChange: (network: string) => void;
  onBack: () => void;
  onSubmit: () => void;
}

export function AmountStep({
  country,
  amount,
  accountNumber,
  accountName,
  bankCode,
  network,
  banks,
  banksLoading,
  loading,
  error,
  onAmountChange,
  onAccountNumberChange,
  onAccountNameChange,
  onBankChange,
  onNetworkChange,
  onBack,
  onSubmit,
}: AmountStepProps) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-semibold">
          Send to {country.name} {country.flag}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {country.paymentType === 'bank' ? 'Enter bank details' : 'Enter mobile money details'}
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="space-y-4 max-w-md mx-auto">
        {/* Amount */}
        <div className="space-y-2">
          <Label>Amount ({country.currency})</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
              {country.currencySymbol}
            </span>
            <Input
              type="number"
              placeholder="0.00"
              value={amount}
              onChange={(e) => onAmountChange(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              className="pl-10"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Min: {country.currencySymbol}{country.minAmount.toLocaleString()} | Max: {country.currencySymbol}{country.maxAmount.toLocaleString()}
          </p>
        </div>

        {/* Bank selector (Nigeria only) */}
        {country.code === 'NG' && (
          <div className="space-y-2">
            <Label>Bank</Label>
            <BankSelector
              banks={banks}
              loading={banksLoading}
              selectedCode={bankCode}
              onSelect={onBankChange}
            />
          </div>
        )}

        {/* Network selector */}
        {country.networks && (
          <div className="space-y-2">
            <Label>Network</Label>
            <NetworkSelector
              networks={country.networks}
              selected={network}
              onSelect={onNetworkChange}
            />
          </div>
        )}

        {/* Account/Phone Number */}
        <div className="space-y-2">
          <Label>{country.paymentType === 'bank' ? 'Account Number' : 'Phone Number'}</Label>
          <Input
            type="text"
            placeholder={country.placeholder || `Enter ${country.accountNumberLength} digits`}
            value={accountNumber}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, '');
              if (value.length <= country.accountNumberLength) {
                onAccountNumberChange(value);
              }
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            maxLength={country.accountNumberLength}
          />
        </div>

        {/* Account Name */}
        {country.requiresAccountName && (
          <div className="space-y-2">
            <Label>Recipient Name</Label>
            <Input
              type="text"
              placeholder={country.requiresTwoPartName ? 'Enter first and last name' : 'Enter recipient name'}
              value={accountName}
              onChange={(e) => onAccountNameChange(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            />
            {country.requiresTwoPartName && (
              <p className="text-xs text-muted-foreground">
                Enter name as registered on the mobile money account
              </p>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-3 pt-4">
          <Button type="button" variant="outline" onClick={onBack} className="flex-1">
            Back
          </Button>
          <Button type="button" onClick={onSubmit} disabled={loading} className="flex-1">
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
    </div>
  );
}
