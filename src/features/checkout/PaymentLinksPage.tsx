import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { ExternalLink, Link as LinkIcon, Loader2, Plus, QrCode, RefreshCw, Trash2, Power } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { ModalShell, ModalTitle } from '@/components/ui/modal';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, TableSkeletonRows } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { CopyButton } from '@/components/shared/CopyButton';
import { useAsync } from '@/hooks/useAsync';
import * as authApi from '@/api/auth';
import * as checkoutApi from '@/api/checkout';
import * as payoutsApi from '@/api/payouts';
import { getErrorMessage } from '@/api/client';
import type { PaymentLink } from '@/types/checkout';
import { formatSats, formatDate, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { VerificationDialog } from './VerificationDialog';

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

async function loadLinksPage() {
  const [links, tenant, mfa] = await Promise.all([
    checkoutApi.listPaymentLinks({ per_page: 100 }),
    payoutsApi.getTenantStatus().catch(() => null),
    // MFA status only picks the default verification method; a failure must not hide the links.
    authApi.getMFAStatus().catch(() => null),
  ]);
  return { links: links.data ?? [], tenant, mfa };
}

function CreateLinkDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (link: PaymentLink) => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [singleUse, setSingleUse] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError('');
    try {
      const link = await checkoutApi.createPaymentLink({
        name: name.trim(),
        description: description.trim() || undefined,
        amount_sats: amount ? Number(amount) : undefined,
        is_single_use: singleUse,
      });
      onCreated(link);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !creating && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create payment link</DialogTitle>
          <DialogDescription>A reusable link and QR code your customers can pay.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="contents">
          <DialogBody className="space-y-4">
            {error && <p role="alert" className="rounded-md border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">{error}</p>}
            <div className="space-y-2">
              <Label htmlFor="link-name">Name</Label>
              <Input id="link-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Counter QR, Tip jar" required autoFocus maxLength={80} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="link-description">Description <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id="link-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. For in-store payments" maxLength={140} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="link-amount">Fixed amount <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <div className="relative">
                <Input id="link-amount" inputMode="numeric" value={amount} onChange={(e) => /^\d{0,9}$/.test(e.target.value) && setAmount(e.target.value)} placeholder="Any amount" className="pr-12" aria-describedby="link-amount-hint" />
                <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">sats</span>
              </div>
              <p id="link-amount-hint" className="text-xs text-muted-foreground">Leave empty to let customers choose the amount.</p>
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/50">
              <input type="checkbox" checked={singleUse} onChange={(e) => setSingleUse(e.target.checked)} className="mt-0.5" />
              <span>
                <span className="block text-sm font-medium">Single use</span>
                <span className="block text-xs text-muted-foreground">Deactivates automatically after one payment.</span>
              </span>
            </label>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" disabled={creating}>Cancel</Button></DialogClose>
            <Button type="submit" disabled={!name.trim() || creating}>
              {creating ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Plus aria-hidden="true" className="h-4 w-4" />}
              {creating ? 'Creating…' : 'Create link'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* Printable sticker: a fixed brand surface, so it looks the same in light and dark mode. */
function StickerDialog({ link, businessName, onClose }: { link: PaymentLink; businessName: string; onClose: () => void }) {
  return (
    <ModalShell onClose={onClose} className="max-w-xs border-0 bg-transparent shadow-none">
      <ModalTitle className="sr-only">QR code for {link.name}</ModalTitle>
      <div className="overflow-hidden rounded-2xl bg-primary text-white shadow-overlay">
        <p className="px-6 pb-4 pt-6 text-center font-heading text-xl font-bold">{businessName}</p>
        <div className="px-6 pb-4">
          <div className="flex justify-center rounded-xl bg-white p-4">
            <QRCodeSVG value={link.url} size={180} level="H" imageSettings={{ src: '/logo.png', height: 36, width: 36, excavate: true }} />
          </div>
        </div>
        <div className="px-6 pb-3 text-center">
          <p className="text-sm font-medium">Scan to pay {businessName}</p>
          <p className="num mt-1 text-lg font-bold">{link.amount_sats ? formatSats(link.amount_sats) : 'Any amount'}</p>
        </div>
        <div className="flex flex-col items-center gap-1 px-6 py-4">
          <div className="flex items-center gap-2 text-xs">
            Powered by
            <img src="/bitspenda-logo.png" alt="Bitspenda" className="h-6 w-auto" />
          </div>
          <p className="text-xs opacity-90">route@bitspenda.app</p>
        </div>
      </div>
      <div className="mt-4 flex justify-center gap-2">
        <CopyButton value={link.url} label="Link" showText />
        <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
      </div>
    </ModalShell>
  );
}

export function PaymentLinksPage() {
  const { data, error, loading, refreshing, reload, setData } = useAsync(loadLinksPage, 'payment-links');
  const [showCreate, setShowCreate] = useState(false);
  const [qrLink, setQrLink] = useState<PaymentLink | null>(null);
  const [linkToDelete, setLinkToDelete] = useState<PaymentLink | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const links = data?.links ?? [];
  const updateLinks = (fn: (links: PaymentLink[]) => PaymentLink[]) => setData((d) => d && { ...d, links: fn(d.links) });

  const toggleActive = async (link: PaymentLink) => {
    setBusyId(link.id);
    try {
      const updated = await checkoutApi.updatePaymentLink(link.id, { is_active: !link.is_active });
      updateLinks((ls) => ls.map((l) => (l.id === link.id ? updated : l)));
      toast.success(updated.is_active ? 'Link activated' : 'Link deactivated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const deleteLink = async () => {
    if (!linkToDelete) return;
    const target = linkToDelete;
    setBusyId(target.id);
    try {
      await checkoutApi.deletePaymentLink(target.id);
      updateLinks((ls) => ls.filter((l) => l.id !== target.id));
      toast.success('Payment link deleted');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
      setLinkToDelete(null);
    }
  };

  const totalPayments = links.reduce((s, l) => s + (l.payment_count || 0), 0);
  const totalSats = links.reduce((s, l) => s + (l.total_sats || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment links"
        description="Reusable links and QR codes your customers can pay."
        actions={
          <>
            <Button variant="outline" size="icon" onClick={reload} disabled={loading || refreshing} aria-label="Refresh payment links" title="Refresh">
              <RefreshCw aria-hidden="true" className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
            <Button onClick={() => setShowCreate(true)}>
              <Plus aria-hidden="true" className="h-4 w-4" />
              Create link
            </Button>
          </>
        }
      />

      {error && !data ? (
        <Card className="shadow-card"><ErrorState message={error} onRetry={reload} /></Card>
      ) : (
        <>
          <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard emphasis loading={loading} label="Received through links" value={formatSats(totalSats, { compact: true })} hint={formatSats(totalSats)} />
            <StatCard loading={loading} label="Payments" value={formatNumber(totalPayments)} />
            <StatCard loading={loading} label="Active links" value={formatNumber(links.filter((l) => l.is_active).length)} hint={`of ${formatNumber(links.length)}`} />
            <StatCard loading={loading} label="Single-use links" value={formatNumber(links.filter((l) => l.is_single_use).length)} />
          </section>

          <Card className="overflow-hidden shadow-card">
            <div className="border-b px-5 py-4">
              <h2 className="font-heading text-base font-semibold">Your payment links</h2>
            </div>
            {!loading && links.length === 0 ? (
              <EmptyState
                icon={<LinkIcon />}
                title="No payment links yet"
                description="Create a link to start accepting payments in store or online."
                action={<Button onClick={() => setShowCreate(true)}><Plus aria-hidden="true" className="h-4 w-4" />Create link</Button>}
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableCaption hidden>Payment links</TableCaption>
                  <THead>
                    <tr>
                      <Th>Name</Th>
                      <Th>Status</Th>
                      <Th numeric className="hidden sm:table-cell">Amount</Th>
                      <Th numeric className="hidden md:table-cell">Payments</Th>
                      <Th numeric>Received</Th>
                      <Th numeric className="hidden lg:table-cell">Created</Th>
                      <Th numeric><span className="sr-only">Actions</span></Th>
                    </tr>
                  </THead>
                  <TBody>
                    {loading ? (
                      <TableSkeletonRows cols={7} rows={4} />
                    ) : (
                      links.map((link) => (
                        <Tr key={link.id}>
                          <Td>
                            <p className="font-medium">{link.name}</p>
                            {link.description && <p className="max-w-[16rem] truncate text-xs text-muted-foreground">{link.description}</p>}
                          </Td>
                          <Td>
                            <div className="flex flex-wrap gap-1">
                              <StatusBadge status={link.is_active ? 'active' : 'inactive'} />
                              {link.is_single_use && <StatusBadge tone="info" label="Single use" />}
                            </div>
                          </Td>
                          <Td numeric className="hidden sm:table-cell">{link.amount_sats ? formatSats(link.amount_sats) : <span className="text-muted-foreground">Any</span>}</Td>
                          <Td numeric className="hidden md:table-cell">{formatNumber(link.payment_count)}</Td>
                          <Td numeric className="font-medium">{formatSats(link.total_sats)}</Td>
                          <Td numeric className="hidden text-muted-foreground lg:table-cell">{formatDate(link.created_at)}</Td>
                          <Td numeric>
                            <div className="flex items-center justify-end gap-0.5">
                              <CopyButton value={link.url} label={`Link for ${link.name}`} />
                              <Button variant="ghost" size="icon-sm" onClick={() => setQrLink(link)} aria-label={`Show QR code for ${link.name}`} title="QR code">
                                <QrCode aria-hidden="true" className="h-4 w-4" />
                              </Button>
                              {isSafeHttpUrl(link.url) && (
                                <a href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent" aria-label={`Open ${link.name} in a new tab`} title="Open link">
                                  <ExternalLink aria-hidden="true" className="h-4 w-4" />
                                </a>
                              )}
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => toggleActive(link)}
                                disabled={busyId === link.id}
                                aria-label={`${link.is_active ? 'Deactivate' : 'Activate'} ${link.name}`}
                                title={link.is_active ? 'Deactivate' : 'Activate'}
                              >
                                <Power aria-hidden="true" className={cn('h-4 w-4', link.is_active ? 'text-positive' : 'text-muted-foreground')} />
                              </Button>
                              <Button variant="ghost" size="icon-sm" onClick={() => setLinkToDelete(link)} disabled={busyId === link.id} aria-label={`Delete ${link.name}`} title="Delete" className="text-negative hover:bg-negative-subtle">
                                <Trash2 aria-hidden="true" className="h-4 w-4" />
                              </Button>
                            </div>
                          </Td>
                        </Tr>
                      ))
                    )}
                  </TBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </>
      )}

      {showCreate && (
        <CreateLinkDialog
          onClose={() => setShowCreate(false)}
          onCreated={(link) => {
            updateLinks((ls) => [link, ...ls]);
            toast.success('Payment link created');
          }}
        />
      )}
      {qrLink && <StickerDialog link={qrLink} businessName={data?.tenant?.name || 'Your business'} onClose={() => setQrLink(null)} />}
      <VerificationDialog
        isOpen={!!linkToDelete}
        onClose={() => setLinkToDelete(null)}
        onVerified={deleteLink}
        title="Delete payment link"
        description={linkToDelete ? `Verify to delete "${linkToDelete.name}". This can't be undone.` : ''}
        mfaStatus={data?.mfa ?? null}
        actionText="Verify and delete"
      />
    </div>
  );
}
