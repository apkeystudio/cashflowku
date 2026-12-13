import { splitEqually, validateSplitShares } from './split';

test('equal split sums exactly to total', () => {
  const shares = splitEqually(100000, 3);
  expect(shares).toEqual([33334, 33333, 33333]);
  expect(shares.reduce((a, b) => a + b, 0)).toBe(100000);
});

test('validates friend shares and user remainder', () => {
  expect(validateSplitShares(100000, [
    { name: 'Andi', amount: 33333 },
    { name: 'Budi', amount: 33333 },
  ])).toBeNull();
  expect(validateSplitShares(100000, [
    { name: 'Andi', amount: 60000 },
    { name: 'Budi', amount: 60000 },
  ])).toMatch(/melebihi/i);
});

test('rejects duplicate/empty names and non-positive amounts', () => {
  expect(validateSplitShares(100000, [
    { name: 'Andi', amount: 1000 },
    { name: 'andi', amount: 1000 },
  ])).toMatch(/unik/i);
  expect(validateSplitShares(100000, [{ name: ' ', amount: 1000 }])).toMatch(/nama/i);
  expect(validateSplitShares(100000, [{ name: 'Andi', amount: 0 }])).toMatch(/nominal/i);
});
