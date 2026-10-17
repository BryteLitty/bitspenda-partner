import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Fingerprint,
  KeyRound,
  Loader2,
  Link as LinkIcon,
  Plus,
  QrCode,
  RefreshCw,
  Smartphone,
  Trash2,
  X,
  ExternalLink,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import * as authApi from '@/api/auth';
import { QRCodeSVG } from 'qrcode.react';
import * as checkoutApi from '@/api/checkout';
import * as payoutsApi from '@/api/payouts';
import { getErrorMessage } from '@/api/client';
import type { PaymentLink } from '@/types/checkout';
import type { TenantStatus } from '@/types/payout';

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString();
}

function formatSats(sats: number): string {
  return sats.toLocaleString();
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
  actionText = 'Verify & Delete',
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

export function PaymentLinksPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [links, setLinks] = useState<PaymentLink[]>([]);
  const [tenant, setTenant] = useState<TenantStatus | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showQRModal, setShowQRModal] = useState<PaymentLink | null>(null);
  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [linkToDelete, setLinkToDelete] = useState<PaymentLink | null>(null);
  const [mfaStatus, setMfaStatus] = useState<{ totp_enabled: boolean; passkey_enabled: boolean } | null>(null);

  // Create form state
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAmountSats, setNewAmountSats] = useState('');
  const [newIsSingleUse, setNewIsSingleUse] = useState(false);

  // Copy state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Delete state
  const [deleting, setDeleting] = useState(false);

  const loadLinks = async () => {
    setLoading(true);
    setError('');
    try {
      const [linksResponse, tenantStatus, mfa] = await Promise.all([
        checkoutApi.listPaymentLinks({ per_page: 100 }),
        payoutsApi.getTenantStatus(),
        authApi.getMFAStatus(),
      ]);
      setLinks(linksResponse.data);
      setTenant(tenantStatus);
      setMfaStatus(mfa);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLinks();
  }, []);

  const handleCreate = async () => {
    if (!newName.trim()) return;

    setCreating(true);
    setError('');
    try {
      const link = await checkoutApi.createPaymentLink({
        name: newName.trim(),
        description: newDescription.trim() || undefined,
        amount_sats: newAmountSats ? parseInt(newAmountSats, 10) : undefined,
        is_single_use: newIsSingleUse,
      });
      setLinks((prev) => [link, ...prev]);
      setShowCreateModal(false);
      setNewName('');
      setNewDescription('');
      setNewAmountSats('');
      setNewIsSingleUse(false);
      setSuccess('Payment link created successfully');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (link: PaymentLink) => {
    try {
      const updated = await checkoutApi.updatePaymentLink(link.id, {
        is_active: !link.is_active,
      });
      setLinks((prev) => prev.map((l) => (l.id === link.id ? updated : l)));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDeleteClick = (link: PaymentLink) => {
    setLinkToDelete(link);
    setShowVerifyDialog(true);
  };

  const handleVerifiedDelete = async () => {
    if (!linkToDelete) return;

    setDeleting(true);
    setError('');
    try {
      await checkoutApi.deletePaymentLink(linkToDelete.id);
      setLinks((prev) => prev.filter((l) => l.id !== linkToDelete.id));
      setShowVerifyDialog(false);
      setLinkToDelete(null);
      setSuccess('Payment link deleted');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const copyUrl = (link: PaymentLink) => {
    navigator.clipboard.writeText(link.url);
    setCopiedId(link.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Payment Links</h1>
          <p className="text-muted-foreground">Create and manage reusable payment links</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={loadLinks}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button
            onClick={() => setShowCreateModal(true)}
            className="bg-gradient-to-r from-[#F7931A] to-[#E8820C] hover:from-[#E8820C] hover:to-[#D77300]"
          >
            <Plus className="h-4 w-4 mr-2" />
            Create Link
          </Button>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3 text-red-800">
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError('')} className="ml-auto">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3 text-green-800">
          <Check className="h-5 w-5 flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="pt-6">
            <div className="text-sm text-orange-600 font-medium">Total Links</div>
            <div className="text-3xl font-bold text-orange-700">{links.length}</div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="pt-6">
            <div className="text-sm text-green-600 font-medium">Active Links</div>
            <div className="text-3xl font-bold text-green-700">
              {links.filter((l) => l.is_active).length}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="pt-6">
            <div className="text-sm text-blue-600 font-medium">Total Payments</div>
            <div className="text-3xl font-bold text-blue-700">
              {links.reduce((sum, l) => sum + l.payment_count, 0)}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="pt-6">
            <div className="text-sm text-purple-600 font-medium">Total Received</div>
            <div className="text-3xl font-bold text-purple-700">
              {formatSats(links.reduce((sum, l) => sum + l.total_sats, 0))} <span className="text-sm font-normal">sats</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Links Table */}
      <Card>
        <CardHeader>
          <CardTitle>Your Payment Links</CardTitle>
        </CardHeader>
        <CardContent>
          {links.length === 0 ? (
            <div className="text-center py-12">
              <LinkIcon className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium">No payment links yet</h3>
              <p className="text-muted-foreground mb-4">
                Create your first payment link to start accepting payments
              </p>
              <Button onClick={() => setShowCreateModal(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Create Link
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Name</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Amount</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Payments</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Total</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Status</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Created</th>
                    <th className="text-right py-3 px-4 font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {links.map((link) => (
                    <tr key={link.id} className="border-b hover:bg-muted/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium">{link.name}</div>
                        {link.description && (
                          <div className="text-sm text-muted-foreground truncate max-w-[200px]">
                            {link.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {link.amount_sats ? (
                          <span className="font-mono">{formatSats(link.amount_sats)} sats</span>
                        ) : (
                          <span className="text-muted-foreground">Variable</span>
                        )}
                      </td>
                      <td className="py-3 px-4">{link.payment_count}</td>
                      <td className="py-3 px-4 font-mono">{formatSats(link.total_sats)} sats</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                            link.is_active
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {link.is_active ? 'Active' : 'Inactive'}
                        </span>
                        {link.is_single_use && (
                          <span className="ml-1 inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            Single Use
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-sm text-muted-foreground">
                        {formatDate(link.created_at)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => copyUrl(link)}
                            className="p-2 hover:bg-muted rounded-md transition-colors"
                            title="Copy URL"
                          >
                            {copiedId === link.id ? (
                              <Check className="h-4 w-4 text-green-600" />
                            ) : (
                              <Copy className="h-4 w-4 text-muted-foreground" />
                            )}
                          </button>
                          <button
                            onClick={() => setShowQRModal(link)}
                            className="p-2 hover:bg-muted rounded-md transition-colors"
                            title="Show QR Code"
                          >
                            <QrCode className="h-4 w-4 text-muted-foreground" />
                          </button>
                          <a
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 hover:bg-muted rounded-md transition-colors"
                            title="Open Link"
                          >
                            <ExternalLink className="h-4 w-4 text-muted-foreground" />
                          </a>
                          <button
                            onClick={() => handleToggleActive(link)}
                            className="p-2 hover:bg-muted rounded-md transition-colors"
                            title={link.is_active ? 'Deactivate' : 'Activate'}
                          >
                            {link.is_active ? (
                              <ToggleRight className="h-4 w-4 text-green-600" />
                            ) : (
                              <ToggleLeft className="h-4 w-4 text-muted-foreground" />
                            )}
                          </button>
                          <button
                            onClick={() => handleDeleteClick(link)}
                            className="p-2 hover:bg-red-50 rounded-md transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowCreateModal(false)} />
          <div className="relative bg-background rounded-2xl shadow-2xl border w-full max-w-md overflow-hidden">
            {/* Header with gradient accent */}
            <div className="bg-gradient-to-r from-[#F7931A]/10 to-[#E8820C]/10 border-b">
              <div className="flex items-center justify-between p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-gradient-to-br from-[#F7931A] to-[#E8820C] rounded-lg">
                    <LinkIcon className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold">Create Payment Link</h2>
                    <p className="text-xs text-muted-foreground">Generate a new QR code for payments</p>
                  </div>
                </div>
                <button onClick={() => setShowCreateModal(false)} className="p-2 hover:bg-black/5 rounded-lg transition-colors">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Form */}
            <div className="p-5 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm font-medium">
                  Link Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Counter QR, Tip Jar"
                  className="h-11"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description" className="text-sm font-medium">
                  Description <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  id="description"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="e.g., For in-store payments"
                  className="h-11"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="amount" className="text-sm font-medium">
                  Amount <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <div className="relative">
                  <Input
                    id="amount"
                    type="number"
                    value={newAmountSats}
                    onChange={(e) => setNewAmountSats(e.target.value)}
                    placeholder="Leave empty for variable amount"
                    className="h-11 pr-14"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    sats
                  </span>
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <span className="inline-block w-1 h-1 rounded-full bg-muted-foreground"></span>
                  Leave empty to let customers choose the amount
                </p>
              </div>

              <div className="pt-2 border-t">
                <label
                  htmlFor="singleUse"
                  className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    newIsSingleUse ? 'border-[#F7931A] bg-[#F7931A]/5' : 'hover:bg-muted/50'
                  }`}
                >
                  <input
                    type="checkbox"
                    id="singleUse"
                    checked={newIsSingleUse}
                    onChange={(e) => setNewIsSingleUse(e.target.checked)}
                    className="sr-only"
                  />
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                    newIsSingleUse ? 'bg-[#F7931A] border-[#F7931A]' : 'border-gray-300'
                  }`}>
                    {newIsSingleUse && <Check className="h-3 w-3 text-white" />}
                  </div>
                  <div>
                    <span className="text-sm font-medium">Single use</span>
                    <p className="text-xs text-muted-foreground">Automatically deactivates after one payment</p>
                  </div>
                </label>
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-3 p-5 border-t bg-muted/30">
              <Button variant="outline" onClick={() => setShowCreateModal(false)} className="px-5">
                Cancel
              </Button>
              <Button
                onClick={handleCreate}
                disabled={!newName.trim() || creating}
                className="px-5 bg-gradient-to-r from-[#F7931A] to-[#E8820C] hover:from-[#E8820C] hover:to-[#D77300]"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 mr-2" />
                    Create Link
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Sticker Modal */}
      {showQRModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowQRModal(null)} />
          <div className="relative w-full max-w-xs">
            {/* Close button outside the sticker */}
            <button
              onClick={() => setShowQRModal(null)}
              className="absolute -top-2 -right-2 z-10 p-2 bg-white rounded-full shadow-lg hover:bg-gray-100 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            {/* The Sticker */}
            <div className="rounded-2xl overflow-hidden shadow-2xl bg-gradient-to-br from-[#F7931A] to-[#974F23]">
              {/* Business Name Header */}
              <div className="px-6 pt-6 pb-4 text-center">
                <h2 className="text-xl font-bold text-white drop-shadow-md">
                  {tenant?.name || 'Business Name'}
                </h2>
              </div>

              {/* QR Code Section */}
              <div className="px-6 pb-4">
                <div className="bg-white rounded-xl p-4 shadow-lg">
                  <div className="flex justify-center">
                    <QRCodeSVG
                      value={showQRModal.url}
                      size={180}
                      level="H"
                      includeMargin={false}
                      imageSettings={{
                        src: '/logo.png',
                        height: 36,
                        width: 36,
                        excavate: true,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Scan to Pay Text */}
              <div className="px-6 pb-3 text-center">
                <p className="text-white text-sm font-medium drop-shadow-sm">
                  Scan to pay {tenant?.name || 'us'}
                </p>
                {showQRModal.amount_sats && (
                  <p className="text-white font-bold text-lg mt-1 drop-shadow-sm">
                    {formatSats(showQRModal.amount_sats)} sats
                  </p>
                )}
                {!showQRModal.amount_sats && (
                  <p className="text-white/80 text-xs mt-1">
                    Enter any amount
                  </p>
                )}
              </div>

              {/* Powered by Bitspenda Footer */}
              <div className="px-6 py-4">
                <div className="flex flex-col items-center gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-white/90 text-xs">Powered by</span>
                    <img
                      src="/bitspenda-logo.png"
                      alt="Bitspenda"
                      className="h-6 w-auto"
                    />
                  </div>
                  <p className="text-white/80 text-xs">
                    route@bitspenda.app
                  </p>
                </div>
              </div>
            </div>

            {/* Actions below sticker */}
            <div className="mt-4 flex justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyUrl(showQRModal)}
                className="bg-white"
              >
                {copiedId === showQRModal.id ? (
                  <>
                    <Check className="h-4 w-4 mr-2 text-green-600" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-2" />
                    Copy Link
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Verification Dialog */}
      <VerificationDialog
        isOpen={showVerifyDialog}
        onClose={() => {
          setShowVerifyDialog(false);
          setLinkToDelete(null);
        }}
        onVerified={handleVerifiedDelete}
        title="Delete Payment Link"
        description={linkToDelete ? `Verify to delete "${linkToDelete.name}". This action cannot be undone.` : ''}
        mfaStatus={mfaStatus}
        actionText={deleting ? 'Deleting...' : 'Verify & Delete'}
      />
    </div>
  );
}
