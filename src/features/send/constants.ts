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
  /**
   * When set, the number is sent in international form: this prefix, then the
   * national number without its leading 0 (or with it, if keepLeadingZero).
   */
  internationalPrefix?: string;
  keepLeadingZero?: boolean;
  /** The national number the user types, checked before a quote is asked for. */
  numberPattern?: RegExp;
  numberHint?: string;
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
    code: 'RW',
    name: 'Rwanda',
    currency: 'RWF',
    currencySymbol: 'FRw',
    flag: '🇷🇼',
    paymentType: 'mobile_money',
    networks: ['mtn', 'airtel'],
    minAmount: 100,
    maxAmount: 10000000,
    accountNumberLength: 10,
    requiresAccountName: true,
    requiresTwoPartName: true,
    placeholder: '078XXXXXXX',
    internationalPrefix: '+250',
    // MTN is 078/079, Airtel is 072/073.
    numberPattern: /^07[2389]\d{7}$/,
    numberHint: 'Enter a Rwanda MTN or Airtel number, e.g. 078XXXXXXX',
  },
  {
    code: 'GM',
    name: 'Gambia',
    currency: 'GMD',
    currencySymbol: 'D',
    flag: '🇬🇲',
    paymentType: 'mobile_money',
    networks: ['afrimoney', 'qmoney'],
    minAmount: 10,
    maxAmount: 50000,
    accountNumberLength: 7,
    requiresAccountName: true,
    requiresTwoPartName: true,
    placeholder: '7XXXXXX',
    internationalPrefix: '+220',
    numberPattern: /^[2-9]\d{6}$/,
    numberHint: 'Enter a 7-digit Gambia mobile number, e.g. 7XXXXXX',
  },
  {
    code: 'CI',
    name: "Côte d'Ivoire",
    currency: 'XOF',
    currencySymbol: 'CFA',
    flag: '🇨🇮',
    paymentType: 'mobile_money',
    networks: ['orange', 'mtn', 'moov'],
    minAmount: 100,
    maxAmount: 2000000,
    accountNumberLength: 10,
    requiresAccountName: true,
    requiresTwoPartName: true,
    placeholder: '07XXXXXXXX',
    // Sent as 225 and the full 10-digit number, the format the storefront's
    // Ivory Coast payouts use (e.g. 2250171933556).
    internationalPrefix: '225',
    keepLeadingZero: true,
    // Moov is 01, MTN 05, Orange 07.
    numberPattern: /^0[157]\d{8}$/,
    numberHint: "Enter a Côte d'Ivoire Orange, MTN or Moov number, e.g. 07XXXXXXXX",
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
  afrimoney: 'Afrimoney',
  qmoney: 'QMoney',
  orange: 'Orange Money',
  moov: 'Moov Money',
};

export const TERMINAL_STATUSES = ['completed', 'failed', 'expired', 'cancelled'] as const;
export type TerminalStatus = typeof TERMINAL_STATUSES[number];

export const isTerminalStatus = (status: string): status is TerminalStatus => {
  return TERMINAL_STATUSES.includes(status as TerminalStatus);
};
