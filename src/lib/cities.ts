// World clock city catalogue. Uses IANA zones, so daylight saving is handled by Intl.
export interface CityOption {
  label: string;
  tz: string;
  region: string;
}

const CURATED: CityOption[] = [
  ['Mumbai', 'Asia/Kolkata', 'India'],
  ['New Delhi', 'Asia/Kolkata', 'India'],
  ['Bengaluru', 'Asia/Kolkata', 'India'],
  ['Kolkata', 'Asia/Kolkata', 'India'],
  ['Chennai', 'Asia/Kolkata', 'India'],
  ['Hyderabad', 'Asia/Kolkata', 'India'],
  ['London', 'Europe/London', 'United Kingdom'],
  ['Dublin', 'Europe/Dublin', 'Ireland'],
  ['Lisbon', 'Europe/Lisbon', 'Portugal'],
  ['Paris', 'Europe/Paris', 'France'],
  ['Berlin', 'Europe/Berlin', 'Germany'],
  ['Amsterdam', 'Europe/Amsterdam', 'Netherlands'],
  ['Madrid', 'Europe/Madrid', 'Spain'],
  ['Rome', 'Europe/Rome', 'Italy'],
  ['Zurich', 'Europe/Zurich', 'Switzerland'],
  ['Stockholm', 'Europe/Stockholm', 'Sweden'],
  ['Athens', 'Europe/Athens', 'Greece'],
  ['Istanbul', 'Europe/Istanbul', 'Türkiye'],
  ['Moscow', 'Europe/Moscow', 'Russia'],
  ['Cairo', 'Africa/Cairo', 'Egypt'],
  ['Lagos', 'Africa/Lagos', 'Nigeria'],
  ['Nairobi', 'Africa/Nairobi', 'Kenya'],
  ['Johannesburg', 'Africa/Johannesburg', 'South Africa'],
  ['Dubai', 'Asia/Dubai', 'United Arab Emirates'],
  ['Riyadh', 'Asia/Riyadh', 'Saudi Arabia'],
  ['Tehran', 'Asia/Tehran', 'Iran'],
  ['Karachi', 'Asia/Karachi', 'Pakistan'],
  ['Kathmandu', 'Asia/Kathmandu', 'Nepal'],
  ['Dhaka', 'Asia/Dhaka', 'Bangladesh'],
  ['Colombo', 'Asia/Colombo', 'Sri Lanka'],
  ['Bangkok', 'Asia/Bangkok', 'Thailand'],
  ['Jakarta', 'Asia/Jakarta', 'Indonesia'],
  ['Singapore', 'Asia/Singapore', 'Singapore'],
  ['Kuala Lumpur', 'Asia/Kuala_Lumpur', 'Malaysia'],
  ['Hong Kong', 'Asia/Hong_Kong', 'China'],
  ['Shanghai', 'Asia/Shanghai', 'China'],
  ['Beijing', 'Asia/Shanghai', 'China'],
  ['Taipei', 'Asia/Taipei', 'Taiwan'],
  ['Manila', 'Asia/Manila', 'Philippines'],
  ['Seoul', 'Asia/Seoul', 'South Korea'],
  ['Tokyo', 'Asia/Tokyo', 'Japan'],
  ['Perth', 'Australia/Perth', 'Australia'],
  ['Adelaide', 'Australia/Adelaide', 'Australia'],
  ['Brisbane', 'Australia/Brisbane', 'Australia'],
  ['Sydney', 'Australia/Sydney', 'Australia'],
  ['Melbourne', 'Australia/Melbourne', 'Australia'],
  ['Auckland', 'Pacific/Auckland', 'New Zealand'],
  ['Honolulu', 'Pacific/Honolulu', 'United States'],
  ['Anchorage', 'America/Anchorage', 'United States'],
  ['Los Angeles', 'America/Los_Angeles', 'United States'],
  ['San Francisco', 'America/Los_Angeles', 'United States'],
  ['Seattle', 'America/Los_Angeles', 'United States'],
  ['Vancouver', 'America/Vancouver', 'Canada'],
  ['Denver', 'America/Denver', 'United States'],
  ['Phoenix', 'America/Phoenix', 'United States'],
  ['Chicago', 'America/Chicago', 'United States'],
  ['Mexico City', 'America/Mexico_City', 'Mexico'],
  ['Toronto', 'America/Toronto', 'Canada'],
  ['New York', 'America/New_York', 'United States'],
  ['Boston', 'America/New_York', 'United States'],
  ['Washington, D.C.', 'America/New_York', 'United States'],
  ['Bogotá', 'America/Bogota', 'Colombia'],
  ['Lima', 'America/Lima', 'Peru'],
  ['Santiago', 'America/Santiago', 'Chile'],
  ['Buenos Aires', 'America/Argentina/Buenos_Aires', 'Argentina'],
  ['São Paulo', 'America/Sao_Paulo', 'Brazil'],
  ['Reykjavik', 'Atlantic/Reykjavik', 'Iceland'],
  ['UTC', 'UTC', 'Coordinated Universal Time'],
].map(([label, tz, region]) => ({ label, tz, region }));

let cache: CityOption[] | null = null;

/** Curated cities first, then every other IANA zone the runtime supports. */
export function allCities(): CityOption[] {
  if (cache) return cache;
  const seen = new Set(CURATED.map((c) => c.tz));
  let zones: string[] = [];
  try {
    zones = (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone');
  } catch {
    zones = [];
  }
  const extra = zones
    .filter((z) => !seen.has(z))
    .map((tz) => {
      const parts = tz.split('/');
      return { label: parts[parts.length - 1].replace(/_/g, ' '), tz, region: parts[0].replace(/_/g, ' ') };
    });
  cache = [...CURATED, ...extra];
  return cache;
}

export function searchCities(q: string, limit = 8): CityOption[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const list = allCities();
  const starts = list.filter((c) => c.label.toLowerCase().startsWith(query));
  const contains = list.filter(
    (c) =>
      !starts.includes(c) &&
      (c.label.toLowerCase().includes(query) || c.region.toLowerCase().includes(query) || c.tz.toLowerCase().includes(query)),
  );
  return [...starts, ...contains].slice(0, limit);
}

/** Wall-clock parts of `now` in a time zone. */
export function zonedParts(now: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour'), mi: get('minute'), s: get('second') };
}

/** Offset of `tz` from UTC in minutes at `now` (DST-aware). */
export function zoneOffsetMinutes(now: Date, tz: string): number {
  const p = zonedParts(now, tz);
  const asUTC = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUTC - Math.floor(now.getTime() / 1000) * 1000) / 60000);
}

export function localZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
