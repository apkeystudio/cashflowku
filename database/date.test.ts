import { addDaysToDateString } from './date';

test('adds days without local timezone drift', () => {
  expect(addDaysToDateString('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDaysToDateString('2024-02-28', 1)).toBe('2024-02-29');
});
