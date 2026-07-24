import type { Country } from './constants';

export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatAmount(amount: string, symbol: string): string {
  return `${symbol}${parseFloat(amount).toLocaleString()}`;
}

export function isTwoPartName(name: string): boolean {
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2 && parts.every((p) => p.length > 0);
}

export function validatePayoutDetails(
  amount: string,
  accountNumber: string,
  accountName: string,
  bankCode: string,
  network: string,
  country: Country
): string | null {
  const amountNum = parseFloat(amount);

  if (!amount || isNaN(amountNum) || amountNum <= 0) {
    return 'Please enter a valid amount';
  }
  if (amountNum < country.minAmount) {
    return `Minimum amount is ${country.currencySymbol}${country.minAmount.toLocaleString()}`;
  }
  if (amountNum > country.maxAmount) {
    return `Maximum amount is ${country.currencySymbol}${country.maxAmount.toLocaleString()}`;
  }

  if (!accountNumber) {
    return country.paymentType === 'bank'
      ? 'Please enter account number'
      : 'Please enter phone number';
  }
  if (accountNumber.length !== country.accountNumberLength) {
    return country.paymentType === 'bank'
      ? `Account number must be ${country.accountNumberLength} digits`
      : `Phone number must be ${country.accountNumberLength} digits`;
  }

  if (country.code === 'NG' && !bankCode) {
    return 'Please select a bank';
  }

  if (country.networks && !network) {
    return 'Please select a network';
  }

  if (country.requiresAccountName) {
    if (!accountName.trim()) {
      return 'Please enter recipient name';
    }
    if (country.requiresTwoPartName && !isTwoPartName(accountName)) {
      return 'Please enter first and last name';
    }
  }

  return null;
}
