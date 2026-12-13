import { addRecurrence, daysInMonth, nextOccurrenceOnOrAfter, occurrencesThrough } from './recurrence';

test('monthly recurrence keeps anchor day at month end', () => {
  expect(addRecurrence('2026-01-31', 'monthly', 31)).toBe('2026-02-28');
  expect(addRecurrence('2026-02-28', 'monthly', 31)).toBe('2026-03-31');
  expect(addRecurrence('2024-01-31', 'monthly', 31)).toBe('2024-02-29');
  expect(addRecurrence('2026-04-30', 'monthly', 31)).toBe('2026-05-31');
});

test('daily and weekly recurrences cross year boundaries', () => {
  expect(addRecurrence('2026-12-31', 'daily', 31)).toBe('2027-01-01');
  expect(addRecurrence('2026-12-28', 'weekly', 28)).toBe('2027-01-04');
});

test('occurrencesThrough respects end date and cap', () => {
  const schedule = { nextDueDate: '2026-01-01', frequency: 'weekly' as const, anchorDay: 1, endDate: null };
  expect(occurrencesThrough(schedule, '2026-01-31')).toEqual([
    '2026-01-01', '2026-01-08', '2026-01-15', '2026-01-22', '2026-01-29',
  ]);
  expect(occurrencesThrough({ ...schedule, endDate: '2026-01-15' }, '2026-01-31')).toHaveLength(3);
  expect(occurrencesThrough(schedule, '2026-12-31', 10)).toHaveLength(10);
});

test('nextOccurrenceOnOrAfter skips paused months', () => {
  expect(nextOccurrenceOnOrAfter(
    { startDate: '2026-01-31', frequency: 'monthly', anchorDay: 31 },
    '2026-04-01',
  )).toBe('2026-04-30');
});

test('rejects invalid dates', () => {
  expect(() => addRecurrence('2026-02-30', 'monthly', 30)).toThrow();
  expect(daysInMonth(2024, 2)).toBe(29);
  expect(daysInMonth(2026, 2)).toBe(28);
});
