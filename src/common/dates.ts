export type IndiaDate = {
  year: number;
  month: number;
  day: number;
  isoDate: string;
};

export type CalendarDay = {
  year: number;
  month: number;
  day: number;
};

export function indiaDate(now: Date): IndiaDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = Number(part(parts, 'year'));
  const month = Number(part(parts, 'month'));
  const day = Number(part(parts, 'day'));
  const isoDate = `${year}-${pad(month)}-${pad(day)}`;
  return { year, month, day, isoDate };
}

export function parseIsoDate(value: string): CalendarDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function part(parts: Intl.DateTimeFormatPart[], type: string): string {
  const found = parts.find((item) => item.type === type);
  if (!found) {
    throw new Error(`Missing date part ${type}`);
  }
  return found.value;
}
