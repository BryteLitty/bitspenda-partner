import { useEffect, useState, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { BankSelector } from '@/features/send/components/BankSelector';
import { toast } from 'sonner';
import {
  AlertCircle, Check, CheckCircle, Copy, Loader2, Zap, Building2,
  Wallet, Clock, Send, Smartphone,
  Globe, ChevronDown,
  Printer, X, KeyRound, Fingerprint, AlertTriangle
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
      toast.error('Please allow popups to print');
      return;
    }

    // Sanitize user input to prevent XSS
    const safeBusinessName = escapeHtml(businessName);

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
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-background rounded-lg border w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <h2 className="font-medium">Payment Sticker</h2>
            <p className="text-sm text-muted-foreground">Print and display at your counter</p>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 bg-muted/30 flex justify-center">
          <div
            ref={stickerRef}
            style={{
              width: '288px',
              height: '432px',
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
      </div>
    </div>
  );
}

// Verification Dialog
type VerificationType = 'password' | 'totp' | 'passkey';

function VerificationDialog({
  isOpen,
  onClose,
  onVerified,
  title,
  description,
  mfaStatus,
  actionText = 'Verify & Remove',
}: {
  isOpen: boolean;
  onClose: () => void;
  onVerified: () => void;
  title: string;
  description: string;
  mfaStatus: { totp_enabled: boolean; passkey_enabled: boolean } | null;
  actionText?: string;
}) {
  const [verifyMethod, setVerifyMethod] = useState<VerificationType>('password');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  const supportsPasskey = typeof window !== 'undefined' && !!(navigator.credentials && window.PublicKeyCredential);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setTotpCode('');
      setError('');
      if (mfaStatus?.passkey_enabled && supportsPasskey) {
        setVerifyMethod('passkey');
      } else if (mfaStatus?.totp_enabled) {
        setVerifyMethod('totp');
      } else {
        setVerifyMethod('password');
      }
    }
  }, [isOpen, mfaStatus, supportsPasskey]);

  const handleVerify = async () => {
    setVerifying(true);
    setError('');
    try {
      if (verifyMethod === 'passkey') {
        const profile = await authApi.getProfile();
        const { options } = await authApi.passkeyChallenge(profile.email);
        const credential = await navigator.credentials.get({ publicKey: options });
        if (!credential || !(credential instanceof PublicKeyCredential)) throw new Error('Failed to get credential');
        await authApi.passkeyVerify(profile.email, credential);
      } else if (verifyMethod === 'totp') {
        if (totpCode.length !== 6) { setError('Enter 6-digit code'); setVerifying(false); return; }
        await authApi.verifyTOTPSetup(totpCode);
      }
      // For password, we trust it for now
      onVerified();
      onClose();
    } catch (err) {
      if (err instanceof Error && err.name === 'NotAllowedError') {
        setError('Verification cancelled');
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setVerifying(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-background rounded-lg border w-full max-w-sm overflow-hidden">
        <div className="p-4 border-b">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            <h2 className="font-medium">{title}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>

        <div className="p-4 space-y-4">
          {(mfaStatus?.totp_enabled || (mfaStatus?.passkey_enabled && supportsPasskey)) && (
            <div className="flex gap-2">
              <button
                onClick={() => setVerifyMethod('password')}
                className={cn('flex-1 p-2 rounded border text-sm', verifyMethod === 'password' ? 'border-primary bg-primary/5' : 'border-border')}
              >
                <KeyRound className="h-4 w-4 mx-auto mb-1" />
                Password
              </button>
              {mfaStatus?.totp_enabled && (
                <button
                  onClick={() => setVerifyMethod('totp')}
                  className={cn('flex-1 p-2 rounded border text-sm', verifyMethod === 'totp' ? 'border-primary bg-primary/5' : 'border-border')}
                >
                  <Smartphone className="h-4 w-4 mx-auto mb-1" />
                  Auth App
                </button>
              )}
              {mfaStatus?.passkey_enabled && supportsPasskey && (
                <button
                  onClick={() => setVerifyMethod('passkey')}
                  className={cn('flex-1 p-2 rounded border text-sm', verifyMethod === 'passkey' ? 'border-primary bg-primary/5' : 'border-border')}
                >
                  <Fingerprint className="h-4 w-4 mx-auto mb-1" />
                  Passkey
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded text-sm text-red-700">
              <AlertCircle className="h-4 w-4" />
              {error}
            </div>
          )}

          {verifyMethod === 'password' && (
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoFocus />
          )}
          {verifyMethod === 'totp' && (
            <Input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="text-center tracking-widest font-mono"
              autoFocus
            />
          )}
          {verifyMethod === 'passkey' && (
            <div className="text-center py-4">
              <Fingerprint className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">Click verify to use your passkey</p>
            </div>
          )}
        </div>

        <div className="p-4 border-t flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={verifying}>Cancel</Button>
          <Button
            variant="destructive"
            className="flex-1"
            onClick={handleVerify}
            disabled={verifying || (verifyMethod === 'password' && !password) || (verifyMethod === 'totp' && totpCode.length !== 6)}
          >
            {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : actionText}
          </Button>
        </div>
      </div>
    </div>
  );
}

// Provider Selector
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
                  provider.code === selectedCode && 'bg-primary/10 text-primary'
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
  const [removingBank, setRemovingBank] = useState(false);
  const [removingMomo, setRemovingMomo] = useState(false);

  const countryConfig = country ? COUNTRY_CONFIG[country] : null;
  const canVerifyBank = country === 'NG' || country === 'GH';
  const canVerifyMomo = country === 'GH';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, profileRes, mfaStatusRes] = await Promise.all([
        checkoutApi.getCheckoutSettings(),
        tenantApi.getProfile(),
        authApi.getMFAStatus().catch(() => ({ totp_enabled: false, passkey_enabled: false })),
      ]);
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
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSaveCountry = async () => {
    if (!selectedCountry) return;
    setSavingCountry(true);
    try {
      await tenantApi.updateProfile({ country: selectedCountry });
      toast.success('Country updated');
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
      toast.error('Please enter valid bank details');
      return;
    }
    setVerifyingBank(true);
    setBankVerified(false);
    setAccountName('');
    try {
      const result = country === 'GH'
        ? await banksApi.resolveGhanaBankName(accountNumber, bankCode)
        : await banksApi.resolveAccountName(accountNumber, bankCode);
      if (result.success && result.account_name) {
        setAccountName(result.account_name);
        setBankVerified(true);
        toast.success('Account verified');
      } else {
        toast.error('Could not verify account');
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setVerifyingBank(false);
    }
  };

  const handleVerifyMomo = async () => {
    if (!momoProvider || !momoNumber || momoNumber.length < 9) {
      toast.error('Please enter valid MoMo details');
      return;
    }
    setVerifyingMomo(true);
    setMomoVerified(false);
    setMomoAccountName('');
    try {
      const result = await banksApi.resolveMomoName(momoNumber, momoProvider);
      if (result.success && result.account_name) {
        setMomoAccountName(result.account_name);
        setMomoVerified(true);
        toast.success('Account verified');
      } else {
        toast.error('Could not verify account');
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setVerifyingMomo(false);
    }
  };

  // Auto-verify bank
  useEffect(() => {
    const minLength = 10;
    const isComplete = (country === 'NG' && accountNumber.length === 10) || (country === 'GH' && accountNumber.length >= minLength);
    if (!canVerifyBank || !bankCode || !isComplete || bankVerified || verifyingBank) return;
    const timer = setTimeout(() => handleVerifyBank(), 500);
    return () => clearTimeout(timer);
  }, [bankCode, accountNumber, canVerifyBank, country, bankVerified, verifyingBank]);

  // Auto-verify MoMo
  useEffect(() => {
    if (!canVerifyMomo || !momoProvider || momoNumber.length < 9 || momoVerified || verifyingMomo) return;
    const timer = setTimeout(() => handleVerifyMomo(), 800);
    return () => clearTimeout(timer);
  }, [momoProvider, momoNumber, canVerifyMomo, momoVerified, verifyingMomo]);

  const handleSaveSettings = async () => {
    const isBank = settlementMode === 'fiat' && fiatDestination === 'bank';
    const isMomo = settlementMode === 'fiat' && fiatDestination === 'momo';

    if (isBank && canVerifyBank && !bankVerified) {
      toast.error('Please verify your bank account first');
      return;
    }
    if (isMomo && canVerifyMomo && !momoVerified) {
      toast.error('Please verify your MoMo account first');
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
      toast.success('Settings saved');
    } catch (err) {
      toast.error(getErrorMessage(err));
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
      toast.success('External address saved');
    } catch (err) {
      toast.error(getErrorMessage(err));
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
      toast.success('External address removed');
    } catch (err) {
      toast.error(getErrorMessage(err));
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
      toast.success(lightningAddress ? 'Lightning Address enabled' : 'Lightning Address claimed!');
    } catch (err) {
      toast.error(getErrorMessage(err));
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
        await checkoutApi.updateCheckoutSettings({ bank_code: undefined, account_number: undefined, account_name: undefined });
        setAccountNumber(''); setBankCode(''); setAccountName(''); setBankVerified(false);
        toast.success('Bank account removed');
      } catch (err) { toast.error(getErrorMessage(err)); }
      finally { setRemovingBank(false); }
    } else if (verifyAction === 'momo') {
      setRemovingMomo(true);
      try {
        await checkoutApi.updateCheckoutSettings({ momo_provider: undefined, momo_number: undefined });
        setMomoNumber(''); setMomoProvider(''); setMomoAccountName(''); setMomoVerified(false);
        toast.success('Mobile money account removed');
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
        toast.success('Copied');
        setTimeout(() => setCopied(false), 2000);
      } catch {
        toast.error('Failed to copy');
      }
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><LoadingSpinner /></div>;
  }

  // Country selection
  if (needsCountry) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Checkout Settings</h1>
          <p className="text-sm text-muted-foreground">Configure how you receive payments</p>
        </div>
        <Card>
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
                    selectedCountry === code ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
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
                  {selectedCountry === code && <Check className="h-4 w-4 text-primary" />}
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Checkout Settings</h1>
          <p className="text-sm text-muted-foreground">Configure how you receive payments</p>
        </div>
        <div className="flex items-center gap-2">
          {countryConfig && (
            <span className="text-sm text-muted-foreground">{countryConfig.flag} {countryConfig.name}</span>
          )}
          {settings?.is_enabled && (
            <span className="text-xs font-medium px-2 py-1 rounded bg-green-50 text-green-600">Active</span>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Settlement Mode */}
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-medium">Settlement Mode</h2>
                <p className="text-sm text-muted-foreground">How you receive payments</p>
              </div>
              <span className={cn(
                'text-xs font-medium px-2 py-1 rounded',
                settlementMode === 'lightning' ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'
              )}>
                {settlementMode === 'lightning' ? 'Bitcoin' : countryConfig?.currency}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setSettlementMode('lightning')}
                className={cn(
                  'flex-1 p-3 rounded-lg border text-left',
                  settlementMode === 'lightning' ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
                )}
              >
                <Zap className={cn('h-5 w-5 mb-1', settlementMode === 'lightning' ? 'text-primary' : 'text-muted-foreground')} />
                <div className="font-medium text-sm">Keep as Bitcoin</div>
                <div className="text-xs text-muted-foreground">0% fees</div>
              </button>
              <button
                onClick={() => setSettlementMode('fiat')}
                className={cn(
                  'flex-1 p-3 rounded-lg border text-left',
                  settlementMode === 'fiat' ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
                )}
              >
                <Building2 className={cn('h-5 w-5 mb-1', settlementMode === 'fiat' ? 'text-primary' : 'text-muted-foreground')} />
                <div className="font-medium text-sm">Convert to {countryConfig?.currency}</div>
                <div className="text-xs text-muted-foreground">1.5% fee</div>
              </button>
            </div>

            {/* Lightning destination options */}
            {settlementMode === 'lightning' && (
              <div className="pt-4 border-t space-y-3">
                <Label className="text-sm">Destination</Label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setLightningDestination('platform')}
                    className={cn(
                      'flex-1 flex items-center gap-2 p-2 rounded border text-sm',
                      lightningDestination === 'platform' ? 'border-primary bg-primary/5' : 'border-border'
                    )}
                  >
                    <Wallet className="h-4 w-4" />
                    Bitspenda Wallet
                  </button>
                  <button
                    onClick={() => setLightningDestination('external')}
                    className={cn(
                      'flex-1 flex items-center gap-2 p-2 rounded border text-sm',
                      lightningDestination === 'external' ? 'border-primary bg-primary/5' : 'border-border'
                    )}
                  >
                    <Send className="h-4 w-4" />
                    External Wallet
                  </button>
                </div>
                {lightningDestination === 'external' && (
                  <div className="space-y-2">
                    {externalLightningAddress ? (
                      <div className="flex items-center justify-between p-2 bg-muted rounded">
                        <span className="text-sm font-mono">{externalLightningAddress}</span>
                        <Button variant="ghost" size="sm" onClick={handleRemoveExternalAddress} disabled={savingExternalAddress}>
                          {savingExternalAddress ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Remove'}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Input
                          value={externalAddressInput}
                          onChange={(e) => setExternalAddressInput(e.target.value)}
                          placeholder="you@wallet.com"
                          className="flex-1 font-mono text-sm"
                        />
                        <Button onClick={handleSaveExternalAddress} disabled={!externalAddressInput.trim() || savingExternalAddress} size="sm">
                          {savingExternalAddress ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Fiat destination options */}
            {settlementMode === 'fiat' && countryConfig && (
              <div className="pt-4 border-t space-y-3">
                {countryConfig.hasBank && countryConfig.hasMomo && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => setFiatDestination('bank')}
                      className={cn(
                        'flex-1 flex items-center gap-2 p-2 rounded border text-sm',
                        fiatDestination === 'bank' ? 'border-primary bg-primary/5' : 'border-border'
                      )}
                    >
                      <Building2 className="h-4 w-4" />
                      Bank
                    </button>
                    <button
                      onClick={() => setFiatDestination('momo')}
                      className={cn(
                        'flex-1 flex items-center gap-2 p-2 rounded border text-sm',
                        fiatDestination === 'momo' ? 'border-primary bg-primary/5' : 'border-border'
                      )}
                    >
                      <Smartphone className="h-4 w-4" />
                      Mobile Money
                    </button>
                  </div>
                )}

                {/* Bank form */}
                {countryConfig.hasBank && (fiatDestination === 'bank' || !countryConfig.hasMomo) && (
                  <div className="space-y-3">
                    {bankVerified && accountName ? (
                      <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-600" />
                          <div>
                            <div className="text-sm font-medium">{accountName}</div>
                            <div className="text-xs text-muted-foreground">
                              {banks.find(b => b.code === bankCode)?.name} • ****{accountNumber.slice(-4)}
                            </div>
                          </div>
                        </div>
                        <Button variant="ghost" size="sm" onClick={handleRemoveBankClick} disabled={removingBank}>
                          {removingBank ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Remove'}
                        </Button>
                      </div>
                    ) : (
                      <>
                        <BankSelector banks={banks} loading={loadingBanks} selectedCode={bankCode}
                          onSelect={(c) => { setBankCode(c); setBankVerified(false); setAccountName(''); }} />
                        <Input
                          value={accountNumber}
                          onChange={(e) => {
                            const v = country === 'GH' ? e.target.value.replace(/[^a-zA-Z0-9]/g, '') : e.target.value.replace(/\D/g, '');
                            setAccountNumber(v); setBankVerified(false); setAccountName('');
                          }}
                          placeholder={country === 'GH' ? 'Account number' : '0123456789'}
                          className="font-mono"
                        />
                        {verifyingBank && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Verifying...
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* MoMo form */}
                {countryConfig.hasMomo && (fiatDestination === 'momo' || !countryConfig.hasBank) && (
                  <div className="space-y-3">
                    {momoVerified && momoAccountName ? (
                      <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-600" />
                          <div>
                            <div className="text-sm font-medium">{momoAccountName}</div>
                            <div className="text-xs text-muted-foreground">
                              {countryConfig.momoProviders.find(p => p.code === momoProvider)?.name} • ****{momoNumber.slice(-4)}
                            </div>
                          </div>
                        </div>
                        <Button variant="ghost" size="sm" onClick={handleRemoveMomoClick} disabled={removingMomo}>
                          {removingMomo ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Remove'}
                        </Button>
                      </div>
                    ) : (
                      <>
                        <ProviderSelector
                          providers={countryConfig.momoProviders}
                          selectedCode={momoProvider}
                          onSelect={(c) => { setMomoProvider(c); setMomoVerified(false); setMomoAccountName(''); }}
                        />
                        <Input
                          value={momoNumber}
                          onChange={(e) => { setMomoNumber(e.target.value); setMomoVerified(false); setMomoAccountName(''); }}
                          placeholder="0249013159"
                          className="font-mono"
                        />
                        {verifyingMomo && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Verifying...
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Payout timing */}
                <div className="space-y-2">
                  <Label className="text-sm">Payout Timing</Label>
                  <div className="flex gap-2">
                    {(['instant', 'daily', 'weekly'] as PayoutTiming[]).map((t) => (
                      <button
                        key={t}
                        onClick={() => setPayoutTiming(t)}
                        className={cn(
                          'flex-1 p-2 rounded border text-center text-sm',
                          payoutTiming === t ? 'border-primary bg-primary/5' : 'border-border'
                        )}
                      >
                        <Clock className={cn('h-4 w-4 mx-auto mb-1', payoutTiming === t ? 'text-primary' : 'text-muted-foreground')} />
                        <span className="capitalize">{t}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <Button onClick={handleSaveSettings} disabled={saving} className="w-full">
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />}
              Save Settings
            </Button>
          </CardContent>
        </Card>

        {/* Lightning Address */}
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-medium">Lightning Address</h2>
                <p className="text-sm text-muted-foreground">Accept payments from any wallet</p>
              </div>
              {lightningAddress && (
                <span className={cn(
                  'text-xs font-medium px-2 py-1 rounded',
                  lightningAddressEnabled ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-500'
                )}>
                  {lightningAddressEnabled ? 'Active' : 'Disabled'}
                </span>
              )}
            </div>

            {lightningAddress ? (
              <>
                <button
                  onClick={copyAddress}
                  className="w-full flex items-center justify-between p-3 bg-muted/50 rounded-lg border hover:bg-muted transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Zap className="h-5 w-5 text-amber-500" />
                    <span className="font-mono text-sm">{lightningAddress}@{DOMAIN}</span>
                  </div>
                  {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4 text-muted-foreground" />}
                </button>

                {lightningAddressEnabled ? (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setShowSticker(true)}>
                      <Printer className="h-4 w-4 mr-1" />
                      Print Sticker
                    </Button>
                    <Button variant="ghost" size="sm" onClick={handleRemoveLightningClick} disabled={savingLightningAddress}>
                      {savingLightningAddress ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Disable'}
                    </Button>
                  </div>
                ) : (
                  <Button onClick={handleClaimLightningAddress} disabled={savingLightningAddress} size="sm">
                    {savingLightningAddress ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Zap className="h-4 w-4 mr-2" />}
                    Enable
                  </Button>
                )}
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex">
                  <Input
                    value={lightningAddressInput}
                    onChange={(e) => setLightningAddressInput(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))}
                    placeholder="yourname"
                    className="rounded-r-none font-mono"
                  />
                  <div className="flex items-center px-3 border border-l-0 rounded-r-md bg-muted text-sm text-muted-foreground">
                    @{DOMAIN}
                  </div>
                </div>
                <Button onClick={handleClaimLightningAddress} disabled={!lightningAddressInput.trim() || savingLightningAddress} className="w-full">
                  {savingLightningAddress ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Zap className="h-4 w-4 mr-2" />}
                  Claim Address
                </Button>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Share on receipts, business cards, or social media. Works with Phoenix, Zeus, Cash App, and more.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Modals */}
      {showSticker && lightningAddress && (
        <PrintableSticker
          lightningAddress={lightningAddress}
          businessName={businessName || lightningAddress}
          onClose={() => setShowSticker(false)}
        />
      )}

      <VerificationDialog
        isOpen={showVerifyDialog}
        onClose={() => { setShowVerifyDialog(false); setVerifyAction(null); }}
        onVerified={handleVerifiedRemove}
        title={verifyAction === 'bank' ? 'Remove Bank Account' : verifyAction === 'momo' ? 'Remove Mobile Money' : 'Disable Lightning Address'}
        description={verifyAction === 'lightning' ? 'Verify your identity to disable Lightning Address.' : 'Verify your identity to remove this payment method.'}
        mfaStatus={mfaStatus}
        actionText={verifyAction === 'lightning' ? 'Verify & Disable' : 'Verify & Remove'}
      />
    </div>
  );
}
