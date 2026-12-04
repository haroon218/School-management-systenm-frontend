/**
 * Countries offered at sign-up, each with its default currency and time zone.
 * Names are localised at runtime with Intl.DisplayNames; add rows as we launch in new markets.
 */
export interface Region {
  country: string; // ISO 3166-1 alpha-2
  currency: string; // ISO 4217
  timezone: string; // IANA
}

export const REGIONS: readonly Region[] = [
  { country: 'PK', currency: 'PKR', timezone: 'Asia/Karachi' },
  { country: 'IN', currency: 'INR', timezone: 'Asia/Kolkata' },
  { country: 'BD', currency: 'BDT', timezone: 'Asia/Dhaka' },
  { country: 'AE', currency: 'AED', timezone: 'Asia/Dubai' },
  { country: 'SA', currency: 'SAR', timezone: 'Asia/Riyadh' },
  { country: 'QA', currency: 'QAR', timezone: 'Asia/Qatar' },
  { country: 'KW', currency: 'KWD', timezone: 'Asia/Kuwait' },
  { country: 'OM', currency: 'OMR', timezone: 'Asia/Muscat' },
  { country: 'EG', currency: 'EGP', timezone: 'Africa/Cairo' },
  { country: 'NG', currency: 'NGN', timezone: 'Africa/Lagos' },
  { country: 'KE', currency: 'KES', timezone: 'Africa/Nairobi' },
  { country: 'ZA', currency: 'ZAR', timezone: 'Africa/Johannesburg' },
  { country: 'GB', currency: 'GBP', timezone: 'Europe/London' },
  { country: 'US', currency: 'USD', timezone: 'America/New_York' },
  { country: 'CA', currency: 'CAD', timezone: 'America/Toronto' },
  { country: 'AU', currency: 'AUD', timezone: 'Australia/Sydney' },
  { country: 'MY', currency: 'MYR', timezone: 'Asia/Kuala_Lumpur' },
  { country: 'ID', currency: 'IDR', timezone: 'Asia/Jakarta' },
  { country: 'PH', currency: 'PHP', timezone: 'Asia/Manila' },
  { country: 'TR', currency: 'TRY', timezone: 'Europe/Istanbul' },
];

const regionNames = safeDisplayNames('region');
const currencyNames = safeDisplayNames('currency');

export function countryName(code: string): string {
  return regionNames?.of(code) ?? code;
}

export function currencyLabel(code: string): string {
  const name = currencyNames?.of(code);
  return name && name !== code ? `${code} — ${name}` : code;
}

/** All IANA time zones the browser knows, falling back to the curated list. */
export function timeZones(): string[] {
  let zones: string[];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {
    zones = [...new Set(REGIONS.map((r) => r.timezone))].sort();
  }
  // Browsers omit the "UTC" alias from the canonical list, but it is a valid (and common) choice.
  return zones.includes('UTC') ? zones : ['UTC', ...zones];
}

/** All ISO currencies the browser knows, falling back to the curated list. */
export function currencies(): string[] {
  try {
    return Intl.supportedValuesOf('currency');
  } catch {
    return [...new Set(REGIONS.map((r) => r.currency))].sort();
  }
}

/** Best guess of the visitor's region from their browser time zone (defaults to Pakistan). */
export function guessRegion(): Region {
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    /* ignore */
  }
  const match = REGIONS.find((r) => r.timezone === tz);
  if (match) return match;
  // Unknown market: keep the browser's zone if we can offer it in the list, else the default region's.
  return { ...REGIONS[0], timezone: tz && timeZones().includes(tz) ? tz : REGIONS[0].timezone };
}

function safeDisplayNames(type: 'region' | 'currency'): Intl.DisplayNames | null {
  try {
    return new Intl.DisplayNames(['en'], { type });
  } catch {
    return null;
  }
}
