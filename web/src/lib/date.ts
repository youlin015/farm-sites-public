const TZ = 'Asia/Taipei';

export interface DateParts { year: string; month: string; day: string; weekday: string; iso: string }

/** Calendar parts in Taiwan time, used by the tear-off date stub. */
export function dateParts(iso: string): DateParts {
  const d = new Date(iso);
  const get = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('zh-TW', { timeZone: TZ, ...o }).format(d);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, day: '2-digit' }).format(d);
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, month: 'numeric' }).format(d);
  const year = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric' }).format(d);
  return { year, month, day, weekday: get({ weekday: 'short' }), iso: `${year}-${month.padStart(2, '0')}-${day}` };
}
