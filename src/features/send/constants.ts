export interface Country {
  code: string;
  name: string;
  currency: string;
  currencySymbol: string;
  flag: string;
  paymentType: 'bank' | 'mobile_money';
  network?: string;
  networks?: string[];
  minAmount: number;
  maxAmount: number;
  accountNumberLength: number;
  requiresAccountName: boolean;
  requiresTwoPartName?: boolean;
  placeholder?: string;
}

export const SUPPORTED_COUNTRIES: Country[] = [
  {
    code: 'GH',
    name: 'Ghana',
    currency: 'GHS',
    currencySymbol: '₵',
    flag: '🇬🇭',
    paymentType: 'mobile_money',
    network: 'mtn',
    minAmount: 20,
    maxAmount: 10000,
    accountNumberLength: 10,
    requiresAccountName: false,
    placeholder: '0241234567',
  },
  {
    code: 'NG',
    name: 'Nigeria',
    currency: 'NGN',
    currencySymbol: '₦',
    flag: '🇳🇬',
    paymentType: 'bank',
    minAmount: 1000,
    maxAmount: 2000000,
    accountNumberLength: 10,
    requiresAccountName: false,
    placeholder: '0123456789',
  },
  {
    code: 'KE',
    name: 'Kenya',
    currency: 'KES',
    currencySymbol: 'KSh',
    flag: '🇰🇪',
    paymentType: 'mobile_money',
    network: 'mpesa',
    minAmount: 150,
    maxAmount: 100000,
    accountNumberLength: 10,
    requiresAccountName: true,
    placeholder: '07XX XXXXXX',
  },
  {
    code: 'UG',
    name: 'Uganda',
    currency: 'UGX',
    currencySymbol: 'USh',
    flag: '🇺🇬',
    paymentType: 'mobile_money',
    networks: ['mtn', 'airtel'],
    minAmount: 5500,
    maxAmount: 5000000,
    accountNumberLength: 10,
    requiresAccountName: true,
    requiresTwoPartName: true,
    placeholder: '07XXXXXXXX',
  },
  {
    code: 'CM',
    name: 'Cameroon',
    currency: 'XAF',
    currencySymbol: 'CFA',
    flag: '🇨🇲',
    paymentType: 'mobile_money',
    network: 'mtn',
    minAmount: 100,
    maxAmount: 1000000,
    accountNumberLength: 10,
    requiresAccountName: true,
    placeholder: '0680910724',
  },
];

export const NETWORK_NAMES: Record<string, string> = {
  mtn: 'MTN Mobile Money',
  mpesa: 'M-Pesa',
  airtel: 'Airtel Money',
};

export const TERMINAL_STATUSES = ['completed', 'failed', 'expired', 'cancelled'] as const;
export type TerminalStatus = typeof TERMINAL_STATUSES[number];

export const isTerminalStatus = (status: string): status is TerminalStatus => {
  return TERMINAL_STATUSES.includes(status as TerminalStatus);
};
