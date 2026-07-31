export interface APIKey {
  id: string;
  name: string;
  key_prefix: string;
  created_by: string;
  created_at: string;
  last_used_at?: string;
  revoked_at?: string;
  is_revoked: boolean;
}

export interface CreateAPIKeyRequest {
  name: string;
  totp_code?: string; // 6-digit TOTP code for verification
  passkey_assertion?: object; // Passkey assertion for verification
}

export interface CreateAPIKeyResponse {
  id: string;
  name: string;
  key: string;        // Full key - only shown once
  key_prefix: string;
  created_at: string;
}

export interface APIKeyListResponse {
  keys: APIKey[];
}

export interface MFAStatusResponse {
  mfa_enabled: boolean;
  totp_enabled?: boolean;
  passkey_enabled?: boolean;
}
