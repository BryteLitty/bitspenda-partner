export type KYCStatus = 'pending' | 'submitted' | 'approved' | 'rejected';

export type KYCDocumentType = 'passport' | 'drivers_license' | 'national_id';

export type KYCDocumentStatus = 'pending' | 'approved' | 'rejected';

export interface KYCDocument {
  id: string;
  document_type: KYCDocumentType;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  status: KYCDocumentStatus;
  review_notes?: string;
  uploaded_at: string;
  reviewed_at?: string;
}

export interface KYCStatusResponse {
  status: KYCStatus;
  is_verified: boolean;
  submitted_at?: string;
  approved_at?: string;
  rejection_reason?: string;
  // Personal info
  first_name?: string;
  last_name?: string;
  date_of_birth?: string;
  nationality?: string;
  id_number?: string;
  id_type?: KYCDocumentType;
}

export interface PersonalInfoUpdate {
  first_name?: string;
  last_name?: string;
  date_of_birth?: string;
  nationality?: string;
  id_number?: string;
  id_type?: KYCDocumentType;
}

export const KYC_DOCUMENT_LABELS: Record<KYCDocumentType, string> = {
  passport: 'Passport',
  drivers_license: "Driver's License",
  national_id: 'National ID Card',
};

export const KYC_STATUS_LABELS: Record<KYCStatus, string> = {
  pending: 'Pending',
  submitted: 'Under Review',
  approved: 'Verified',
  rejected: 'Rejected',
};

export const COMMON_NATIONALITIES = [
  { value: 'NG', label: 'Nigerian' },
  { value: 'GH', label: 'Ghanaian' },
  { value: 'KE', label: 'Kenyan' },
  { value: 'ZA', label: 'South African' },
  { value: 'US', label: 'American' },
  { value: 'GB', label: 'British' },
  { value: 'CA', label: 'Canadian' },
  { value: 'DE', label: 'German' },
  { value: 'FR', label: 'French' },
  { value: 'OTHER', label: 'Other' },
];
