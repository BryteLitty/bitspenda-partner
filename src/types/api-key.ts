export interface APIKey {
  id: string;
  name: string;
  key_prefix: string;
  created_by: string;
  created_at: string;
  last_used_at?: string;
  revoked_at?: string;
  is_revoked: boolean;
  // Per-key security. Absent on an API without it.
  has_signing_secret?: boolean;
  require_signature?: boolean;
  allowed_ips?: string[];
  scopes?: string[];
  expires_at?: string;
  is_expired?: boolean;
  last_used_ip?: string;
  rotated_from?: string;
}

export interface APIKeyScope {
  scope: string;
  description: string;
}

export interface APIKeySecurity {
  require_signature: boolean;
  allowed_ips: string[];
  scopes: string[];
  expires_at: string | null;
}

export type APIKeyEventKind = 'refused_signature' | 'refused_replay' | 'refused_ip' | 'refused_scope' | 'refused_expired' | 'new_ip';

export interface APIKeyEvent {
  kind: APIKeyEventKind;
  ip?: string;
  method?: string;
  path?: string;
  created_at: string;
}

export type RotationGrace = '0h' | '1h' | '24h' | '7d';

export interface CreateAPIKeyRequest {
  name: string;
  totp_code?: string; // 6-digit TOTP code for verification
  passkey_assertion?: object; // Passkey assertion for verification
  require_signature?: boolean;
  scopes?: string[];
}

export interface CreateAPIKeyResponse {
  id: string;
  name: string;
  key: string;        // Full key - only shown once
  key_prefix: string;
  created_at: string;
  signing_secret?: string; // Signs requests (HMAC) - only shown once
}

export interface APIKeyListResponse {
  keys: APIKey[];
}

export interface MFAStatusResponse {
  mfa_enabled: boolean;
  totp_enabled?: boolean;
  passkey_enabled?: boolean;
}
