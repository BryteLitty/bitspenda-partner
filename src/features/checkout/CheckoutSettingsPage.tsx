import { useEffect, useState, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/PageHeader';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/status-badge';
import { BankSelector } from '@/features/send/components/BankSelector';
import { toast } from 'sonner';
import {
  Check, CheckCircle, Copy, Loader2, Zap, Building2,
  Wallet, Clock, Send, Smartphone,
  Globe, ChevronDown,
  Printer, X
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import * as checkoutApi from '@/api/checkout';
import * as banksApi from '@/api/banks';
import * as tenantApi from '@/api/tenant';
import * as authApi from '@/api/auth';
import { getErrorMessage } from '@/api/client';
import type { CheckoutSettings, SettlementMode, PayoutTiming } from '@/types/checkout';
import type { Bank } from '@/types/payout';
import { cn } from '@/lib/utils';
import { ModalShell, ModalTitle } from '@/components/ui/modal';
import { VerificationDialog } from './VerificationDialog';

const DOMAIN = 'bitspenda.com';

// Sanitize HTML to prevent XSS
function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Printable Sticker Component
function PrintableSticker({
  lightningAddress,
  businessName,
  onClose,
}: {
  lightningAddress: string;
  businessName: string;
  onClose: () => void;
}) {
  const stickerRef = useRef<HTMLDivElement>(null);
  const fullAddress = `${lightningAddress}@${DOMAIN}`;

  const handlePrint = () => {
    const printContent = stickerRef.current;
    if (!printContent) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error("Couldn't open the print window", { description: 'Allow pop-ups for this site, then try again.' });
      return;
    }

    // Sanitize user input to prevent XSS
    const safeBusinessName = escapeHtml(businessName);

    // The print window has no access to the app's CSS tokens, so the sticker uses literal brand colours.
    /* eslint-disable no-restricted-syntax -- print window: literal brand colours */
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Payment Sticker - ${safeBusinessName}</title>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            @page { size: 3in 4.5in; margin: 0; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              min-height: 100vh;
              background: linear-gradient(135deg, #F7931A 0%, #974F23 100%);
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
            }
            @media print {
              body {
                background: linear-gradient(135deg, #F7931A 0%, #974F23 100%);
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
              }
            }
          </style>
        </head>
        <body>
          ${printContent.outerHTML}
        </body>
      </html>
    `);
    /* eslint-enable no-restricted-syntax */
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  return (
    <ModalShell onClose={onClose}>
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <ModalTitle className="font-heading text-base font-semibold">Payment sticker</ModalTitle>
            <p className="text-sm text-muted-foreground">Print and display at your counter</p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-6 bg-muted/30 flex justify-center">
          <div
            ref={stickerRef}
            style={{
              width: '288px',
              height: '432px',
              // Printed brand surface: literal colours so the preview matches the print output.
              // eslint-disable-next-line no-restricted-syntax
              background: 'linear-gradient(135deg, #F7931A 0%, #974F23 100%)',
              borderRadius: '16px',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              color: 'white',
              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <img src="/logo.png" alt="Bitspenda" style={{ height: '28px', width: 'auto' }} />
              <span style={{ fontSize: '18px', fontWeight: '700' }}>Bitspenda</span>
            </div>
            <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.6)', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '2px' }}>
              Pay with Bitcoin
            </div>
            <div style={{ background: 'white', padding: '16px', borderRadius: '16px', marginBottom: '16px' }}>
              <QRCodeSVG
                value={`lightning:${fullAddress}`}
                size={150}
                level="H"
                includeMargin={false}
                style={{ display: 'block' }}
                imageSettings={{
                  src: '/logo.png',
                  height: 30,
                  width: 30,
                  excavate: true,
                }}
              />
            </div>
            <div style={{ fontSize: '20px', fontWeight: '700', marginBottom: '8px', textAlign: 'center' }}>{businessName}</div>
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)', background: 'rgba(255,255,255,0.1)', padding: '8px 16px', borderRadius: '20px', marginBottom: '12px', fontFamily: 'monospace' }}>
              {fullAddress}
            </div>
            <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.5)', textAlign: 'center', marginBottom: '16px' }}>
              Scan with any Lightning wallet
            </div>
            <div style={{ width: '60%', height: '1px', background: 'rgba(255,255,255,0.15)', marginBottom: '12px' }} />
            <div style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)', textAlign: 'center', lineHeight: '1.6' }}>
              <div>bitspenda.app</div>
              <div>route@bitspenda.app</div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button className="flex-1" onClick={handlePrint}>
            <Printer className="h-4 w-4 mr-2" />
            Print
          </Button>
        </div>
    </ModalShell>
  );
}

function ProviderSelector({
  providers,
  selectedCode,
  onSelect,
  placeholder = 'Select provider...',
}: {
  providers: { code: string; name: string }[];
  selectedCode: string;
  onSelect: (code: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = providers.find((p) => p.code === selectedCode);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          'flex items-center justify-between w-full h-10 px-3 text-sm border rounded-md bg-background',
          open ? 'border-primary ring-1 ring-primary' : 'border-input',
          selected ? 'text-foreground' : 'text-muted-foreground'
        )}
      >
        <span>{selected?.name || placeholder}</span>
        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg overflow-hidden">
            {providers.map((provider) => (
              <button
                key={provider.code}
                type="button"
                onClick={() => { onSelect(provider.code); setOpen(false); }}
                className={cn(
                  'w-full px-3 py-2 text-left text-sm hover:bg-muted',
                  provider.code === selectedCode && 'bg-brand-subtle text-brand-text'
                )}
              >
                {provider.name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Country config
const COUNTRY_CONFIG: Record<string, {
  name: string;
  currency: string;
  flag: string;
  hasBank: boolean;
  hasMomo: boolean;
  momoProviders: { code: string; name: string }[];
}> = {
  NG: { name: 'Nigeria', currency: 'NGN', flag: '🇳🇬', hasBank: true, hasMomo: false, momoProviders: [] },
  GH: { name: 'Ghana', currency: 'GHS', flag: '🇬🇭', hasBank: true, hasMomo: true, momoProviders: [
    { code: 'mtn', name: 'MTN Mobile Money' },
    { code: 'vodafone', name: 'Vodafone Cash' },
    { code: 'airteltigo', name: 'AirtelTigo Money' },
  ]},
  KE: { name: 'Kenya', currency: 'KES', flag: '🇰🇪', hasBank: false, hasMomo: true, momoProviders: [{ code: 'mpesa', name: 'M-Pesa' }] },
  UG: { name: 'Uganda', currency: 'UGX', flag: '🇺🇬', hasBank: false, hasMomo: true, momoProviders: [
    { code: 'mtn', name: 'MTN Mobile Money' },
    { code: 'airtel', name: 'Airtel Money' },
  ]},
};

export function CheckoutSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<CheckoutSettings | null>(null);

  const [banks, setBanks] = useState<Bank[]>([]);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [country, setCountry] = useState<string>('');
  const [needsCountry, setNeedsCountry] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [savingCountry, setSavingCountry] = useState(false);

  // Settlement
  const [settlementMode, setSettlementMode] = useState<SettlementMode>('lightning');
  const [fiatDestination, setFiatDestination] = useState<'bank' | 'momo'>('bank');
  const [lightningDestination, setLightningDestination] = useState<'platform' | 'external'>('platform');
  const [payoutTiming, setPayoutTiming] = useState<PayoutTiming>('instant');

  // Bank
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [verifyingBank, setVerifyingBank] = useState(false);
  const [bankVerified, setBankVerified] = useState(false);

  // MoMo
  const [momoProvider, setMomoProvider] = useState('');
  const [momoNumber, setMomoNumber] = useState('');
  const [momoAccountName, setMomoAccountName] = useState('');
  const [verifyingMomo, setVerifyingMomo] = useState(false);
  const [momoVerified, setMomoVerified] = useState(false);

  // External Lightning
  const [externalLightningAddress, setExternalLightningAddress] = useState('');
  const [externalAddressInput, setExternalAddressInput] = useState('');
  const [savingExternalAddress, setSavingExternalAddress] = useState(false);

  // Platform Lightning Address
  const [lightningAddress, setLightningAddress] = useState('');
  const [lightningAddressInput, setLightningAddressInput] = useState('');
  const [lightningAddressEnabled, setLightningAddressEnabled] = useState(false);
  const [savingLightningAddress, setSavingLightningAddress] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSticker, setShowSticker] = useState(false);
  const [businessName, setBusinessName] = useState('');

  // MFA
  const [mfaStatus, setMfaStatus] = useState<{ totp_enabled: boolean; passkey_enabled: boolean } | null>(null);
  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [verifyAction, setVerifyAction] = useState<'bank' | 'momo' | 'lightning' | null>(null);
  // Account-name lookups: the pair last tried automatically, and the pair currently typed.
  const loadSeqRef = useRef(0);
  const lastBankAttemptRef = useRef('');
  const lastMomoAttemptRef = useRef('');
  const currentBankRef = useRef('');
  const currentMomoRef = useRef('');
  const [removingBank, setRemovingBank] = useState(false);
  const [bankVerifyError, setBankVerifyError] = useState('');
  const [momoVerifyError, setMomoVerifyError] = useState('');
  const [removingMomo, setRemovingMomo] = useState(false);

  const countryConfig = country ? COUNTRY_CONFIG[country] : null;
  const canVerifyBank = country === 'NG' || country === 'GH';
  const canVerifyMomo = country === 'GH';

  const loadData = useCallback(async () => {
    // Only the most recent load may write state; an older, slower response would
    // otherwise overwrite choices the user has already made on the form.
    const seq = ++loadSeqRef.current;
    const stale = () => seq !== loadSeqRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const [settingsRes, profileRes, mfaStatusRes] = await Promise.all([
        checkoutApi.getCheckoutSettings(),
        tenantApi.getProfile(),
        authApi.getMFAStatus().catch(() => ({ totp_enabled: false, passkey_enabled: false })),
      ]);
      if (stale()) return;
      setMfaStatus(mfaStatusRes);
      setSettings(settingsRes);
      setBusinessName(profileRes.name || '');

      const tenantCountry = profileRes.country;
      if (!tenantCountry || !COUNTRY_CONFIG[tenantCountry]) {
        setNeedsCountry(true);
        setLoading(false);
        return;
      }

      setCountry(tenantCountry);
      setNeedsCountry(false);

      const config = COUNTRY_CONFIG[tenantCountry];
      if (config.hasBank) {
        setLoadingBanks(true);
        try {
          const banksRes = await banksApi.getBanks(tenantCountry);
          if (stale()) return;
          setBanks(banksRes);
        } finally {
          setLoadingBanks(false);
        }
      }

      setSettlementMode(settingsRes.settlement_mode);
      setPayoutTiming(settingsRes.settlement_config?.timing || 'instant');
      setLightningAddress(settingsRes.lightning_address || '');
      setLightningAddressInput(settingsRes.lightning_address || '');
      setLightningAddressEnabled(settingsRes.lightning_address_enabled);
      setExternalLightningAddress(settingsRes.external_lightning_address || '');
      setExternalAddressInput(settingsRes.external_lightning_address || '');

      if (settingsRes.settlement_mode === 'lightning' && settingsRes.external_lightning_address) {
        setLightningDestination('external');
      } else {
        setLightningDestination('platform');
      }

      const splits = settingsRes.settlement_config?.splits || [];
      const hasMomoSplit = splits.some(s => s.destination === 'momo');
      setFiatDestination(hasMomoSplit ? 'momo' : 'bank');

      if (settingsRes.bank_code) setBankCode(settingsRes.bank_code);
      if (settingsRes.account_number) setAccountNumber(settingsRes.account_number);
      if (settingsRes.account_name) {
        setAccountName(settingsRes.account_name);
        setBankVerified(true);
      }

      if (settingsRes.momo_provider) setMomoProvider(settingsRes.momo_provider);
      if (settingsRes.momo_number) {
        setMomoNumber(settingsRes.momo_number);
        const momoSplit = settingsRes.settlement_config?.splits?.find(s => s.destination === 'momo');
        if (momoSplit && settingsRes.momo_provider) {
          const providerConfig = COUNTRY_CONFIG[tenantCountry]?.momoProviders.find(p => p.code === settingsRes.momo_provider);
          setMomoAccountName(momoSplit.account_name || providerConfig?.name || 'Mobile Money');
          setMomoVerified(true);
        }
      }
    } catch (err) {
      if (!stale()) setLoadError(getErrorMessage(err));
    } finally {
      if (!stale()) setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSaveCountry = async () => {
    if (!selectedCountry) return;
    setSavingCountry(true);
    try {
      await tenantApi.updateProfile({ country: selectedCountry });
      toast.success('Country saved', { description: 'Your settlement options are updated.' });
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingCountry(false);
    }
  };

  const handleVerifyBank = async () => {
    const minLength = 10;
    const maxLength = country === 'GH' ? 20 : 10;
    if (!bankCode || !accountNumber || accountNumber.length < minLength || accountNumber.length > maxLength) {
      setBankVerifyError(country === 'GH' ? 'Enter a 10–20 character account number and choose a bank.' : 'Enter a 10-digit account number and choose a bank.');
      return;
    }
    setBankVerifyError('');
    const attempt = `${bankCode}:${accountNumber}`;
    lastBankAttemptRef.current = attempt;
    setVerifyingBank(true);
    setBankVerified(false);
    setAccountName('');
    try {
      const result = country === 'GH'
        ? await banksApi.resolveGhanaBankName(accountNumber, bankCode)
        : await banksApi.resolveAccountName(accountNumber, bankCode);
      // The user may have kept typing: ignore a result for a number that's no longer in the field.
      if (currentBankRef.current !== attempt) return;
      if (result.success && result.account_name) {
        setAccountName(result.account_name);
        setBankVerified(true);
      } else {
        setBankVerifyError("We couldn't find this account. Check the bank and account number.");
      }
    } catch (err) {
      if (currentBankRef.current === attempt) setBankVerifyError(getErrorMessage(err));
    } finally {
      setVerifyingBank(false);
    }
  };

  const handleVerifyMomo = async () => {
    if (!momoProvider || !momoNumber || momoNumber.length < 9) {
      setMomoVerifyError('Choose a provider and enter the full mobile money number.');
      return;
    }
    setMomoVerifyError('');
    const attempt = `${momoProvider}:${momoNumber}`;
    lastMomoAttemptRef.current = attempt;
    setVerifyingMomo(true);
    setMomoVerified(false);
    setMomoAccountName('');
    try {
      const result = await banksApi.resolveMomoName(momoNumber, momoProvider);
      if (currentMomoRef.current !== attempt) return;
      if (result.success && result.account_name) {
        setMomoAccountName(result.account_name);
        setMomoVerified(true);
      } else {
        setMomoVerifyError("We couldn't find this mobile money account. Check the provider and number.");
      }
    } catch (err) {
      if (currentMomoRef.current === attempt) setMomoVerifyError(getErrorMessage(err));
    } finally {
      setVerifyingMomo(false);
    }
  };

  const handleVerifyBankRef = useRef(handleVerifyBank);
  const handleVerifyMomoRef = useRef(handleVerifyMomo);
  useEffect(() => {
    handleVerifyBankRef.current = handleVerifyBank;
    handleVerifyMomoRef.current = handleVerifyMomo;
  });

  // Auto-verify bank once per (bank, number) pair; a failed lookup is not retried
  // automatically (the Verify button still works). Typing pauses for 800 ms first.
  useEffect(() => {
    currentBankRef.current = `${bankCode}:${accountNumber}`;
    const minLength = 10;
    const isComplete = (country === 'NG' && accountNumber.length === 10) || (country === 'GH' && accountNumber.length >= minLength);
    if (!canVerifyBank || !bankCode || !isComplete || bankVerified || verifyingBank) return;
    if (lastBankAttemptRef.current === `${bankCode}:${accountNumber}`) return;
    const timer = setTimeout(() => handleVerifyBankRef.current(), 800);
    return () => clearTimeout(timer);
  }, [bankCode, accountNumber, canVerifyBank, country, bankVerified, verifyingBank]);

  // Auto-verify MoMo, same rules
  useEffect(() => {
    currentMomoRef.current = `${momoProvider}:${momoNumber}`;
    if (!canVerifyMomo || !momoProvider || momoNumber.length < 9 || momoVerified || verifyingMomo) return;
    if (lastMomoAttemptRef.current === `${momoProvider}:${momoNumber}`) return;
    const timer = setTimeout(() => handleVerifyMomoRef.current(), 800);
    return () => clearTimeout(timer);
  }, [momoProvider, momoNumber, canVerifyMomo, momoVerified, verifyingMomo]);

  // Countries with only one fiat option (KE/UG: mobile money, NG: bank) never show the
  // toggle, so the destination comes from the country, not the toggle's default.
  const effectiveFiatDestination: 'bank' | 'momo' = !countryConfig?.hasBank ? 'momo' : !countryConfig?.hasMomo ? 'bank' : fiatDestination;

  const bankName = banks.find((b) => b.code === bankCode)?.name;
  const momoProviderName = countryConfig?.momoProviders.find((p) => p.code === momoProvider)?.name;
  const timingLabel = { instant: 'instantly', daily: 'once a day', weekly: 'once a week' }[payoutTiming];
  const settlementSummary =
    settlementMode === 'lightning'
      ? lightningDestination === 'external' && externalLightningAddress
        ? `Payments stay in bitcoin and go to ${externalLightningAddress}.`
        : 'Payments stay in bitcoin in your Bitspenda wallet.'
      : effectiveFiatDestination === 'momo'
        ? momoNumber
          ? `Payments convert to ${countryConfig?.currency} and go to ${momoProviderName ?? 'mobile money'} ••••${momoNumber.slice(-4)}, ${timingLabel}.`
          : `Payments convert to ${countryConfig?.currency}. Add a mobile money account to receive them.`
        : accountNumber
          ? `Payments convert to ${countryConfig?.currency} and go to ${bankName ?? 'your bank'} ••••${accountNumber.slice(-4)}, ${timingLabel}.`
          : `Payments convert to ${countryConfig?.currency}. Add a bank account to receive them.`;
  const isDirty =
    !!settings &&
    (settlementMode !== settings.settlement_mode ||
      (settlementMode === 'fiat' &&
        (payoutTiming !== (settings.settlement_config?.timing || 'instant') ||
          (bankCode || '') !== (settings.bank_code || '') ||
          (accountNumber || '') !== (settings.account_number || '') ||
          (momoProvider || '') !== (settings.momo_provider || '') ||
          (momoNumber || '') !== (settings.momo_number || ''))));

  const handleSaveSettings = async () => {
    const isBank = settlementMode === 'fiat' && effectiveFiatDestination === 'bank';
    const isMomo = settlementMode === 'fiat' && effectiveFiatDestination === 'momo';

    if (isBank && canVerifyBank && !bankVerified) {
      toast.error('Verify the bank account first', { description: 'We confirm the account holder before saving.' });
      return;
    }
    if (isMomo && canVerifyMomo && !momoVerified) {
      toast.error('Verify the mobile money account first', { description: 'We confirm the account holder before saving.' });
      return;
    }

    setSaving(true);
    try {
      const updated = await checkoutApi.updateCheckoutSettings({
        settlement_mode: settlementMode,
        settlement_config: {
          splits: settlementMode === 'lightning'
            ? [{ destination: 'lightning', percentage: 1.0 }]
            : isMomo
              ? [{ destination: 'momo', percentage: 1.0, momo_provider: momoProvider, momo_number: momoNumber }]
              : [{ destination: 'bank', percentage: 1.0, bank_code: bankCode, account_number: accountNumber, account_name: accountName }],
          timing: payoutTiming,
          min_payout_sats: 0,
        },
        fiat_currency: settlementMode === 'fiat' ? countryConfig?.currency : undefined,
        bank_code: isBank && bankCode ? bankCode : undefined,
        account_number: isBank && accountNumber ? accountNumber : undefined,
        account_name: isMomo ? momoAccountName : (isBank ? accountName : undefined),
        momo_provider: isMomo && momoProvider ? momoProvider : undefined,
        momo_number: isMomo && momoNumber ? momoNumber : undefined,
      });
      setSettings(updated);
      toast.success('Settlement settings saved', { description: settlementSummary });
    } catch (err) {
      toast.error("Couldn't save settlement settings", { description: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveExternalAddress = async () => {
    if (!externalAddressInput.trim()) return;
    setSavingExternalAddress(true);
    try {
      const result = await checkoutApi.updateExternalLightningAddress({ address: externalAddressInput.trim() });
      setExternalLightningAddress(result.external_lightning_address);
      toast.success('External wallet saved', { description: result.external_lightning_address });
    } catch (err) {
      toast.error("Couldn't save the external wallet", { description: getErrorMessage(err) });
    } finally {
      setSavingExternalAddress(false);
    }
  };

  const handleRemoveExternalAddress = async () => {
    setSavingExternalAddress(true);
    try {
      await checkoutApi.removeExternalLightningAddress();
      setExternalLightningAddress('');
      setExternalAddressInput('');
      setLightningDestination('platform');
      toast.success('External wallet removed', { description: 'Payments now settle to your Bitspenda wallet.' });
    } catch (err) {
      toast.error("Couldn't remove the external wallet", { description: getErrorMessage(err) });
    } finally {
      setSavingExternalAddress(false);
    }
  };

  const handleClaimLightningAddress = async () => {
    const addressToUse = lightningAddress || lightningAddressInput.trim().toLowerCase();
    if (!addressToUse) return;
    setSavingLightningAddress(true);
    try {
      const result = await checkoutApi.updateLightningAddress({ address: addressToUse });
      setLightningAddress(result.lightning_address);
      setLightningAddressEnabled(result.lightning_address_enabled);
      toast.success(lightningAddress ? 'Lightning Address enabled' : 'Lightning Address claimed', { description: `${result.lightning_address}@${DOMAIN}` });
    } catch (err) {
      toast.error("Couldn't update your Lightning Address", { description: getErrorMessage(err) });
    } finally {
      setSavingLightningAddress(false);
    }
  };

  const handleRemoveBankClick = () => { setVerifyAction('bank'); setShowVerifyDialog(true); };
  const handleRemoveMomoClick = () => { setVerifyAction('momo'); setShowVerifyDialog(true); };
  const handleRemoveLightningClick = () => { setVerifyAction('lightning'); setShowVerifyDialog(true); };

  const handleVerifiedRemove = async () => {
    if (verifyAction === 'bank') {
      setRemovingBank(true);
      try {
        // The API ignores omitted/null fields and overwrites all fiat fields on update,
        // so send explicit empty bank fields and keep the saved mobile money details.
        const updated = await checkoutApi.updateCheckoutSettings({
          bank_code: '', account_number: '', account_name: settings?.momo_number ? (settings.account_name ?? '') : '',
          momo_provider: settings?.momo_provider ?? '', momo_number: settings?.momo_number ?? '',
          fiat_currency: settings?.fiat_currency,
        });
        setSettings(updated);
        if (updated.account_number) {
          toast.error("The bank account is still saved", { description: 'Switch settlement to Bitcoin first, or contact support.' });
        } else {
          setAccountNumber(''); setBankCode(''); setAccountName(''); setBankVerified(false);
          lastBankAttemptRef.current = '';
          toast.success('Bank account removed');
        }
      } catch (err) { toast.error(getErrorMessage(err)); }
      finally { setRemovingBank(false); }
    } else if (verifyAction === 'momo') {
      setRemovingMomo(true);
      try {
        const updated = await checkoutApi.updateCheckoutSettings({
          momo_provider: '', momo_number: '',
          bank_code: settings?.bank_code ?? '', account_number: settings?.account_number ?? '',
          account_name: settings?.account_number ? (settings.account_name ?? '') : '',
          fiat_currency: settings?.fiat_currency,
        });
        setSettings(updated);
        if (updated.momo_number) {
          toast.error("The mobile money account is still saved", { description: 'Switch settlement to Bitcoin first, or contact support.' });
        } else {
          setMomoNumber(''); setMomoProvider(''); setMomoAccountName(''); setMomoVerified(false);
          lastMomoAttemptRef.current = '';
          toast.success('Mobile money account removed');
        }
      } catch (err) { toast.error(getErrorMessage(err)); }
      finally { setRemovingMomo(false); }
    } else if (verifyAction === 'lightning') {
      setSavingLightningAddress(true);
      try {
        await checkoutApi.disableLightningAddress();
        setLightningAddressEnabled(false);
        toast.success('Lightning Address disabled');
      } catch (err) { toast.error(getErrorMessage(err)); }
      finally { setSavingLightningAddress(false); }
    }
    setVerifyAction(null);
  };

  const copyAddress = async () => {
    if (lightningAddress) {
      try {
        await navigator.clipboard.writeText(`${lightningAddress}@${DOMAIN}`);
        setCopied(true);
        toast.success('Lightning Address copied');
        setTimeout(() => setCopied(false), 2000);
      } catch {
        toast.error("Couldn't copy", { description: 'Select the address and copy it manually.' });
      }
    }
  };

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <PageHeader title="Checkout settings" description="Choose how you get paid for checkout payments." />
        <div className="grid gap-6 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <Card key={i} className="space-y-4 p-6 shadow-card">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </Card>
          ))}
        </div>
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="space-y-6">
        <PageHeader title="Checkout settings" description="Choose how you get paid for checkout payments." />
        <Card className="shadow-card"><ErrorState message={loadError} onRetry={loadData} /></Card>
      </div>
    );
  }

  // Country selection
  if (needsCountry) {
    return (
      <div className="space-y-6">
        <PageHeader title="Checkout settings" description="Choose how you get paid for checkout payments." />
        <Card className="shadow-card">
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-center gap-3">
              <Globe className="h-5 w-5 text-muted-foreground" />
              <div>
                <h2 className="font-medium">Select Your Country</h2>
                <p className="text-sm text-muted-foreground">This determines your settlement options</p>
              </div>
            </div>
            <div className="space-y-2">
              {Object.entries(COUNTRY_CONFIG).map(([code, config]) => (
                <button
                  key={code}
                  onClick={() => setSelectedCountry(code)}
                  className={cn(
                    'w-full flex items-center gap-3 p-3 rounded-lg border text-left',
                    selectedCountry === code ? 'border-primary bg-brand-subtle' : 'border-border hover:bg-muted/50'
                  )}
                >
                  <span className="text-xl">{config.flag}</span>
                  <div className="flex-1">
                    <div className="font-medium">{config.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {config.hasBank && config.hasMomo ? `Bank & Mobile Money (${config.currency})` :
                       config.hasBank ? `Bank Transfer (${config.currency})` : `Mobile Money (${config.currency})`}
                    </div>
                  </div>
                  {selectedCountry === code && <Check className="h-4 w-4 text-brand-text" />}
                </button>
              ))}
            </div>
            <Button onClick={handleSaveCountry} disabled={!selectedCountry || savingCountry} className="w-full">
              {savingCountry ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Continue
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const resetBank = () => { setBankVerified(false); setAccountName(''); setBankVerifyError(''); };
  const resetMomo = () => { setMomoVerified(false); setMomoAccountName(''); setMomoVerifyError(''); };

  return (
    <div className="space-y-6 pb-24">
      <PageHeader
        title="Checkout settings"
        description="Choose how you get paid for checkout payments, and where the money goes."
        actions={
          <>
            {countryConfig && (
              <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium">
                <span aria-hidden="true">{countryConfig.flag}</span>
                {countryConfig.name} · {countryConfig.currency}
              </span>
            )}
            {settings?.is_enabled && <StatusBadge status="active" label="Checkout active" />}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Settlement */}
        <Card className="self-start overflow-hidden shadow-card lg:col-span-2">
          <SettingsSection
            step={1}
            title="How do you want to be paid?"
            description="You can change this at any time. It applies to new payments."
          >
            <div role="radiogroup" aria-label="Settlement currency" className="grid gap-3 sm:grid-cols-2">
              <ChoiceCard
                selected={settlementMode === 'lightning'}
                onSelect={() => setSettlementMode('lightning')}
                icon={<Zap />}
                title="Keep as Bitcoin"
                badge="0% fees"
                description="Payments stay in bitcoin. Settles instantly over Lightning."
              />
              <ChoiceCard
                selected={settlementMode === 'fiat'}
                onSelect={() => setSettlementMode('fiat')}
                icon={<Building2 />}
                title={`Convert to ${countryConfig?.currency ?? 'local currency'}`}
                badge="1.5% fee"
                description={`Paid out in ${countryConfig?.currency ?? 'local currency'} to ${countryConfig?.hasBank && countryConfig?.hasMomo ? 'a bank or mobile money account' : countryConfig?.hasBank ? 'a bank account' : 'a mobile money account'}.`}
              />
            </div>
          </SettingsSection>

          <SettingsSection
            step={2}
            title={settlementMode === 'lightning' ? 'Where should the bitcoin go?' : 'Where should we send the money?'}
            description={settlementMode === 'lightning' ? 'Keep it in your Bitspenda wallet or forward it to a wallet you control.' : 'We verify the account holder before the first payout.'}
          >
            {settlementMode === 'lightning' ? (
              <div className="space-y-4">
                <div role="radiogroup" aria-label="Bitcoin destination" className="grid gap-3 sm:grid-cols-2">
                  <ChoiceCard compact selected={lightningDestination === 'platform'} onSelect={() => setLightningDestination('platform')} icon={<Wallet />} title="Bitspenda wallet" description="Spend, send or withdraw from your wallet." />
                  <ChoiceCard compact selected={lightningDestination === 'external'} onSelect={() => setLightningDestination('external')} icon={<Send />} title="External wallet" description="Forward each payment to your own Lightning address." />
                </div>
                {lightningDestination === 'external' && (
                  externalLightningAddress ? (
                    <SavedAccount
                      icon={<Zap />}
                      title={externalLightningAddress}
                      subtitle="External Lightning address"
                      action={
                        <Button variant="ghost" size="sm" onClick={handleRemoveExternalAddress} disabled={savingExternalAddress}>
                          {savingExternalAddress ? <Loader2 aria-label="Removing" className="h-4 w-4 animate-spin" /> : 'Remove'}
                        </Button>
                      }
                    />
                  ) : (
                    <div className="space-y-2">
                      <Label htmlFor="external-address">Your Lightning address</Label>
                      <div className="flex gap-2">
                        <Input id="external-address" type="email" value={externalAddressInput} onChange={(e) => setExternalAddressInput(e.target.value)} placeholder="you@wallet.com" className="font-mono" autoComplete="off" />
                        <Button variant="outline" onClick={handleSaveExternalAddress} disabled={!externalAddressInput.trim() || savingExternalAddress}>
                          {savingExternalAddress ? <Loader2 aria-label="Saving" className="h-4 w-4 animate-spin" /> : 'Save'}
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">Works with Phoenix, Wallet of Satoshi, Zeus and other Lightning wallets.</p>
                    </div>
                  )
                )}
              </div>
            ) : countryConfig ? (
              <div className="space-y-5">
                {countryConfig.hasBank && countryConfig.hasMomo && (
                  <div className="inline-flex rounded-lg bg-muted p-1" role="group" aria-label="Payout method">
                    {([['bank', 'Bank', Building2], ['momo', 'Mobile Money', Smartphone]] as const).map(([value, label, Icon]) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={fiatDestination === value}
                        onClick={() => setFiatDestination(value)}
                        className={cn(
                          'flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
                          fiatDestination === value ? 'bg-card text-foreground shadow-card' : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <Icon aria-hidden="true" className="h-4 w-4" />
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                {effectiveFiatDestination === 'bank' ? (
                  bankVerified && accountName ? (
                    <SavedAccount
                      icon={<CheckCircle />}
                      tone="positive"
                      title={accountName}
                      subtitle={`${bankName ?? 'Bank'} · ••••${accountNumber.slice(-4)}`}
                      action={
                        <Button variant="ghost" size="sm" onClick={handleRemoveBankClick} disabled={removingBank}>
                          {removingBank ? <Loader2 aria-label="Removing" className="h-4 w-4 animate-spin" /> : settings?.account_number ? 'Remove' : 'Change'}
                        </Button>
                      }
                    />
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <span className="text-sm font-medium">Bank</span>
                        <BankSelector banks={banks} loading={loadingBanks} selectedCode={bankCode} onSelect={(c) => { setBankCode(c); resetBank(); }} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="bank-account-number">Account number</Label>
                        <Input
                          id="bank-account-number"
                          value={accountNumber}
                          onChange={(e) => {
                            const v = country === 'GH' ? e.target.value.replace(/[^a-zA-Z0-9]/g, '') : e.target.value.replace(/\D/g, '');
                            setAccountNumber(v);
                            resetBank();
                          }}
                          placeholder={country === 'GH' ? 'Account number' : '0123456789'}
                          aria-label="Bank account number"
                          aria-invalid={!!bankVerifyError}
                          aria-describedby="bank-account-status"
                          inputMode={country === 'GH' ? 'text' : 'numeric'}
                          maxLength={country === 'GH' ? 20 : 10}
                          className="font-mono"
                        />
                      </div>
                      <VerifyStatus
                        id="bank-account-status"
                        verifying={verifyingBank}
                        error={bankVerifyError}
                        canVerify={canVerifyBank}
                        onRetry={handleVerifyBank}
                        hint={country === 'GH' ? 'We look up the account holder as soon as you finish typing.' : 'Enter the 10-digit NUBAN. We look up the account holder automatically.'}
                      />
                    </div>
                  )
                ) : momoVerified && momoAccountName ? (
                  <SavedAccount
                    icon={<CheckCircle />}
                    tone="positive"
                    title={momoAccountName}
                    subtitle={`${momoProviderName ?? 'Mobile money'} · ••••${momoNumber.slice(-4)}`}
                    action={
                      <Button variant="ghost" size="sm" onClick={handleRemoveMomoClick} disabled={removingMomo}>
                        {removingMomo ? <Loader2 aria-label="Removing" className="h-4 w-4 animate-spin" /> : settings?.momo_number ? 'Remove' : 'Change'}
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <span className="text-sm font-medium">Provider</span>
                      <ProviderSelector providers={countryConfig.momoProviders} selectedCode={momoProvider} onSelect={(c) => { setMomoProvider(c); resetMomo(); }} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="momo-number">Mobile money number</Label>
                      <Input
                        id="momo-number"
                        value={momoNumber}
                        onChange={(e) => { setMomoNumber(e.target.value.replace(/[^\d+]/g, '')); resetMomo(); }}
                        placeholder="0241234567"
                        aria-label="Mobile money number"
                        aria-invalid={!!momoVerifyError}
                        aria-describedby="momo-status"
                        inputMode="tel"
                        className="font-mono"
                      />
                    </div>
                    <VerifyStatus
                      id="momo-status"
                      verifying={verifyingMomo}
                      error={momoVerifyError}
                      canVerify={canVerifyMomo}
                      onRetry={handleVerifyMomo}
                      hint={canVerifyMomo ? 'We look up the account holder as soon as you finish typing.' : 'Double-check the number: payouts go to it directly.'}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-sm font-medium" id="timing-label">Payout timing</p>
                  <div role="group" aria-labelledby="timing-label" className="grid grid-cols-3 gap-2">
                    {([
                      ['instant', 'Instant', 'After each payment'],
                      ['daily', 'Daily', 'Once a day'],
                      ['weekly', 'Weekly', 'Once a week'],
                    ] as const).map(([value, label, hint]) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={payoutTiming === value}
                        onClick={() => setPayoutTiming(value)}
                        className={cn(
                          'rounded-lg border p-3 text-left transition-colors',
                          payoutTiming === value ? 'border-brand/60 bg-brand-subtle' : 'border-border hover:bg-muted/50',
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-sm font-medium">
                          <Clock aria-hidden="true" className={cn('h-3.5 w-3.5', payoutTiming === value ? 'text-brand-text' : 'text-muted-foreground')} />
                          {label}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </SettingsSection>

          {/* Summary + save */}
          <div className="sticky bottom-0 flex flex-col gap-3 border-t bg-card/95 px-6 py-4 backdrop-blur sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-foreground" aria-live="polite">{settlementSummary}</p>
              {isDirty && <p className="mt-0.5 text-xs font-medium text-warning">You have unsaved changes</p>}
            </div>
            <Button onClick={handleSaveSettings} disabled={saving || !isDirty} className="sm:min-w-40">
              {saving ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Check aria-hidden="true" className="h-4 w-4" />}
              {saving ? 'Saving…' : 'Save Settings'}
            </Button>
          </div>
        </Card>

        <div className="space-y-6 self-start">
          {/* Lightning Address */}
          <Card className="shadow-card">
            <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
              <div>
                <h2 className="font-heading text-base font-semibold">Lightning Address</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">A simple address any wallet can pay.</p>
              </div>
              {lightningAddress && <StatusBadge status={lightningAddressEnabled ? 'active' : 'inactive'} label={lightningAddressEnabled ? 'Active' : 'Disabled'} />}
            </div>
            <div className="space-y-4 p-5">
              {lightningAddress ? (
                <>
                  <button
                    type="button"
                    onClick={copyAddress}
                    aria-label={`Copy ${lightningAddress}@${DOMAIN}`}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border bg-muted/40 p-3 text-left transition-colors hover:bg-muted"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Zap aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-text" />
                      <span className="truncate font-mono text-sm">{lightningAddress}@{DOMAIN}</span>
                    </span>
                    {copied ? <Check aria-hidden="true" className="h-4 w-4 text-positive" /> : <Copy aria-hidden="true" className="h-4 w-4 text-muted-foreground" />}
                  </button>
                  {lightningAddressEnabled ? (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1" onClick={() => setShowSticker(true)}>
                        <Printer aria-hidden="true" className="h-4 w-4" />
                        Print sticker
                      </Button>
                      <Button variant="ghost" size="sm" onClick={handleRemoveLightningClick} disabled={savingLightningAddress} className="text-negative hover:bg-negative-subtle">
                        {savingLightningAddress ? <Loader2 aria-label="Disabling" className="h-4 w-4 animate-spin" /> : 'Disable'}
                      </Button>
                    </div>
                  ) : (
                    <Button onClick={handleClaimLightningAddress} disabled={savingLightningAddress} className="w-full">
                      {savingLightningAddress ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Zap aria-hidden="true" className="h-4 w-4" />}
                      Enable address
                    </Button>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <Label htmlFor="ln-address">Choose your address</Label>
                  <div className="flex">
                    <Input
                      id="ln-address"
                      value={lightningAddressInput}
                      onChange={(e) => setLightningAddressInput(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))}
                      placeholder="yourname"
                      className="rounded-r-none font-mono"
                      aria-describedby="ln-address-hint"
                    />
                    <span className="flex items-center rounded-r-md border border-l-0 border-input bg-muted px-3 text-sm text-muted-foreground">@{DOMAIN}</span>
                  </div>
                  <p id="ln-address-hint" className="text-xs text-muted-foreground">Lowercase letters and numbers only.</p>
                  <Button onClick={handleClaimLightningAddress} disabled={!lightningAddressInput.trim() || savingLightningAddress} className="w-full">
                    {savingLightningAddress ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Zap aria-hidden="true" className="h-4 w-4" />}
                    Claim address
                  </Button>
                </div>
              )}
              <p className="text-xs text-muted-foreground">Share it on receipts, business cards or social media. Works with Phoenix, Zeus, Cash App and more.</p>
            </div>
          </Card>

          {/* Fees explainer */}
          <Card className="shadow-card">
            <div className="border-b px-5 py-4">
              <h2 className="font-heading text-base font-semibold">Fees and timing</h2>
            </div>
            <dl className="divide-y px-5 text-sm">
              <div className="flex items-center justify-between py-3">
                <dt className="text-muted-foreground">Keep as Bitcoin</dt>
                <dd className="num font-medium">0% · instant</dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-muted-foreground">Convert to {countryConfig?.currency ?? 'local currency'}</dt>
                <dd className="num font-medium">1.5% per payout</dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-muted-foreground">Daily / weekly payouts</dt>
                <dd className="font-medium">Batched, same fee</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      {showSticker && lightningAddress && (
        <PrintableSticker lightningAddress={lightningAddress} businessName={businessName || lightningAddress} onClose={() => setShowSticker(false)} />
      )}

      <VerificationDialog
        isOpen={showVerifyDialog}
        onClose={() => { setShowVerifyDialog(false); setVerifyAction(null); }}
        onVerified={handleVerifiedRemove}
        title={verifyAction === 'bank' ? 'Remove bank account' : verifyAction === 'momo' ? 'Remove mobile money account' : 'Disable Lightning Address'}
        description={verifyAction === 'lightning' ? 'Verify your identity to disable your Lightning Address.' : 'Verify your identity to remove this payout account.'}
        mfaStatus={mfaStatus}
        actionText={verifyAction === 'lightning' ? 'Verify and disable' : 'Verify and remove'}
      />
    </div>
  );
}

function SettingsSection({ step, title, description, children }: { step: number; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="border-b px-6 py-6 last:border-b-0">
      <div className="mb-4 flex gap-3">
        <span aria-hidden="true" className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{step}</span>
        <div>
          <h2 className="font-heading text-base font-semibold leading-6">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      <div className="sm:pl-9">{children}</div>
    </section>
  );
}

function ChoiceCard({ selected, onSelect, icon, title, description, badge, compact }: {
  selected: boolean; onSelect: () => void; icon: React.ReactNode; title: string; description: string; badge?: string; compact?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'relative flex w-full gap-3 rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        compact ? 'p-3' : 'p-4',
        selected ? 'border-brand/60 bg-brand-subtle' : 'border-border hover:border-input hover:bg-muted/40',
      )}
    >
      <span aria-hidden="true" className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg [&_svg]:h-4 [&_svg]:w-4', selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{title}</span>
          {badge && <span className="num rounded-full bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-border">{badge}</span>}
        </span>
        <span className="mt-1 block text-xs text-muted-foreground">{description}</span>
      </span>
      <span aria-hidden="true" className={cn('absolute right-3 top-3 hidden h-4 w-4 rounded-full border-2', selected ? 'border-primary bg-primary' : 'border-input')} />
    </button>
  );
}

function SavedAccount({ icon, title, subtitle, action, tone }: { icon: React.ReactNode; title: string; subtitle: string; action?: React.ReactNode; tone?: 'positive' }) {
  return (
    <div className={cn('flex items-center justify-between gap-3 rounded-xl border p-4', tone === 'positive' ? 'border-positive/25 bg-positive-subtle' : 'bg-muted/40')}>
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card [&_svg]:h-4 [&_svg]:w-4', tone === 'positive' ? 'text-positive' : 'text-brand-text')}>{icon}</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{title}</p>
          <p className="num truncate text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

function VerifyStatus({ id, verifying, error, canVerify, onRetry, hint }: { id: string; verifying: boolean; error: string; canVerify: boolean; onRetry: () => void; hint: string }) {
  return (
    <div id={id} className="sm:col-span-2" aria-live="polite">
      {verifying ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          Looking up the account holder…
        </p>
      ) : error ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-negative/25 bg-negative-subtle px-3 py-2 text-sm text-negative-subtle-foreground">
          <span>{error}</span>
          {canVerify && <Button type="button" variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
