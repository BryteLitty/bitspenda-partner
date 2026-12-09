import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, Zap, QrCode, CheckCircle2, Clock, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { CopyButton } from '@/components/shared/CopyButton';
import { LimitExceededAlert } from '@/components/shared/LimitExceededAlert';
import * as walletApi from '@/api/wallet';
import { isLimitExceeded } from '@/api/limits';
import { getErrorMessage } from '@/api/client';
import type { Invoice, Payment } from '@/types/wallet';
import { formatSats } from '@/lib/format';
import { cn } from '@/lib/utils';

// The Bitcoin wallet's Receive and Send dialogs, and the chooser that comes before them.
// Shared by the Wallet page and the dashboard.

function newReference(): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `pay-${Date.now().toString(36)}-${random[0].toString(36)}${random[1].toString(36)}`;
}

function FormError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
      <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
      {message}
    </div>
  );
}

export function InvoiceQr({ invoice }: { invoice: Invoice }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-center">
        <div className="rounded-lg border bg-white p-3" role="img" aria-label="Lightning invoice QR code">
          <QRCodeSVG value={invoice.payment_request} size={188} />
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Lightning invoice</span>
          <CopyButton value={invoice.payment_request} label="Invoice" showText />
        </div>
        <p className="max-h-20 overflow-y-auto break-all rounded-lg border bg-muted p-3 font-mono text-xs">{invoice.payment_request}</p>
      </div>
    </div>
  );
}

export function ReceiveDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<Invoice | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sats = Number(amount);
    if (!Number.isInteger(sats) || sats < 1) {
      setError('Enter a whole number of sats, 1 or more.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const invoice = await walletApi.createInvoice({ amount: sats, description: description.trim() });
      setCreated(invoice);
      onCreated();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{created ? 'Invoice created' : 'Receive bitcoin'}</DialogTitle>
          <DialogDescription>{created ? `${formatSats(created.amount_sats)} · ${created.description}` : 'Create a Lightning invoice to receive a payment.'}</DialogDescription>
        </DialogHeader>
        {created ? (
          <>
            <DialogBody><InvoiceQr invoice={created} /></DialogBody>
            <DialogFooter><DialogClose asChild><Button>Done</Button></DialogClose></DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="contents">
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              <div className="space-y-2">
                <Label htmlFor="receive-amount">Amount (sats)</Label>
                <Input id="receive-amount" inputMode="numeric" placeholder="1,000" value={amount} onChange={(e) => /^\d{0,9}$/.test(e.target.value) && setAmount(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="receive-description">Description</Label>
                <Input id="receive-description" placeholder="What is this payment for?" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={140} required />
              </div>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline" disabled={loading}>Cancel</Button></DialogClose>
              <Button type="submit" disabled={loading}>{loading ? 'Creating…' : 'Create invoice'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function SendDialog({ availableSats, onClose, onSent }: { availableSats: number; onClose: () => void; onSent: () => void }) {
  const [mode, setMode] = useState<'invoice' | 'address'>('invoice');
  const [invoice, setInvoice] = useState('');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // A refusal by the account's limits, shown with its own heading.
  const [limitError, setLimitError] = useState('');
  const [result, setResult] = useState<Payment | null>(null);
  // One reference per payment attempt, reused on retry, so the backend can spot a
  // duplicate if a timed-out request actually went through.
  const [reference] = useState(newReference);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'address') {
      const sats = Number(amount);
      if (!Number.isInteger(sats) || sats < 1) return setError('Enter a whole number of sats, 1 or more.');
      if (sats > availableSats) return setError(`That's more than your available balance of ${formatSats(availableSats)}.`);
    }
    setLoading(true);
    setError('');
    setLimitError('');
    try {
      const payment =
        mode === 'invoice'
          ? await walletApi.payInvoice({ request: invoice.trim(), reference })
          : await walletApi.payLightningAddress({ destination: address.trim(), amount_sats: Number(amount), reference });
      if (payment?.status === 'failed') {
        setError(payment.error_message || 'The payment failed. No funds were sent.');
      } else {
        setResult(payment);
        onSent();
      }
    } catch (err) {
      if (isLimitExceeded(err)) setLimitError(getErrorMessage(err));
      else setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const outcome = result
    ? result.status === 'paid'
      ? { icon: <CheckCircle2 className="h-7 w-7 text-positive" />, title: 'Payment sent', body: result.amount_sats ? `${formatSats(result.amount_sats)} paid${(result.fee_sats ?? 0) > 0 ? `, plus a ${formatSats(result.fee_sats)} network fee` : ''}.` : 'The payment completed.' }
      : { icon: <Clock className="h-7 w-7 text-info" />, title: 'Payment in progress', body: 'The payment is on its way. Its status will update in your payments list.' }
    : null;

  return (
    <Dialog open onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send bitcoin</DialogTitle>
          <DialogDescription>Available: {formatSats(availableSats)}</DialogDescription>
        </DialogHeader>
        {outcome ? (
          <>
            <DialogBody>
              <div role="status" className="flex flex-col items-center gap-2 py-4 text-center">
                <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">{outcome.icon}</span>
                <p className="font-heading text-lg font-semibold">{outcome.title}</p>
                <p className="text-sm text-muted-foreground">{outcome.body}</p>
              </div>
            </DialogBody>
            <DialogFooter><DialogClose asChild><Button>Done</Button></DialogClose></DialogFooter>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="contents">
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              {limitError && <LimitExceededAlert message={limitError} />}
              <div role="radiogroup" aria-label="Pay with" className="grid grid-cols-2 gap-2 rounded-lg bg-glass-control p-1">
                {([['invoice', 'Invoice', QrCode], ['address', 'Lightning address', Zap]] as const).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={mode === value}
                    onClick={() => setMode(value)}
                    className={cn('flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors', mode === value ? 'bg-glass-control-active text-foreground shadow-card ring-1 ring-input' : 'text-muted-foreground hover:text-foreground')}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                    {label}
                  </button>
                ))}
              </div>
              {mode === 'invoice' ? (
                <div className="space-y-2">
                  <Label htmlFor="send-invoice">Lightning invoice</Label>
                  <Input id="send-invoice" placeholder="lnbc…" value={invoice} onChange={(e) => setInvoice(e.target.value)} className="font-mono text-sm" autoComplete="off" required />
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="send-address">Lightning address</Label>
                    <Input id="send-address" type="email" placeholder="name@wallet.example" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="send-amount">Amount (sats)</Label>
                    <Input id="send-amount" inputMode="numeric" placeholder="1,000" value={amount} onChange={(e) => /^\d{0,9}$/.test(e.target.value) && setAmount(e.target.value)} required />
                  </div>
                </>
              )}
              <p className="text-xs text-muted-foreground">A small Lightning network fee may be added on top. It depends on the route, so it is shown once the payment is sent.</p>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline" disabled={loading}>Cancel</Button></DialogClose>
              <Button type="submit" disabled={loading}>{loading ? 'Sending…' : 'Send payment'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export interface WalletOption {
  key: string;
  icon: React.ReactNode;
  title: string;
  detail: string;
  disabled?: boolean;
}

/** First step of Receive and Send when the wallet holds more than Bitcoin: pick the coin or method. */
export function OptionDialog({ title, description, options, onSelect, onClose }: { title: string; description: string; options: WalletOption[]; onSelect: (key: string) => void; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2">
          {options.map((option) => (
            <button
              key={option.key}
              type="button"
              disabled={option.disabled}
              onClick={() => onSelect(option.key)}
              className="flex w-full items-center gap-3 rounded-lg border border-input p-3 text-left transition-colors hover:border-primary/50 hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
            >
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center">{option.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{option.title}</span>
                <span className="num block truncate text-xs text-muted-foreground">{option.detail}</span>
              </span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
