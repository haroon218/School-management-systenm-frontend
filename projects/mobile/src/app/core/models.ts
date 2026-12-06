/** What the app needs from `/auth/*`, `/me` and the family endpoints (see the backend OpenAPI). */

export interface TokenResponse {
  access_token: string;
  token_type?: 'Bearer';
  /** Seconds until the access token expires. */
  expires_in: number;
  /** Mobile clients get the refresh token in the body (`X-Client-Type: mobile`). */
  refresh_token?: string;
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  currency: string;
  locale: string;
  timezone: string;
  logo_url?: string | null;
}

export interface Me {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  user_type: 'owner' | 'staff' | 'guardian' | 'student' | 'platform_admin';
  tenant: Tenant | null;
  tenants: Pick<Tenant, 'id' | 'slug' | 'name'>[];
}

/** A guardian's child (`GET /my/homework/children`). */
export interface Child {
  student_id: string;
  full_name: string;
  section_id?: string | null;
  section_name?: string | null;
  class_name?: string | null;
}

/** RFC 9457 problem as the API sends it. */
export interface Problem {
  status: number;
  code: string;
  detail: string;
  errors?: { field: string; code: string; message: string }[];
}
