import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { depositQRValue } from '@/lib/branta';
import { BrantaNote } from '@/components/shared/BrantaNote';
import { AlertTriangle, ArrowUpRight, Inbox, RefreshCw, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge } from '@/components/ui/status-badge';
import { TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, RowAction, TableSkeletonRows } from '@/components/ui/table';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { CopyButton } from '@/components/shared/CopyButton';
import { LimitExceededAlert } from '@/components/shared/LimitExceededAlert';
import { DetailRow, HashRow } from '@/features/transactions/TransactionDialogs';
import * as stablecoinApi from '@/api/stablecoin';
import { isLimitExceeded } from '@/api/limits';
import { getErrorMessage } from '@/api/client';
import type { CollectionMarket, DepositAddress, StablecoinBalance, StablecoinCollection, StablecoinWithdrawal } from '@/types/stablecoin';
import { formatCurrency, formatDateTime, isValidAmountInput } from '@/lib/format';
import { activityLabel, compareDecimals, formatStablecoin, isPositiveDecimal, mobilePhone, networkLabel, networkOptions, networksForAsset } from '@/lib/stablecoin';
import { cn } from '@/lib/utils';
import { SimulateActions } from '@/features/sandbox/SimulateActions';
import * as sandboxApi from '@/api/sandbox';
import type { Stablecoins } from './useStablecoins';

// The countries collections can be in. Which of them this account may use comes from the API
// (GET /tenant/wallet/collection-markets); the others are shown greyed out.
const COLLECTION_COUNTRIES = [
  { value: 'GH', label: '🇬🇭 Ghana', name: 'Ghana', phone: '024 123 4567' },
  { value: 'UG', label: '🇺🇬 Uganda', name: 'Uganda', phone: '0772 123 456' },
  { value: 'KE', label: '🇰🇪 Kenya', name: 'Kenya', phone: '0712 345 678' },
];
// Kenya and Uganda are converted to USDT, so they credit a USDT balance only.
const USDT_ONLY = new Set(['KE', 'UG']);
const MOMO_LABELS: Record<string, string> = { mtn: 'MTN', telecel: 'Telecel', airteltigo: 'AirtelTigo', mpesa: 'M-Pesa', airtel: 'Airtel' };
const momoLabel = (network: string) => MOMO_LABELS[network] ?? network;
const COLLECTION_POLL_MS = 3000;

function newReference(prefix = 'wd'): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}-${Date.now().toString(36)}-${random[0].toString(36)}${random[1].toString(36)}`;
}

function FormError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
      <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
      {message}
    </div>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: { value: string; label: string; disabled?: boolean; note?: string }[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2 rounded-lg bg-glass-control p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            disabled={option.disabled}
            title={option.disabled ? option.note : undefined}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              value === option.value ? 'bg-glass-control-active text-foreground shadow-card ring-1 ring-input' : 'text-muted-foreground hover:text-foreground',
              option.disabled && 'cursor-not-allowed opacity-50 hover:text-muted-foreground',
            )}
          >
            {option.label}
            {option.disabled && option.note && <span className="ml-1.5 text-xs font-normal">· {option.note}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Select({ id, label, options, value, onChange }: { id: string; label: string; options: { value: string; label: string; disabled?: boolean }[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}

function DepositDialog({ asset, addresses, networks, onCreated, onClose }: { asset: string; addresses: DepositAddress[]; networks: string[]; onCreated: (address: DepositAddress) => void; onClose: () => void }) {
  const assetNetworks = networksForAsset(asset, networks);
  const [chain, setChain] = useState(assetNetworks[0] ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const current = addresses.find((a) => a.chain === chain);

  const create = async () => {
    setLoading(true);
    setError('');
    try {
      onCreated(await stablecoinApi.createDepositAddress(chain));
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
          <DialogTitle>Receive {asset}</DialogTitle>
          <DialogDescription>Pick the network, then send {asset} to your address on that network.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {error && <FormError message={error} />}
          <Select
            id="deposit-network"
            label="Network"
            options={networkOptions(asset, networks)}
            value={chain}
            onChange={(next) => { setChain(next); setError(''); }}
          />
          {current ? (
            <div className="space-y-3">
              <div className="flex justify-center">
                <div className="rounded-lg border bg-white p-3" role="img" aria-label="Deposit address QR code">
                  <QRCodeSVG value={depositQRValue(current.address, asset, current.branta)} size={188} level="M" />
                </div>
              </div>
              <BrantaNote branta={current.branta} asset={asset} />
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{networkLabel(current.chain)} address</span>
                  <CopyButton value={current.address} label="Address" showText />
                </div>
                <p data-testid="deposit-address" className="break-all rounded-lg border bg-muted p-3 font-mono text-xs">{current.address}</p>
              </div>
              <p className="text-sm">
                <span className="text-muted-foreground">Accepts: </span>
                <span className="font-medium">{current.assets.join(', ')}</span>
              </p>
              <div role="note" className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-subtle p-3 text-sm text-warning-subtle-foreground">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Send only {current.assets.join(' or ')} on {networkLabel(current.chain)} to this address. Anything else, or the same coin sent on another network, is lost and can't be recovered.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-lg bg-muted/60 px-4 py-6 text-center">
              <p className="text-sm text-muted-foreground">{chain ? `You don't have a ${networkLabel(chain)} deposit address yet.` : `${asset} can't be received on any available network.`}</p>
              <Button onClick={create} disabled={loading || !chain}>{loading ? 'Getting address…' : 'Get deposit address'}</Button>
            </div>
          )}
        </DialogBody>
        <DialogFooter><DialogClose asChild><Button variant="outline" disabled={loading}>Close</Button></DialogClose></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Amount, fee, total and status of a withdrawal, with a status refresh while it is processing. */
function WithdrawalDetails({ withdrawal, onChange }: { withdrawal: StablecoinWithdrawal; onChange: (next: StablecoinWithdrawal) => void }) {
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      onChange(await stablecoinApi.getStablecoinWithdrawal(withdrawal.reference));
    } catch {
      // Keep showing the last known state.
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <div className="space-y-4">
      <div role="status" className="flex flex-col items-center gap-2 rounded-lg bg-muted/60 px-4 py-4 text-center">
        <p className="num font-heading text-2xl font-semibold">{formatStablecoin(withdrawal.amount, withdrawal.asset)}</p>
        <StatusBadge status={withdrawal.status} />
        {withdrawal.status === 'processing' && (
          <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
            <RefreshCw aria-hidden="true" className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            Check status
          </Button>
        )}
      </div>
      <dl className="divide-y">
        <DetailRow label="Amount" value={formatStablecoin(withdrawal.amount, withdrawal.asset)} />
        <DetailRow label="Fee" value={formatStablecoin(withdrawal.fee, withdrawal.asset)} />
        <DetailRow label="Total" value={formatStablecoin(withdrawal.total, withdrawal.asset)} />
        <DetailRow label="Network" value={networkLabel(withdrawal.chain)} />
        <HashRow label="To address" value={withdrawal.address} />
        <DetailRow label="Reference" value={withdrawal.reference} copyable={withdrawal.reference} />
        <DetailRow label="Created" value={formatDateTime(withdrawal.created_at)} />
        <DetailRow label="Completed" value={withdrawal.completed_at ? formatDateTime(withdrawal.completed_at) : undefined} />
        {withdrawal.tx_hash && <HashRow label="Transaction hash" value={withdrawal.tx_hash} />}
      </dl>
    </div>
  );
}

function WithdrawDialog({ balance, networks, onClose, onSent }: { balance: StablecoinBalance; networks: string[]; onClose: () => void; onSent: () => void }) {
  const asset = balance.asset;
  const assetNetworks = networksForAsset(asset, networks);
  const [chain, setChain] = useState(assetNetworks[0] ?? '');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // A refusal by the account's limits, shown with its own heading.
  const [limitError, setLimitError] = useState('');
  const [result, setResult] = useState<StablecoinWithdrawal | null>(null);
  // The fee and total for the reviewed amount; null when the API can't quote it yet.
  const [quote, setQuote] = useState<{ fee: string; total: string } | null>(null);
  // One reference per set of details: a retry of the same withdrawal reuses it, so a request
  // that timed out but went through is not sent twice. Changed details get a new reference.
  const submission = useRef<{ key: string; reference: string } | null>(null);

  const decimals = balance.decimals;
  const available = balance.available;
  const sendAmount = amount.replace(/\.$/, '');
  const sendAddress = address.trim();

  const review = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chain) return setError(`${asset} can't be withdrawn on any available network.`);
    if (!sendAddress) return setError('Enter the address to send to.');
    if (!isPositiveDecimal(sendAmount)) return setError('Enter an amount greater than zero.');
    if (compareDecimals(sendAmount, available) === 1) return setError(`That's more than your available balance of ${formatStablecoin(available, asset)}.`);
    setError('');
    setLoading(true);
    try {
      const quoted = await stablecoinApi.quoteStablecoinWithdrawal(asset, chain, sendAmount);
      if (quoted && compareDecimals(quoted.total, available) === 1) {
        return setError(`With the ${formatStablecoin(quoted.fee, asset)} fee the total is ${formatStablecoin(quoted.total, asset)}, more than your available balance of ${formatStablecoin(available, asset)}.`);
      }
      setQuote(quoted);
      setStep('confirm');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const submit = async () => {
    const key = [asset, chain, sendAddress, sendAmount].join('|');
    if (submission.current?.key !== key) submission.current = { key, reference: newReference() };
    setLoading(true);
    setError('');
    setLimitError('');
    try {
      setResult(await stablecoinApi.createStablecoinWithdrawal({ asset, chain, address: sendAddress, amount: sendAmount, reference: submission.current.reference }));
      onSent();
    } catch (err) {
      if (isLimitExceeded(err)) setLimitError(getErrorMessage(err));
      else setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{result ? 'Withdrawal submitted' : step === 'confirm' ? 'Confirm withdrawal' : `Send ${asset}`}</DialogTitle>
          <DialogDescription>
            {result ? 'Its status updates in your withdrawals list.' : `Available: ${formatStablecoin(available, asset)}`}
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <>
            <DialogBody><WithdrawalDetails withdrawal={result} onChange={setResult} /></DialogBody>
            <DialogFooter><DialogClose asChild><Button>Done</Button></DialogClose></DialogFooter>
          </>
        ) : step === 'confirm' ? (
          <>
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              {limitError && <LimitExceededAlert message={limitError} />}
              <dl className="divide-y">
                <DetailRow label="Amount" value={formatStablecoin(sendAmount, asset)} />
                {quote && <DetailRow label="Fee" value={formatStablecoin(quote.fee, asset)} />}
                {quote && <DetailRow label="Total from your balance" value={formatStablecoin(quote.total, asset)} />}
                <DetailRow label="Network" value={networkLabel(chain)} />
                <div className="space-y-1 py-2">
                  <dt className="text-sm text-muted-foreground">To address</dt>
                  <dd className="break-all font-mono text-xs">{sendAddress}</dd>
                </div>
              </dl>
              <div role="note" className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-subtle p-3 text-sm text-warning-subtle-foreground">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  {!quote && 'A network fee is charged on top of the amount; the fee and total are shown once the withdrawal is submitted. '}
                  Check the address and network: a withdrawal can't be reversed.
                </p>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setError(''); setLimitError(''); setStep('form'); }} disabled={loading}>Back</Button>
              <Button onClick={submit} disabled={loading}>{loading ? 'Sending…' : 'Confirm withdrawal'}</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={review} className="contents">
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              <Select id="withdraw-network" label="Network" options={networkOptions(asset, networks)} value={chain} onChange={setChain} />
              <div className="space-y-2">
                <Label htmlFor="withdraw-address">Address</Label>
                <Input id="withdraw-address" placeholder={`${asset} address on ${chain ? networkLabel(chain) : 'the network'}`} value={address} onChange={(e) => setAddress(e.target.value)} className="font-mono text-sm" autoComplete="off" spellCheck={false} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="withdraw-amount">Amount ({asset})</Label>
                <Input id="withdraw-amount" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => isValidAmountInput(e.target.value, decimals) && setAmount(e.target.value)} autoComplete="off" required />
                <p className="text-xs text-muted-foreground">The network fee is added on top of this amount.</p>
              </div>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" disabled={loading}>{loading ? 'Checking the fee…' : 'Review'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function WithdrawalDialog({ withdrawal, onClose }: { withdrawal: StablecoinWithdrawal; onClose: () => void }) {
  const [current, setCurrent] = useState(withdrawal);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Withdrawal details</DialogTitle>
          <DialogDescription>{current.asset} on {networkLabel(current.chain)}</DialogDescription>
        </DialogHeader>
        <DialogBody><WithdrawalDetails withdrawal={current} onChange={setCurrent} /></DialogBody>
        <DialogFooter><DialogClose asChild><Button variant="outline">Close</Button></DialogClose></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Amount, rate, fee and what is credited for a collection. While it is pending the status is
 * re-read every few seconds, until the customer pays or the collection fails.
 */
function CollectionDetails({ collection, onChange }: { collection: StablecoinCollection; onChange: (next: StablecoinCollection) => void }) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  const { reference, status } = collection;
  useEffect(() => {
    if (status !== 'pending') return;
    let active = true;
    const timer = setInterval(() => {
      stablecoinApi.getCollection(reference).then(
        (next) => active && onChangeRef.current(next),
        () => {}, // Keep showing the last known state; the next tick retries.
      );
    }, COLLECTION_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [reference, status]);

  return (
    <div className="space-y-4">
      <div role="status" className="flex flex-col items-center gap-2 rounded-lg bg-muted/60 px-4 py-4 text-center">
        <p className="num font-heading text-2xl font-semibold">{formatCurrency(collection.amount, collection.currency)}</p>
        <StatusBadge status={collection.status} />
        {status === 'pending' && <p className="text-sm text-muted-foreground">Waiting for the customer to approve the prompt on their phone…</p>}
        {status === 'pending' && (
          <SimulateActions
            className="mt-2"
            actions={[
              { label: 'Customer approves', done: 'Approved. It shows as paid on the next check, within a minute.', run: () => sandboxApi.simulateCollection(collection.reference, 'succeed') },
              { label: 'Customer declines', done: 'Declined. It shows as failed on the next check, within a minute.', tone: 'negative', run: () => sandboxApi.simulateCollection(collection.reference, 'fail') },
            ]}
          />
        )}
        {status === 'failed' && <p className="text-sm text-muted-foreground">{collection.message || 'The customer was not charged and nothing was credited.'}</p>}
      </div>
      <dl className="divide-y">
        <DetailRow label="Amount" value={formatCurrency(collection.amount, collection.currency)} />
        <DetailRow label="Rate" value={`1 ${collection.currency} = ${formatStablecoin(collection.rate, collection.asset)}`} />
        <DetailRow label="Converted" value={formatStablecoin(collection.gross, collection.asset)} />
        <DetailRow label="Fee" value={formatStablecoin(collection.fee, collection.asset)} />
        <DetailRow label={status === 'succeeded' ? 'Credited' : 'Credited when paid'} value={formatStablecoin(collection.credited, collection.asset)} />
        <DetailRow label="Customer phone" value={collection.phone} />
        <DetailRow label="Network" value={momoLabel(collection.network)} />
        <DetailRow label="Reference" value={collection.reference} copyable={collection.reference} />
        <DetailRow label="Created" value={formatDateTime(collection.created_at)} />
        <DetailRow label="Completed" value={collection.completed_at ? formatDateTime(collection.completed_at) : undefined} />
      </dl>
    </div>
  );
}

function CollectDialog({ balances, onClose, onCreated }: { balances: StablecoinBalance[]; onClose: () => void; onCreated: () => void }) {
  const [markets, setMarkets] = useState<CollectionMarket[] | null>(null);
  const [picked, setCountry] = useState('');
  const [pickedAsset, setAsset] = useState('');
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [pickedNetwork, setNetwork] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<StablecoinCollection | null>(null);
  // One reference per set of details, reused on retry, so the customer is never prompted twice
  // for a request that timed out but went through. Changed details get a new reference.
  const submission = useRef<{ key: string; reference: string } | null>(null);

  // What is picked, kept valid: the first country this account can use, the country's first
  // network, and an asset the country credits.
  const hasUsdt = balances.some((b) => b.asset === 'USDT');
  const usable = (markets ?? []).filter((m) => !USDT_ONLY.has(m.country) || hasUsdt);
  const market = usable.find((m) => m.country === picked) ?? usable[0];
  const country = market?.country ?? 'GH';
  const network = market?.networks.includes(pickedNetwork) ? pickedNetwork : (market?.networks[0] ?? '');
  const assets = USDT_ONLY.has(country) ? balances.filter((b) => b.asset === 'USDT') : balances;
  const asset = assets.some((b) => b.asset === pickedAsset) ? pickedAsset : (assets[0]?.asset ?? '');
  const countryInfo = COLLECTION_COUNTRIES.find((c) => c.value === country) ?? COLLECTION_COUNTRIES[0];

  useEffect(() => {
    let live = true;
    stablecoinApi.getCollectionMarkets()
      .then((list) => live && setMarkets(list))
      .catch((err) => {
        if (!live) return;
        // Only an API without the route means Ghana only; any other failure offers nothing.
        setMarkets([]);
        setError(getErrorMessage(err));
      });
    return () => { live = false; };
  }, []);

  const pickCountry = (value: string) => {
    setCountry(value);
    setError('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!market) return;
    const sendAmount = amount.replace(/\.$/, '');
    const sendPhone = mobilePhone(country, phone);
    if (!isPositiveDecimal(sendAmount)) return setError('Enter an amount greater than zero.');
    if ((market.min && compareDecimals(sendAmount, market.min) === -1) || (market.max && compareDecimals(sendAmount, market.max) === 1)) {
      return setError(`Enter an amount from ${market.currency} ${market.min ?? '0'}${market.max ? ` to ${market.currency} ${market.max}` : ''}.`);
    }
    if (!sendPhone) return setError(`Enter a ${countryInfo.name} mobile number, like ${countryInfo.phone}.`);
    const key = [country, asset, sendAmount, sendPhone, network].join('|');
    if (submission.current?.key !== key) submission.current = { key, reference: newReference('col') };
    setLoading(true);
    setError('');
    try {
      setResult(
        await stablecoinApi.createCollection({
          asset,
          country,
          currency: market.currency,
          amount: sendAmount,
          phone: sendPhone,
          network,
          reference: submission.current.reference,
        }),
      );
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
          <DialogTitle>{result ? 'Collection requested' : 'Collect from a customer'}</DialogTitle>
          <DialogDescription>
            {result
              ? 'The customer has a mobile money prompt on their phone.'
              : `Your customer pays by mobile money in ${countryInfo.name}; you receive it in your ${USDT_ONLY.has(country) ? 'USDT' : 'stablecoin'} balance.`}
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <>
            <DialogBody><CollectionDetails collection={result} onChange={setResult} /></DialogBody>
            <DialogFooter><DialogClose asChild><Button>Done</Button></DialogClose></DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="contents">
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              {!markets && <p className="text-sm text-muted-foreground">Loading the countries you can collect in…</p>}
              {markets && !usable.length && !error && (
                <p className="text-sm text-muted-foreground">Mobile money collections are not enabled for your account in any country. Contact support to enable them.</p>
              )}
              {market && (
                <>
                  <Choice
                    label="Country"
                    options={COLLECTION_COUNTRIES.map((c) => {
                      const listed = markets?.some((m) => m.country === c.value);
                      const open = usable.some((m) => m.country === c.value);
                      return { value: c.value, label: c.label, disabled: !open, note: listed ? 'Needs a USDT balance' : 'Not enabled' };
                    })}
                    value={country}
                    onChange={pickCountry}
                  />
                  {assets.length > 1 && <Choice label="Receive in" options={assets.map((b) => ({ value: b.asset, label: b.asset }))} value={asset} onChange={setAsset} />}
                  <div className="space-y-2">
                    <Label htmlFor="collect-amount">Amount ({market.currency})</Label>
                    <Input id="collect-amount" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => isValidAmountInput(e.target.value) && setAmount(e.target.value)} autoComplete="off" required />
                    {(market.min || market.max) && (
                      <p className="text-xs text-muted-foreground">
                        {market.min && market.max ? `From ${market.currency} ${market.min} to ${market.currency} ${market.max}.` : market.min ? `At least ${market.currency} ${market.min}.` : `At most ${market.currency} ${market.max}.`}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="collect-phone">Customer phone</Label>
                    <Input id="collect-phone" type="tel" inputMode="tel" placeholder={countryInfo.phone} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" required />
                  </div>
                  <Select id="collect-network" label="Mobile money network" options={market.networks.map((n) => ({ value: n, label: momoLabel(n) }))} value={network} onChange={setNetwork} />
                </>
              )}
              <p className="text-xs text-muted-foreground">The rate, fee and the amount credited are shown once the request is sent. Your balance is credited only when the customer pays.</p>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline" disabled={loading}>Cancel</Button></DialogClose>
              <Button type="submit" disabled={loading || !market}>{loading ? 'Sending…' : 'Send payment prompt'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CollectionDialog({ collection, onClose }: { collection: StablecoinCollection; onClose: () => void }) {
  const [current, setCurrent] = useState(collection);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Collection details</DialogTitle>
          <DialogDescription>{momoLabel(current.network)} mobile money into {current.asset}</DialogDescription>
        </DialogHeader>
        <DialogBody><CollectionDetails collection={current} onChange={setCurrent} /></DialogBody>
        <DialogFooter><DialogClose asChild><Button variant="outline">Close</Button></DialogClose></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The stablecoin tabs of the wallet's activity card. */
export function StablecoinTabTriggers({ s }: { s: Stablecoins }) {
  return (
    <>
      {s.activityOn && <TabsTrigger value="stablecoin-activity">Stablecoin activity</TabsTrigger>}
      <TabsTrigger value="stablecoin-deposits">Stablecoin deposits</TabsTrigger>
      <TabsTrigger value="stablecoin-withdrawals">Stablecoin withdrawals</TabsTrigger>
      {s.collectionsOn && <TabsTrigger value="stablecoin-collections">Collections</TabsTrigger>}
    </>
  );
}

export function StablecoinTabPanels({ s }: { s: Stablecoins }) {
  return (
    <>
    {s.activityOn && (
      <TabsContent value="stablecoin-activity" className="m-0">
        {s.activity.error ? (
          <ErrorState message={s.activity.error} onRetry={s.activity.reload} />
        ) : !s.activity.loading && s.activity.data?.length === 0 ? (
          <EmptyState icon={<Inbox />} title="No stablecoin activity yet" description="Every change to your USDT and USDC balances will appear here." />
        ) : (
          <TableContainer className={cn(s.activity.refreshing && 'opacity-60')}>
            <Table>
              <TableCaption hidden>Stablecoin activity</TableCaption>
              <THead>
                <tr>
                  <Th>What</Th>
                  <Th numeric>Amount</Th>
                  <Th numeric className="hidden md:table-cell">Date</Th>
                </tr>
              </THead>
              <TBody>
                {s.activity.loading ? (
                  <TableSkeletonRows cols={3} rows={4} />
                ) : (
                  s.activity.data?.map((a) => (
                    <Tr key={a.id} data-testid="stablecoin-activity-row">
                      <Td>
                        <span className="font-medium">{activityLabel(a)}</span>
                        <p className="text-xs text-muted-foreground">
                          {a.asset}
                          {a.payout_id && <> · Payout <code className="font-mono" title={a.payout_id}>{a.payout_id.slice(0, 8)}</code></>}
                          <span className="md:hidden"> · {formatDateTime(a.created_at)}</span>
                        </p>
                      </Td>
                      <Td numeric className={cn('font-medium', a.direction === 'in' ? 'text-positive' : 'text-foreground')}>
                        <span className="sr-only">{a.direction === 'in' ? 'In' : 'Out'} </span>
                        <span aria-hidden="true">{a.direction === 'in' ? '+' : '−'}</span>
                        {formatStablecoin(a.amount, a.asset)}
                      </Td>
                      <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(a.created_at)}</Td>
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
          </TableContainer>
        )}
      </TabsContent>
    )}

    <TabsContent value="stablecoin-deposits" className="m-0">
      {s.deposits.error ? (
        <ErrorState message={s.deposits.error} onRetry={s.deposits.reload} />
      ) : !s.deposits.loading && s.deposits.data?.length === 0 ? (
        <EmptyState icon={<Inbox />} title="No stablecoin deposits yet" description="Deposits credited to your balance will appear here." />
      ) : (
        <TableContainer className={cn(s.deposits.refreshing && 'opacity-60')}>
          <Table>
            <TableCaption hidden>Stablecoin deposits</TableCaption>
            <THead>
              <tr>
                <Th>Asset</Th>
                <Th numeric>Amount</Th>
                <Th numeric className="hidden sm:table-cell">Fee</Th>
                <Th numeric>Credited</Th>
                <Th className="hidden lg:table-cell">Transaction</Th>
                <Th numeric className="hidden md:table-cell">Date</Th>
              </tr>
            </THead>
            <TBody>
              {s.deposits.loading ? (
                <TableSkeletonRows cols={6} rows={4} />
              ) : (
                s.deposits.data?.map((d) => (
                  <Tr key={d.id}>
                    <Td>
                      <span className="font-medium">{d.asset}</span>
                      <p className="text-xs text-muted-foreground">{networkLabel(d.chain)}</p>
                    </Td>
                    <Td numeric>{formatStablecoin(d.amount)}</Td>
                    <Td numeric className="hidden text-muted-foreground sm:table-cell">{formatStablecoin(d.fee)}</Td>
                    <Td numeric className="font-medium">{formatStablecoin(d.credited)}</Td>
                    <Td className="hidden lg:table-cell">
                      {d.tx_hash && (
                        <span className="flex items-center gap-1">
                          <code className="font-mono text-xs" title={d.tx_hash}>{d.tx_hash.length > 20 ? `${d.tx_hash.slice(0, 10)}…${d.tx_hash.slice(-6)}` : d.tx_hash}</code>
                          <CopyButton value={d.tx_hash} label="Transaction hash" />
                        </span>
                      )}
                    </Td>
                    <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(d.credited_at)}</Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
        </TableContainer>
      )}
    </TabsContent>

    <TabsContent value="stablecoin-withdrawals" className="m-0">
      {s.withdrawals.error ? (
        <ErrorState message={s.withdrawals.error} onRetry={s.withdrawals.reload} />
      ) : !s.withdrawals.loading && s.withdrawals.data?.length === 0 ? (
        <EmptyState icon={<ArrowUpRight />} title="No withdrawals yet" description="Stablecoins you send from your balance will appear here." />
      ) : (
        <TableContainer className={cn(s.withdrawals.refreshing && 'opacity-60')}>
          <Table>
            <TableCaption hidden>Stablecoin withdrawals</TableCaption>
            <THead>
              <tr>
                <Th>To</Th>
                <Th>Status</Th>
                <Th numeric>Amount</Th>
                <Th numeric className="hidden sm:table-cell">Fee</Th>
                <Th numeric className="hidden md:table-cell">Created</Th>
              </tr>
            </THead>
            <TBody>
              {s.withdrawals.loading ? (
                <TableSkeletonRows cols={5} rows={4} />
              ) : (
                s.withdrawals.data?.map((w) => (
                  <Tr key={w.reference} interactive>
                    <Td>
                      <RowAction onClick={() => s.setSelectedWithdrawal(w)} className="block max-w-[14rem] truncate font-mono text-xs font-medium">{w.address}</RowAction>
                      <p className="text-xs text-muted-foreground">{w.asset} · {networkLabel(w.chain)}</p>
                    </Td>
                    <Td><StatusBadge status={w.status} /></Td>
                    <Td numeric className="font-medium">{formatStablecoin(w.amount, w.asset)}</Td>
                    <Td numeric className="hidden text-muted-foreground sm:table-cell">{formatStablecoin(w.fee)}</Td>
                    <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(w.created_at)}</Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
        </TableContainer>
      )}
    </TabsContent>

    {s.collectionsOn && (
      <TabsContent value="stablecoin-collections" className="m-0">
        {s.collections.error ? (
          <ErrorState message={s.collections.error} onRetry={s.collections.reload} />
        ) : !s.collections.loading && s.collections.data?.length === 0 ? (
          <EmptyState icon={<Smartphone />} title="No collections yet" description="Mobile money payments you collect from customers will appear here." />
        ) : (
          <TableContainer className={cn(s.collections.refreshing && 'opacity-60')}>
            <Table>
              <TableCaption hidden>Stablecoin collections</TableCaption>
              <THead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Status</Th>
                  <Th numeric>Amount</Th>
                  <Th numeric>Credited</Th>
                  <Th numeric className="hidden md:table-cell">Created</Th>
                </tr>
              </THead>
              <TBody>
                {s.collections.loading ? (
                  <TableSkeletonRows cols={5} rows={4} />
                ) : (
                  s.collections.data?.map((c) => (
                    <Tr key={c.reference} interactive>
                      <Td>
                        <RowAction onClick={() => s.setSelectedCollection(c)} className="num block font-medium">{c.phone}</RowAction>
                        <p className="text-xs text-muted-foreground">{momoLabel(c.network)}</p>
                      </Td>
                      <Td><StatusBadge status={c.status} /></Td>
                      <Td numeric className="font-medium">{formatCurrency(c.amount, c.currency)}</Td>
                      <Td numeric className={cn(c.status !== 'succeeded' && 'text-muted-foreground')}>{c.status === 'failed' ? '—' : formatStablecoin(c.credited, c.asset)}</Td>
                      <Td numeric className="hidden text-muted-foreground md:table-cell">{formatDateTime(c.created_at)}</Td>
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
          </TableContainer>
        )}
      </TabsContent>
    )}
    </>
  );
}

export function StablecoinDialogs({ s }: { s: Stablecoins }) {
  const { networks, addresses, withdrawals, collections } = s;
  const withdrawFrom = s.dialog?.kind === 'withdraw' ? s.balances.find((b) => b.asset === s.dialog?.asset) : undefined;
  return (
    <>
      {s.dialog?.kind === 'deposit' && (
        <DepositDialog
          asset={s.dialog.asset}
          addresses={addresses.data?.addresses ?? []}
          networks={networks}
          onCreated={(created) =>
            addresses.setData((prev) => ({
              networks: prev?.networks ?? networks,
              addresses: [...(prev?.addresses ?? []).filter((a) => a.chain !== created.chain), created],
            }))
          }
          onClose={() => s.setDialog(null)}
        />
      )}
      {withdrawFrom && (
        <WithdrawDialog balance={withdrawFrom} networks={networks} onClose={() => s.setDialog(null)} onSent={() => { s.reloadBalances(); withdrawals.reload(); }} />
      )}
      {s.dialog?.kind === 'collect' && (
        <CollectDialog balances={s.balances} onClose={() => { s.setDialog(null); collections.reload(); s.reloadBalances(); }} onCreated={collections.reload} />
      )}
      {s.selectedCollection && (
        <CollectionDialog collection={s.selectedCollection} onClose={() => { s.setSelectedCollection(null); collections.reload(); s.reloadBalances(); }} />
      )}
      {s.selectedWithdrawal && (
        <WithdrawalDialog withdrawal={s.selectedWithdrawal} onClose={() => { s.setSelectedWithdrawal(null); withdrawals.reload(); s.reloadBalances(); }} />
      )}
    </>
  );
}
