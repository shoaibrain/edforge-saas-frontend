/**
 * A time zone in plain words ("Nepal time"), never its IANA ID (SH-14). The
 * names live under `settings:root.phone.timezone`; a zone without one shows
 * its ID.
 */
const KEYS: Record<string, string> = {
  'Asia/Kathmandu': 'kathmandu',
  'Asia/Kolkata': 'kolkata',
  UTC: 'utc',
  'Europe/London': 'london',
  'Europe/Paris': 'paris',
  'Asia/Tokyo': 'tokyo',
  'Australia/Sydney': 'sydney',
  'America/New_York': 'newYork',
  'America/Chicago': 'chicago',
  'America/Denver': 'denver',
  'America/Los_Angeles': 'losAngeles',
  'America/Anchorage': 'anchorage',
  'Pacific/Honolulu': 'honolulu',
}

export function timezoneName(zone: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  const key = KEYS[zone]
  return key ? t(`settings:root.phone.timezone.${key}`, { defaultValue: zone }) : zone
}
