import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowDownUp, CheckCircle2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { DetailRow } from '@/features/transactions/TransactionDialogs';
import { getErrorMessage } from '@/api/client';
import * as swapsApi from '@/api/swaps';
import type { Swap } from '@/types/swap';
import { formatNumber, formatSats, isValidAmountInput, toNumber } from '@/lib/format';
import { compareDecimals, formatStablecoin, isPositiveDecimal } from '@/lib/stablecoin';
import { cn } from '@/lib/utils';

const SATS_PER_BTC = 100_000_000;

function newReference(): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `swap-${Date.now().toString(36)}-${random[0].toString(36)}${random[1].toString(36)}`;
}

// Sats (whole) as a BTC amount with 8 decimals, without floating point.
function satsToBtc(sats: string): string {
  const padded = sats.replace(/^0+(?=\d)/, '').padStart(9, '0');
  return `${padded.slice(0, -8)}.${padded.slice(-8)}`;
}

// A BTC amount (8 decimals) as whole sats, for display.
function btcToSats(btc: string): number {
  const [whole, frac = ''] = btc.split('.');
  return Number(whole) * SATS_PER_BTC + Number((frac + '00000000').slice(0, 8));
}

function formatAmount(amount: string, asset: string): string {
  return asset === 'BTC' ? formatSats(btcToSats(amount)) : formatStablecoin(amount, asset);
}

const ASSET_LABELS: Record<string, string> = { BTC: 'Bitcoin', USDT: 'USDT', USDC: 'USDC' };

function AssetPicker({ label, assets, value, onChange }: { label: string; assets: string[]; value: string; onChange: (asset: string) => void }) {
  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex gap-2 rounded-lg bg-glass-control p-1">
        {assets.map((asset) => (
          <button
            key={asset}
            type="button"
            role="radio"
            aria-checked={value === asset}
            onClick={() => onChange(asset)}
            className={cn(
              'flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              value === asset ? 'bg-glass-control-active text-foreground shadow-card ring-1 ring-input' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {ASSET_LABELS[asset] ?? asset}
          </button>
        ))}
      </div>
    </div>
  );
}

function FormError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
      <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
      {message}
    </div>
  );
}

// Seconds left until at, refreshed every second; 0 once it has passed.
function useSecondsLeft(at: string | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!at) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [at]);
  if (!at) return 0;
  return Math.max(0, Math.floor((new Date(at).getTime() - now) / 1000));
}

/**
 * Swaps the business's own balance between Bitcoin, USDT and USDC: enter an amount, see the
 * price (held for a short time), confirm. Nothing leaves the balance until the swap is confirmed.
 * `stablecoins` holds the available balance of each stablecoin the account has (USDT, USDC).
 */
export function SwapDialog({ availableSats, stablecoins, onClose, onSwapped }: { availableSats: number; stablecoins: { asset: string; available: string }[]; onClose: () => void; onSwapped: () => void }) {
  const assets = ['BTC', ...stablecoins.map((b) => b.asset)];
  const [from, setFrom] = useState(assets[0]);
  const [to, setTo] = useState(assets[1]);
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<Swap | null>(null);
  const [result, setResult] = useState<Swap | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // One reference per quote: a retry of the same confirmation is not made twice.
  const reference = useRef<{ quote: string; value: string } | null>(null);
  const secondsLeft = useSecondsLeft(quote?.expires_at);

  const fromBtc = from === 'BTC';
  const availableStable = stablecoins.find((b) => b.asset === from)?.available ?? '0';
  const sendAmount = amount.replace(/\.$/, '');
  const available = fromBtc ? formatSats(availableSats) : formatStablecoin(availableStable, from);

  // Picking an asset already on the other side swaps the two sides.
  const pick = (side: 'from' | 'to', asset: string) => {
    const other = side === 'from' ? to : from;
    const [nextFrom, nextTo] = side === 'from' ? [asset, asset === other ? from : other] : [asset === other ? to : other, asset];
    setFrom(nextFrom);
    setTo(nextTo);
    setAmount('');
    setError('');
  };
  const flip = () => pick('from', to);

  const useMax = () => setAmount(fromBtc ? String(availableSats) : availableStable);

  const getQuote = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isPositiveDecimal(sendAmount)) return setError('Enter an amount greater than zero.');
    if (fromBtc ? Number(sendAmount) > availableSats : compareDecimals(sendAmount, availableStable) === 1) {
      return setError(`That's more than your available balance of ${available}.`);
    }
    setError('');
    setLoading(true);
    try {
      setQuote(await swapsApi.quoteSwap(from, to, fromBtc ? satsToBtc(sendAmount) : sendAmount));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const confirm = async () => {
    if (!quote) return;
    if (reference.current?.quote !== quote.id) reference.current = { quote: quote.id, value: newReference() };
    setLoading(true);
    setError('');
    try {
      const swap = await swapsApi.confirmSwap(quote.id, reference.current.value);
      setResult(swap);
      onSwapped();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // The price: of a bitcoin in the stablecoin when Bitcoin is on either side, otherwise of one
  // unit of what is sent.
  const btcPrice = (swap: Swap) => {
    const send = toNumber(swap.send_amount) ?? 0;
    const receive = toNumber(swap.receive_amount) ?? 0;
    if (swap.from_asset !== 'BTC' && swap.to_asset !== 'BTC') {
      const rate = receive / send;
      return Number.isFinite(rate) ? `1 ${swap.from_asset} = ${formatNumber(rate, 4)} ${swap.to_asset}` : '—';
    }
    const stable = swap.from_asset === 'BTC' ? swap.to_asset : swap.from_asset;
    const perBtc = swap.from_asset === 'BTC' ? receive / send : send / receive;
    return Number.isFinite(perBtc) ? `1 BTC ≈ ${formatNumber(perBtc, 2)} ${stable}` : '—';
  };

  const expired = !!quote && secondsLeft === 0;

  return (
    <Dialog open onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{result ? (result.status === 'completed' ? 'Swap complete' : 'Swap in progress') : quote ? 'Confirm swap' : 'Swap'}</DialogTitle>
          <DialogDescription>
            {result
              ? result.status === 'completed' ? 'Your balances are updated.' : 'We\'re confirming the swap. Your balances update once it completes.'
              : `Convert between your ${assets.map((a) => ASSET_LABELS[a] ?? a).join(', ').replace(/, ([^,]*)$/, ' and $1')} balances.`}
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <>
            <DialogBody className="space-y-4">
              {result.status === 'completed' && (
                <div className="flex items-center gap-2 text-sm font-medium text-positive">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                  Swapped
                </div>
              )}
              <dl className="divide-y">
                <DetailRow label="You sent" value={formatAmount(result.send_amount, result.from_asset)} />
                <DetailRow label="You received" value={formatAmount(result.receive_amount, result.to_asset)} />
                <DetailRow label="Price" value={btcPrice(result)} />
              </dl>
            </DialogBody>
            <DialogFooter><DialogClose asChild><Button>Done</Button></DialogClose></DialogFooter>
          </>
        ) : quote ? (
          <>
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              <dl className="divide-y">
                <DetailRow label="You send" value={formatAmount(quote.send_amount, quote.from_asset)} />
                <DetailRow label="You receive" value={formatAmount(quote.receive_amount, quote.to_asset)} />
                <DetailRow label="Price" value={btcPrice(quote)} />
              </dl>
              <p className={cn('flex items-center gap-2 text-sm', expired ? 'text-negative' : 'text-muted-foreground')} role="status">
                <Clock aria-hidden="true" className="h-4 w-4" />
                {expired ? 'This price has expired. Get a new one to continue.' : `Price held for ${secondsLeft}s`}
              </p>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setQuote(null); setError(''); }} disabled={loading}>Back</Button>
              {expired ? (
                <Button onClick={() => getQuote()} disabled={loading}>{loading ? 'Getting a price…' : 'Get a new price'}</Button>
              ) : (
                <Button onClick={confirm} disabled={loading}>{loading ? 'Swapping…' : 'Swap now'}</Button>
              )}
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={getQuote} className="contents">
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              <AssetPicker label="From" assets={assets} value={from} onChange={(a) => pick('from', a)} />
              <div className="flex justify-center">
                <Button type="button" variant="outline" size="icon" onClick={flip} aria-label="Swap direction" title="Swap direction">
                  <ArrowDownUp aria-hidden="true" className="h-4 w-4" />
                </Button>
              </div>
              <AssetPicker label="To" assets={assets} value={to} onChange={(a) => pick('to', a)} />
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <Label htmlFor="swap-amount">You send ({fromBtc ? 'sats' : from})</Label>
                  <button type="button" onClick={useMax} className="text-xs font-medium text-brand hover:underline">
                    Max: {available}
                  </button>
                </div>
                <Input
                  id="swap-amount"
                  inputMode={fromBtc ? 'numeric' : 'decimal'}
                  placeholder={fromBtc ? '10000' : '0.00'}
                  value={amount}
                  onChange={(e) => isValidAmountInput(e.target.value, fromBtc ? 0 : 6) && !(fromBtc && e.target.value.includes('.')) && setAmount(e.target.value)}
                  autoComplete="off"
                  required
                />
              </div>
              <p className="text-sm text-muted-foreground">You receive {to === 'BTC' ? 'Bitcoin' : to}: the exact amount is shown with the price.</p>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" disabled={loading}>{loading ? 'Getting a price…' : 'See price'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
