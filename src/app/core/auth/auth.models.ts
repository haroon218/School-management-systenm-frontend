/** Mirrors backend `/auth/*` and `/me` responses (see backend docs/API_CONVENTIONS.md). */

export type UserType = 'owner' | 'staff' | 'guardian' | 'student';

export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  currency: string;
  locale: string;
  timezone: string;
  brand_hue?: number | null;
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
}

export interface Me {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  user_type: UserType;
  tenant: TenantSummary;
  tenants: Pick<TenantSummary, 'id' | 'slug' | 'name'>[];
  permissions: string[];
  branches: BranchSummary[];
  academic_years: AcademicYearSummary[];
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
}

export interface LoginRequest {
  login: string;
  password: string;
  tenant_slug?: string;
}
