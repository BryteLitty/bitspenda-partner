import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Inbox, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, RowAction, TableSkeletonRows } from '@/components/ui/table';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { CopyButton } from '@/components/shared/CopyButton';
import { CoinIcon, type CoinKind } from '@/components/brand/CoinIcon';
import { DetailRow, HashRow } from '@/features/transactions/TransactionDialogs';
import { useAsync } from '@/hooks/useAsync';
import * as stablecoinApi from '@/api/stablecoin';
import { getErrorMessage } from '@/api/client';
import type { DepositAddress, StablecoinBalance, StablecoinWithdrawal } from '@/types/stablecoin';
import { formatDateTime, isValidAmountInput } from '@/lib/format';
import { STABLECOIN_NETWORKS, compareDecimals, formatStablecoin, isPositiveDecimal, networkLabel, networksForAsset } from '@/lib/stablecoin';
import { cn } from '@/lib/utils';

const LIST_LIMIT = 50;

const COIN_KINDS: Record<string, CoinKind> = { USDT: 'usdt', USDC: 'usdc' };

function newReference(): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `wd-${Date.now().toString(36)}-${random[0].toString(36)}${random[1].toString(36)}`;
}

function FormError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
      <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
      {message}
    </div>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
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
            onClick={() => onChange(option.value)}
            className={cn('flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors', value === option.value ? 'bg-glass-control-active text-foreground shadow-card ring-1 ring-input' : 'text-muted-foreground hover:text-foreground')}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function DepositDialog({ addresses, networks, onCreated, onClose }: { addresses: DepositAddress[]; networks: string[]; onCreated: (address: DepositAddress) => void; onClose: () => void }) {
  const [chain, setChain] = useState(networks[0] ?? '');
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
          <DialogTitle>Deposit stablecoins</DialogTitle>
          <DialogDescription>Pick a network, then send to your address on that network.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {error && <FormError message={error} />}
          <Choice
            label="Network"
            options={networks.map((n) => ({ value: n, label: networkLabel(n) }))}
            value={chain}
            onChange={(next) => { setChain(next); setError(''); }}
          />
          {current ? (
            <div className="space-y-3">
              <div className="flex justify-center">
                <div className="rounded-lg border bg-white p-3" role="img" aria-label="Deposit address QR code">
                  <QRCodeSVG value={current.address} size={188} />
                </div>
              </div>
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
              <p className="text-sm text-muted-foreground">You don't have a {networkLabel(chain)} deposit address yet.</p>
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

function WithdrawDialog({ balances, networks, onClose, onSent }: { balances: StablecoinBalance[]; networks: string[]; onClose: () => void; onSent: () => void }) {
  const [asset, setAsset] = useState(() => (balances.find((b) => isPositiveDecimal(b.available)) ?? balances[0]).asset);
  const assetNetworks = networksForAsset(asset, networks);
  const [chain, setChain] = useState(assetNetworks[0] ?? '');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<StablecoinWithdrawal | null>(null);
  // One reference per set of details: a retry of the same withdrawal reuses it, so a request
  // that timed out but went through is not sent twice. Changed details get a new reference.
  const submission = useRef<{ key: string; reference: string } | null>(null);

  const balance = balances.find((b) => b.asset === asset);
  const decimals = balance?.decimals ?? 6;
  const available = balance?.available ?? '0';
  const sendAmount = amount.replace(/\.$/, '');
  const sendAddress = address.trim();

  const selectAsset = (next: string) => {
    setAsset(next);
    setChain(networksForAsset(next, networks)[0] ?? '');
    setError('');
  };

  const review = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chain) return setError(`${asset} can't be withdrawn on any available network.`);
    if (!sendAddress) return setError('Enter the address to send to.');
    if (!isPositiveDecimal(sendAmount)) return setError('Enter an amount greater than zero.');
    if (compareDecimals(sendAmount, available) === 1) return setError(`That's more than your available balance of ${formatStablecoin(available, asset)}.`);
    setError('');
    setStep('confirm');
  };

  const submit = async () => {
    const key = [asset, chain, sendAddress, sendAmount].join('|');
    if (submission.current?.key !== key) submission.current = { key, reference: newReference() };
    setLoading(true);
    setError('');
    try {
      setResult(await stablecoinApi.createStablecoinWithdrawal({ asset, chain, address: sendAddress, amount: sendAmount, reference: submission.current.reference }));
      onSent();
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
          <DialogTitle>{result ? 'Withdrawal submitted' : step === 'confirm' ? 'Confirm withdrawal' : 'Withdraw stablecoins'}</DialogTitle>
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
              <dl className="divide-y">
                <DetailRow label="Amount" value={formatStablecoin(sendAmount, asset)} />
                <DetailRow label="Network" value={networkLabel(chain)} />
                <div className="space-y-1 py-2">
                  <dt className="text-sm text-muted-foreground">To address</dt>
                  <dd className="break-all font-mono text-xs">{sendAddress}</dd>
                </div>
              </dl>
              <div role="note" className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-subtle p-3 text-sm text-warning-subtle-foreground">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  A network fee is charged on top of the amount; the fee and total are shown once the withdrawal is submitted. Check the address and network: a withdrawal can't be reversed.
                </p>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setError(''); setStep('form'); }} disabled={loading}>Back</Button>
              <Button onClick={submit} disabled={loading}>{loading ? 'Sending…' : 'Confirm withdrawal'}</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={review} className="contents">
            <DialogBody className="space-y-4">
              {error && <FormError message={error} />}
              {balances.length > 1 && <Choice label="Asset" options={balances.map((b) => ({ value: b.asset, label: b.asset }))} value={asset} onChange={selectAsset} />}
              <Choice label="Network" options={assetNetworks.map((n) => ({ value: n, label: networkLabel(n) }))} value={chain} onChange={setChain} />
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
              <Button type="submit">Review</Button>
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

function StablecoinWallet({ balances, refreshing, onReload }: { balances: StablecoinBalance[]; refreshing: boolean; onReload: () => void }) {
  const [dialog, setDialog] = useState<'deposit' | 'withdraw' | null>(null);
  const [selected, setSelected] = useState<StablecoinWithdrawal | null>(null);
  const [tab, setTab] = useState('deposits');

  const addresses = useAsync(stablecoinApi.listDepositAddresses, 'stablecoin-addresses');
  const deposits = useAsync(() => stablecoinApi.listStablecoinDeposits(LIST_LIMIT), 'stablecoin-deposits');
  const withdrawals = useAsync(() => stablecoinApi.listStablecoinWithdrawals(LIST_LIMIT), 'stablecoin-withdrawals');

  const networks = addresses.data?.networks ?? STABLECOIN_NETWORKS;
  const reloadAll = () => {
    onReload();
    addresses.reload();
    deposits.reload();
    withdrawals.reload();
  };
  const busy = refreshing || deposits.refreshing || withdrawals.refreshing;

  return (
    <section aria-labelledby="stablecoins-title" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 id="stablecoins-title" className="font-heading text-lg font-semibold">Stablecoins</h2>
          <p className="mt-1 text-sm text-muted-foreground">Your USDT and USDC balances, deposits and withdrawals.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" onClick={reloadAll} disabled={busy} aria-label="Refresh stablecoins" title="Refresh">
            <RefreshCw aria-hidden="true" className={cn('h-4 w-4', busy && 'animate-spin')} />
          </Button>
          <Button variant="outline" onClick={() => setDialog('deposit')}>
            <ArrowDownLeft aria-hidden="true" className="h-4 w-4" />
            Deposit
          </Button>
          <Button onClick={() => setDialog('withdraw')} disabled={!balances.some((b) => isPositiveDecimal(b.available))}>
            <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            Withdraw
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {balances.map((b) => (
          <StatCard
            key={b.asset}
            label={`${b.asset} available`}
            value={formatStablecoin(b.available, b.asset)}
            hint={`Reserved: ${formatStablecoin(b.reserved, b.asset)}`}
            art={COIN_KINDS[b.asset] ? <CoinIcon kind={COIN_KINDS[b.asset]} size={32} /> : undefined}
          />
        ))}
      </div>

      <Card className="overflow-hidden">
        <Tabs value={tab} onValueChange={setTab}>
          <div className="border-b px-5 pt-3">
            <TabsList>
              <TabsTrigger value="deposits">Stablecoin deposits</TabsTrigger>
              <TabsTrigger value="withdrawals">Withdrawals</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="deposits" className="m-0">
            {deposits.error ? (
              <ErrorState message={deposits.error} onRetry={deposits.reload} />
            ) : !deposits.loading && deposits.data?.length === 0 ? (
              <EmptyState icon={<Inbox />} title="No stablecoin deposits yet" description="Deposits credited to your balance will appear here." action={<Button variant="outline" onClick={() => setDialog('deposit')}>Deposit</Button>} />
            ) : (
              <TableContainer className={cn(deposits.refreshing && 'opacity-60')}>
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
                    {deposits.loading ? (
                      <TableSkeletonRows cols={6} rows={4} />
                    ) : (
                      deposits.data?.map((d) => (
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

          <TabsContent value="withdrawals" className="m-0">
            {withdrawals.error ? (
              <ErrorState message={withdrawals.error} onRetry={withdrawals.reload} />
            ) : !withdrawals.loading && withdrawals.data?.length === 0 ? (
              <EmptyState icon={<ArrowUpRight />} title="No withdrawals yet" description="Stablecoins you send from your balance will appear here." />
            ) : (
              <TableContainer className={cn(withdrawals.refreshing && 'opacity-60')}>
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
                    {withdrawals.loading ? (
                      <TableSkeletonRows cols={5} rows={4} />
                    ) : (
                      withdrawals.data?.map((w) => (
                        <Tr key={w.reference} interactive>
                          <Td>
                            <RowAction onClick={() => setSelected(w)} className="block max-w-[14rem] truncate font-mono text-xs font-medium">{w.address}</RowAction>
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
        </Tabs>
      </Card>

      {dialog === 'deposit' && (
        <DepositDialog
          addresses={addresses.data?.addresses ?? []}
          networks={networks}
          onCreated={(created) =>
            addresses.setData((prev) => ({
              networks: prev?.networks ?? networks,
              addresses: [...(prev?.addresses ?? []).filter((a) => a.chain !== created.chain), created],
            }))
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'withdraw' && (
        <WithdrawDialog balances={balances} networks={networks} onClose={() => setDialog(null)} onSent={() => { onReload(); withdrawals.reload(); }} />
      )}
      {selected && <WithdrawalDialog withdrawal={selected} onClose={() => { setSelected(null); withdrawals.reload(); onReload(); }} />}
    </section>
  );
}

/**
 * USDT / USDC balances on the wallet page. Renders nothing while stablecoins are not
 * enabled for the platform (the API answers 403), so the Bitcoin wallet is unaffected.
 */
export function StablecoinSection() {
  const balances = useAsync(
    () => stablecoinApi.getStablecoinBalances().catch((err) => {
      if (stablecoinApi.isStablecoinUnavailable(err)) return [];
      throw err;
    }),
    'stablecoin-balances',
  );

  if (balances.error && !balances.data?.length) {
    return (
      <Card>
        <ErrorState message={`Couldn't load your stablecoin balances. ${balances.error}`} onRetry={balances.reload} />
      </Card>
    );
  }
  if (!balances.data?.length) return null;
  return <StablecoinWallet balances={balances.data} refreshing={balances.refreshing} onReload={balances.reload} />;
}
