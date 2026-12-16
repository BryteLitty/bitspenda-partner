import { apiClient } from './client';

export interface SandboxPass {
  pass: string;
  sandbox_api_url: string;
  expires_in: number;
}

export interface TestValue {
  area: string;
  value: string;
  outcome: string;
}

/** Live: a one-minute, one-use pass that signs this member in to test mode. */
export async function getSandboxPass(): Promise<SandboxPass> {
  const response = await apiClient.post<SandboxPass>('/tenant/sandbox/pass');
  return response.data;
}

/** Sandbox: trades a pass from live for a test-mode session. */
export async function signInWithPass(pass: string): Promise<{ access_token: string; refresh_token: string }> {
  const response = await apiClient.post<{ access_token: string; refresh_token: string }>('/tenant/auth/sandbox-handoff', { pass });
  return response.data;
}

export async function getTestValues(): Promise<TestValue[]> {
  const response = await apiClient.get<{ test_values: TestValue[] }>('/tenant/sandbox/test-values');
  return response.data.test_values ?? [];
}

export async function simulateLightning(paymentRequest: string, action: 'pay' | 'expire'): Promise<void> {
  await apiClient.post(`/tenant/sandbox/simulate/lightning/${action}`, { payment_request: paymentRequest });
}

export async function simulateDeposit(address: string, amount: string, currency: 'USDT' | 'USDC'): Promise<void> {
  await apiClient.post('/tenant/sandbox/simulate/deposit', { address, amount, currency });
}

export async function simulatePayout(payoutId: string, outcome: 'complete' | 'fail'): Promise<void> {
  await apiClient.post(`/tenant/sandbox/simulate/payouts/${encodeURIComponent(payoutId)}/${outcome}`);
}

export async function simulateCollection(reference: string, outcome: 'succeed' | 'fail'): Promise<void> {
  await apiClient.post(`/tenant/sandbox/simulate/collections/${encodeURIComponent(reference)}/${outcome}`);
}
