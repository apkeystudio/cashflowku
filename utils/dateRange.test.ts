import { resolveDateRange } from './dateRange';

const day = (date?: Date) => date && `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

test('resolves month preset to first and last day', () => {
  const range = resolveDateRange('month', new Date(2026, 11, 13));
  expect(day(range.startDate)).toBe('2026-12-1');
  expect(day(range.endDate)).toBe('2026-12-31');
});

test('resolves 7 day preset across a year boundary', () => {
  const range = resolveDateRange('7d', new Date(2026, 0, 3));
  expect(day(range.startDate)).toBe('2025-12-28');
  expect(day(range.endDate)).toBe('2026-1-3');
});

test('resolves 30 day preset inclusive of today', () => {
  const range = resolveDateRange('30d', new Date(2026, 2, 31));
  expect(day(range.startDate)).toBe('2026-3-2');
  expect(day(range.endDate)).toBe('2026-3-31');
});

test('returns no range for all preset', () => {
  expect(resolveDateRange('all', new Date(2026, 11, 13))).toEqual({});
});
