import { MAX_LABEL_LENGTH, normalizeLabel } from './labels';

test('normalizes labels', () => {
  expect(normalizeLabel('  Trip   Bali ')).toBe('Trip Bali');
  expect(normalizeLabel('trip\nbali\t2026')).toBe('trip bali 2026');
  expect(normalizeLabel('a'.repeat(MAX_LABEL_LENGTH + 20))).toHaveLength(MAX_LABEL_LENGTH);
  expect(normalizeLabel(null)).toBe('');
  expect(normalizeLabel(undefined)).toBe('');
});
