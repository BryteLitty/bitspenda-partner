// A swap between the business's own balances (BTC <-> USDT), priced by a short-lived quote.
export interface Swap {
  id: string;
  from_asset: string;
  to_asset: string;
  // In major units: BTC with 8 decimals, USDT with 6.
  send_amount: string;
  receive_amount: string;
  // receive_amount per unit of send_amount
  rate: string;
  status: 'quoted' | 'processing' | 'completed' | 'failed';
  reference?: string;
  expires_at?: string;
  created_at: string;
  confirmed_at?: string;
  completed_at?: string;
}
