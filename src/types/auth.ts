export interface TenantAdmin {
  id: string;
  tenant_id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** Role on the team; missing from older engines, which treat everyone as an owner. */
  role?: 'owner' | 'admin' | 'developer' | 'viewer';
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  requires_mfa: boolean;
  mfa_token?: string;
  requires_mfa_setup: boolean;
  setup_token?: string;
  access_token?: string;
  refresh_token?: string;
}

export interface MFAVerifyRequest {
  mfa_token: string;
  code: string;
  use_backup_code?: boolean;
}

export interface MFAVerifyResponse {
  access_token: string;
  refresh_token: string;
  backup_codes_remaining?: number;
}

export interface RefreshRequest {
  refresh_token: string;
}

export interface RefreshResponse {
  access_token: string;
  refresh_token: string;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

export interface Session {
  id: string;
  ip_address?: string;
  device_name?: string;
  created_at: string;
  is_current: boolean;
}

export interface AcceptInviteRequest {
  password: string;
}

export interface AcceptInviteResponse {
  message: string;
  access_token?: string;
  refresh_token?: string;
  admin: TenantAdmin;
}
