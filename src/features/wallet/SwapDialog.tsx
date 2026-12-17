import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowDownUp, Check, CheckCircle2, ChevronDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { getErrorMessage } from '@/api/client';
import * as swapsApi from '@/api/swaps';
import type { Swap } from '@/types/swap';
import { formatNumber, formatSats, isValidAmountInput, toNumber } from '@/lib/format';
import { compareDecimals, formatStablecoin, isPositiveDecimal } from '@/lib/stablecoin';
import { cn } from '@/lib/utils';

const SATS_PER_BTC = 100_000_000;
// Wait this long after the last keystroke before asking for a price.
const QUOTE_DELAY_MS = 500;

function newReference(): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `swap-${Date.now().toString(36)}-${random[0].toString(36)}${random[1].toString(36)}`;
}

// Sats (whole) as a BTC amount with 8 decimals, without floating point.
function satsToBtc(sats: string): string {
  const padded = sats.replace(/^0+(?=\d)/, '').padStart(9, '0');
  return `${padded.slice(0, -8)}.${padded.slice(-8)}`;
}

// A BTC amount (8 decimals) as whole sats.
function btcToSats(btc: string): number {
  const [whole, frac = ''] = btc.split('.');
  return Number(whole) * SATS_PER_BTC + Number((frac + '00000000').slice(0, 8));
}

function formatAmount(amount: string, asset: string): string {
  return asset === 'BTC' ? formatSats(btcToSats(amount)) : formatStablecoin(amount, asset);
}

// The bare number the "You get" box shows: sats for Bitcoin, up to 6 decimals for stablecoins.
function receiveFigure(swap: Swap): string {
  if (swap.to_asset === 'BTC') return formatNumber(btcToSats(swap.receive_amount), 0);
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(toNumber(swap.receive_amount) ?? 0);
}

const ASSET_LABELS: Record<string, string> = { BTC: 'Bitcoin', USDT: 'USDT', USDC: 'USDC' };
const unitLabel = (asset: string) => (asset === 'BTC' ? 'sats' : asset);

// The price: of a bitcoin in the stablecoin when Bitcoin is on either side, otherwise of one
// unit of what is sent.
function priceLine(swap: Swap): string {
  const send = toNumber(swap.send_amount) ?? 0;
  const receive = toNumber(swap.receive_amount) ?? 0;
  if (swap.from_asset !== 'BTC' && swap.to_asset !== 'BTC') {
    const rate = receive / send;
    return Number.isFinite(rate) ? `1 ${swap.from_asset} = ${formatNumber(rate, 4)} ${swap.to_asset}` : '—';
  }
  const stable = swap.from_asset === 'BTC' ? swap.to_asset : swap.from_asset;
  const perBtc = swap.from_asset === 'BTC' ? receive / send : send / receive;
  return Number.isFinite(perBtc) ? `1 BTC ≈ ${formatNumber(perBtc, 2)} ${stable}` : '—';
}

function AssetSelect({ label, assets, value, onChange }: { label: string; assets: string[]; value: string; onChange: (asset: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${label}: ${ASSET_LABELS[value] ?? value}`}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-glass-control px-3 py-1.5 text-sm font-semibold ring-1 ring-input transition-colors hover:bg-glass-control-active"
        >
          {ASSET_LABELS[value] ?? value}
          <ChevronDown aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      {/*
        The dialog and this popover ship different copies of Radix's layer
        code, so the dialog's "nothing outside me is clickable" rule also
        hits this list (portalled to <body>). Turn clicks back on for it.
      */}
      <PopoverContent align="end" className="w-40 p-1" style={{ pointerEvents: 'auto' }}>
        <ul role="listbox" aria-label={label}>
          {assets.map((asset) => (
            <li key={asset}>
              <button
                type="button"
                role="option"
                aria-selected={value === asset}
                onClick={() => { onChange(asset); setOpen(false); }}
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-glass-control"
              >
                {ASSET_LABELS[asset] ?? asset}
                {value === asset && <Check aria-hidden="true" className="h-4 w-4 text-brand" />}
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Swaps the business's own balance between Bitcoin, USDT and USDC on one screen: type what to
 * send, see what you get as you type (the price refreshes by itself), press Swap.
 * Nothing leaves the balance until Swap is pressed.
 * `stablecoins` holds the available balance of each stablecoin the account has (USDT, USDC).
 */
export function SwapDialog({ availableSats, stablecoins, onClose, onSwapped }: { availableSats: number; stablecoins: { asset: string; available: string }[]; onClose: () => void; onSwapped: () => void }) {
  const assets = ['BTC', ...stablecoins.map((b) => b.asset)];
  const [from, setFrom] = useState(assets[0]);
  const [to, setTo] = useState(assets[1]);
  const [amount, setAmount] = useState('');
  // The latest price, with the inputs it was asked for.
  const [priced, setPriced] = useState<{ key: string; swap: Swap } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [swapping, setSwapping] = useState(false);
  const [result, setResult] = useState<Swap | null>(null);
  // error: why no price could be given; swapError: why the last Swap press failed.
  const [error, setError] = useState('');
  const [swapError, setSwapError] = useState('');
  // Only the newest price request may update the screen.
  const request = useRef(0);
  // One reference per quote: a retry of the same confirmation is not made twice.
  const reference = useRef<{ quote: string; value: string } | null>(null);

  const fromBtc = from === 'BTC';
  const availableStable = stablecoins.find((b) => b.asset === from)?.available ?? '0';
  const sendAmount = amount.replace(/\.$/, '');
  const available = fromBtc ? formatSats(availableSats) : formatStablecoin(availableStable, from);
  const overBalance = isPositiveDecimal(sendAmount) && (fromBtc ? Number(sendAmount) > availableSats : compareDecimals(sendAmount, availableStable) === 1);
  const wantsPrice = isPositiveDecimal(sendAmount) && !overBalance;
  const key = `${from}>${to}:${sendAmount}`;
  // A price is only shown for exactly what is on screen now.
  const quote = wantsPrice && priced?.key === key ? priced.swap : null;
  const quoting = wantsPrice && !quote && !error;

  // Asks for a price shortly after the amount or the assets change, and again on `refresh`.
  useEffect(() => {
    const id = ++request.current;
    if (!wantsPrice) return;
    const timer = window.setTimeout(async () => {
      try {
        const swap = await swapsApi.quoteSwap(from, to, fromBtc ? satsToBtc(sendAmount) : sendAmount);
        if (id === request.current) { setPriced({ key, swap }); setError(''); }
      } catch (err) {
        if (id === request.current) setError(getErrorMessage(err));
      }
    }, QUOTE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [from, to, fromBtc, sendAmount, wantsPrice, key, refresh]);

  // A held price is refreshed by itself when it runs out, while the page is on screen.
  useEffect(() => {
    if (!quote?.expires_at || swapping) return;
    const ms = new Date(quote.expires_at).getTime() - Date.now() - 1500;
    const timer = window.setTimeout(() => { if (document.visibilityState === 'visible') setRefresh((n) => n + 1); }, Math.max(0, ms));
    return () => window.clearTimeout(timer);
  }, [quote, swapping]);

  // Picking an asset already on the other side swaps the two sides.
  const pick = (side: 'from' | 'to', asset: string) => {
    const other = side === 'from' ? to : from;
    const [nextFrom, nextTo] = side === 'from' ? [asset, asset === other ? from : other] : [asset === other ? to : other, asset];
    if (nextFrom !== from) setAmount('');
    setFrom(nextFrom);
    setTo(nextTo);
    setError('');
    setSwapError('');
  };

  const swap = async () => {
    if (!quote) return;
    if (reference.current?.quote !== quote.id) reference.current = { quote: quote.id, value: newReference() };
    setSwapping(true);
    setSwapError('');
    try {
      const done = await swapsApi.confirmSwap(quote.id, reference.current.value);
      setResult(done);
      onSwapped();
    } catch (err) {
      setSwapError(getErrorMessage(err));
      setRefresh((n) => n + 1);
    } finally {
      setSwapping(false);
    }
  };

  if (result) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{result.status === 'completed' ? 'Swap complete' : 'Swap in progress'}</DialogTitle>
            <DialogDescription>{result.status === 'completed' ? 'Your balances are updated.' : 'We\'re confirming the swap. Your balances update once it completes.'}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col items-center gap-3 py-6 text-center">
            {result.status === 'completed' ? <CheckCircle2 aria-hidden="true" className="h-10 w-10 text-positive" /> : <Loader2 aria-hidden="true" className="h-10 w-10 animate-spin text-muted-foreground" />}
            <p className="text-lg font-semibold">
              {formatAmount(result.send_amount, result.from_asset)} → {formatAmount(result.receive_amount, result.to_asset)}
            </p>
            <p className="text-sm text-muted-foreground">{priceLine(result)}</p>
          </DialogBody>
          <DialogFooter><DialogClose asChild><Button className="w-full">Done</Button></DialogClose></DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const buttonLabel = swapping ? 'Swapping…'
    : !isPositiveDecimal(sendAmount) ? 'Enter an amount'
    : overBalance ? 'Not enough balance'
    : quoting && !quote ? 'Getting price…'
    : 'Swap';

  return (
    <Dialog open onOpenChange={(o) => !o && !swapping && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Swap</DialogTitle>
          <DialogDescription>Convert between your balances. The price is shown before you swap.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); swap(); }} className="contents">
          <DialogBody className="space-y-1">
            <div className="rounded-xl bg-glass-control p-4 ring-1 ring-input">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <label htmlFor="swap-amount">You pay</label>
                <button type="button" onClick={() => { setAmount(fromBtc ? String(availableSats) : availableStable); setError(''); setSwapError(''); }} className="font-medium hover:text-foreground">
                  Balance {available} · <span className="text-brand">Max</span>
                </button>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="swap-amount"
                  inputMode={fromBtc ? 'numeric' : 'decimal'}
                  placeholder="0"
                  value={amount}
                  onChange={(e) => isValidAmountInput(e.target.value, fromBtc ? 0 : 6) && !(fromBtc && e.target.value.includes('.')) && (setAmount(e.target.value), setError(''), setSwapError(''))}
                  autoComplete="off"
                  autoFocus
                  aria-describedby="swap-unit"
                  className={cn('min-w-0 flex-1 bg-transparent text-2xl font-semibold outline-none placeholder:text-muted-foreground/50', overBalance && 'text-negative')}
                />
                <AssetSelect label="You pay" assets={assets} value={from} onChange={(a) => pick('from', a)} />
              </div>
              <p id="swap-unit" className="mt-1 text-xs text-muted-foreground">in {unitLabel(from)}</p>
            </div>

            <div className="relative z-10 -my-3 flex justify-center">
              <button
                type="button"
                onClick={() => pick('from', to)}
                aria-label="Swap direction"
                title="Swap direction"
                className="rounded-full bg-background p-2 ring-1 ring-input transition-colors hover:bg-glass-control"
              >
                <ArrowDownUp aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl p-4 ring-1 ring-input">
              <div className="text-xs text-muted-foreground">You get</div>
              <div className="mt-2 flex items-center gap-3">
                <output aria-live="polite" className={cn('min-w-0 flex-1 truncate text-2xl font-semibold', !quote && 'text-muted-foreground/50')}>
                  {quote ? receiveFigure(quote) : quoting ? <Loader2 aria-label="Getting price" className="h-6 w-6 animate-spin" /> : '0'}
                </output>
                <AssetSelect label="You get" assets={assets} value={to} onChange={(a) => pick('to', a)} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">in {unitLabel(to)}</p>
            </div>

            <div className="min-h-6 pt-2 text-center text-xs text-muted-foreground" role="status">
              {quote && priceLine(quote)}
            </div>

            {(swapError || error) && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
                <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
                {swapError || error}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="submit" className="w-full" size="lg" disabled={!quote || swapping || overBalance}>{buttonLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
