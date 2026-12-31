// Branta (https://branta.pro) lets a wallet check that a deposit address
// really is BitSpenda's before sending. A stablecoin address can only be
// checked from the QR the engine returns, which carries Branta's id and
// secret, so show that QR instead of the bare address whenever it is there.
export interface BrantaProof {
  /** Per stablecoin, the text of a QR a Branta-enabled wallet verifies. */
  qr: Record<string, string>;
  verify_url?: string;
  expires_at?: string;
}

/** The QR text for asset: Branta's when the engine sent one, else the address. */
export function depositQRValue(address: string | undefined, asset: string | undefined, branta?: BrantaProof | null): string {
  const proof = asset ? branta?.qr?.[asset.toUpperCase()] : undefined;
  return proof || address || '';
}
