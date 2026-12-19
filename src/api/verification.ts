import { apiClient } from './client';

/** Online verification (Didit) as the business dashboard sees it: statuses only. */
export interface VerificationOverview {
  enabled: boolean;
  manual_allowed: boolean;
  kyb_check_status: string | null;
  kyc_check_status: string | null;
  /** The signed-in admin's own identity is approved: the business check opens after it. */
  identity_approved?: boolean;
}

export interface VerificationStart {
  url: string;
  status: string;
  session_id: string;
}

export async function getVerification(): Promise<VerificationOverview> {
  const res = await apiClient.get<{ data: VerificationOverview }>('/tenant/verification');
  return res.data.data;
}

export async function startBusinessCheck(body?: {
  registry_country?: string;
  registration_number?: string;
}): Promise<VerificationStart> {
  const res = await apiClient.post<{ data: VerificationStart }>('/tenant/verification/kyb', body ?? {});
  return res.data.data;
}

export async function startIdentityCheck(): Promise<VerificationStart> {
  const res = await apiClient.post<{ data: VerificationStart }>('/tenant/verification/kyc', {});
  return res.data.data;
}

/** Plain-language label for a Didit session status. */
export function checkStatusLabel(status: string | null): {
  label: string;
  done: boolean;
  tone: 'muted' | 'info' | 'positive';
} {
  switch (status) {
    case null:
    case undefined:
    case '':
      return { label: 'Not started', done: false, tone: 'muted' };
    case 'Not Started':
      return { label: 'Not started', done: false, tone: 'muted' };
    case 'In Progress':
    case 'Resubmitted':
    case 'Awaiting User':
      return { label: 'In progress', done: false, tone: 'info' };
    case 'Approved':
    case 'Declined':
    case 'In Review':
      return {
        label: 'Completed, waiting for BitSpenda review',
        done: true,
        tone: 'positive',
      };
    case 'Abandoned':
    case 'Expired':
    case 'Kyc Expired':
      return { label: 'Expired, start again', done: false, tone: 'muted' };
    default:
      return { label: status, done: false, tone: 'muted' };
  }
}
