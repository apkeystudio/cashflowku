export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly';

type Schedule = {
  nextDueDate: string;
  frequency: RecurrenceFrequency;
  anchorDay: number;
  endDate: string | null;
};

function parseDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error('Tanggal tidak valid.');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error('Tanggal tidak valid.');
  }
  return date;
}

function formatDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) throw new Error('Bulan tidak valid.');
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addRecurrence(dateString: string, frequency: RecurrenceFrequency, anchorDay: number): string {
  const date = parseDate(dateString);
  if (!Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31) throw new Error('Tanggal acuan tidak valid.');
  if (frequency === 'daily' || frequency === 'weekly') {
    date.setUTCDate(date.getUTCDate() + (frequency === 'daily' ? 1 : 7));
  } else if (frequency === 'monthly') {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    date.setUTCFullYear(year, month, Math.min(anchorDay, daysInMonth(year + Math.floor(month / 12), (month % 12) + 1)));
  } else {
    throw new Error('Frekuensi tidak valid.');
  }
  return formatDate(date);
}

export function occurrencesThrough(
  schedule: Schedule,
  throughDate: string,
  maxCount = 62,
): string[] {
  parseDate(throughDate);
  if (schedule.endDate) parseDate(schedule.endDate);
  if (!Number.isInteger(maxCount) || maxCount < 1) return [];
  const dates: string[] = [];
  let current = schedule.nextDueDate;
  parseDate(current);
  while (current <= throughDate && (!schedule.endDate || current <= schedule.endDate) && dates.length < maxCount) {
    dates.push(current);
    current = addRecurrence(current, schedule.frequency, schedule.anchorDay);
  }
  return dates;
}

export function nextOccurrenceOnOrAfter(
  schedule: { startDate: string; frequency: RecurrenceFrequency; anchorDay: number },
  fromDate: string,
): string {
  parseDate(fromDate);
  let current = schedule.startDate;
  parseDate(current);
  if (current >= fromDate) return current;
  for (let count = 0; count < 5000; count += 1) {
    current = addRecurrence(current, schedule.frequency, schedule.anchorDay);
    if (current >= fromDate) return current;
  }
  throw new Error('Rentang tanggal terlalu jauh');
}

export function monthlyEquivalent(amount: number, frequency: RecurrenceFrequency): number {
  if (!Number.isFinite(amount)) return 0;
  return amount * (frequency === 'daily' ? 30 : frequency === 'weekly' ? 4 : 1);
}
