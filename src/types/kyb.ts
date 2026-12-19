export type KYBStatus = 'pending' | 'submitted' | 'approved' | 'rejected';

export type KYBDocumentType =
  | 'business_registration'
  | 'tax_certificate'
  | 'proof_of_address'
  | 'director_id'
  | 'memorandum';

export type KYBDocumentStatus = 'pending' | 'approved' | 'rejected';

export interface KYBDocument {
  id: string;
  document_type: KYBDocumentType;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  status: KYBDocumentStatus;
  review_notes?: string;
  uploaded_at: string;
  reviewed_at?: string;
}

export interface KYBStatusResponse {
  status: KYBStatus;
  can_transact: boolean;
  submitted_at?: string;
  approved_at?: string;
  rejection_reason?: string;
  business_name?: string;
  business_registration_number?: string;
  business_type?: string;
  tax_id?: string;
  incorporation_date?: string;
  website?: string;
  /** Set while BitSpenda has asked an approved business to verify again. */
  reverification?: KYBReverification | null;
  /** 0 unverified (test mode), 1 identity verified, 2 business verified. */
  verification_level?: number;
  identity_verified?: boolean;
}

export interface KYBReverification {
  requested_at: string;
  reason: string;
  mode: 'grace' | 'pause';
  deadline?: string | null;
  /** Whether live payments still run while the business verifies. */
  live_active: boolean;
}

export interface BusinessInfoUpdate {
  business_name?: string;
  business_registration_number?: string;
  business_type?: string;
  tax_id?: string;
  incorporation_date?: string;
  website?: string;
}

export const KYB_DOCUMENT_LABELS: Record<KYBDocumentType, string> = {
  business_registration: 'Business Registration Certificate',
  tax_certificate: 'Tax Registration Certificate',
  proof_of_address: 'Proof of Address',
  director_id: 'Director ID',
  memorandum: 'Memorandum of Association',
};

export const KYB_REQUIRED_DOCUMENTS: KYBDocumentType[] = [
  'business_registration',
  'proof_of_address',
];

export const KYB_STATUS_LABELS: Record<KYBStatus, string> = {
  pending: 'Pending',
  submitted: 'Under Review',
  approved: 'Approved',
  rejected: 'Rejected',
};

export const BUSINESS_TYPES = [
  { value: 'sole_proprietor', label: 'Sole Proprietor' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'llc', label: 'Limited Liability Company (LLC)' },
  { value: 'corporation', label: 'Corporation' },
  { value: 'nonprofit', label: 'Non-Profit Organization' },
  { value: 'cooperative', label: 'Cooperative' },
  { value: 'other', label: 'Other' },
];
