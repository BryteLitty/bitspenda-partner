import type { BrantaProof } from '@/lib/branta';

/** A line under a deposit QR that Branta can verify; nothing when it can't. */
export function BrantaNote({ branta, asset }: { branta?: BrantaProof; asset: string }) {
  if (!branta?.qr?.[asset.toUpperCase()]) return null;
  return (
    <p className="text-center text-xs text-muted-foreground">
      Scan with a Branta-enabled wallet to confirm this {asset} address is BitSpenda's.
      {branta.verify_url && (
        <>
          {' '}
          <a href={branta.verify_url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">
            Verify with Branta
          </a>
        </>
      )}
    </p>
  );
}
