/** Mirrors backend `/auth/*` and `/me` responses (see backend docs/API_CONVENTIONS.md). */

export type UserType = 'owner' | 'staff' | 'guardian' | 'student' | 'platform_admin';

export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  currency: string;
  locale: string;
  timezone: string;
  brand_hue?: number | null;
  status?: 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled';
  /** When the trial ends (or ended); null for schools that never trialled. */
  trial_ends_at?: string | null;
  /** Product modules the school's plan enables (M00–M24, D084); absent = no gating. */
  modules?: string[];
  logo_url?: string | null;
}

export interface BranchSummary {
  id: string;
  name: string;
  code: string;
  is_main: boolean;
}

export interface AcademicYearSummary {
  id: string;
  branch_id: string;
  name: string;
  status: 'planned' | 'active' | 'closed';
  /** YYYY-MM-DD (older sessions may lack them). */
  start_date?: string;
  end_date?: string;
}

export interface Me {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  user_type: UserType;
  /** null for platform-console sessions. */
  tenant: TenantSummary | null;
  tenants: Pick<TenantSummary, 'id' | 'slug' | 'name'>[];
  permissions: string[];
  branches: BranchSummary[];
  academic_years: AcademicYearSummary[];
  /** Set when Campus OS support is viewing the school as this user: read-only (D086). */
  impersonation?: { by: string; ends_at: string } | null;
}

export interface TokenResponse {
  access_token: string;
  token_type?: 'Bearer';
  /** Seconds until the access token expires. */
  expires_in: number;
}

export interface LoginRequest {
  login: string;
  password: string;
  tenant_slug?: string;
}
