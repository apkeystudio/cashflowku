import { calculateAllocation, summarizePortfolio } from './investment';

test('summarizes portfolio value and return against cost', () => {
  const summary = summarizePortfolio([
    { buyPrice: 100, currentPrice: 150, quantity: 2 },
    { buyPrice: 1000, currentPrice: 800, quantity: 1 },
  ]);
  expect(summary.totalValue).toBe(1100);
  expect(summary.totalCost).toBe(1200);
  expect(summary.totalPL).toBe(-100);
  expect(summary.returnPercent).toBeCloseTo(-8.33, 2);
});

test('returns zeros for an empty portfolio', () => {
  expect(summarizePortfolio([])).toEqual({ totalValue: 0, totalCost: 0, totalPL: 0, returnPercent: 0 });
});

test('groups allocation by asset type and ignores empty holdings', () => {
  const allocation = calculateAllocation([
    { type: 'Saham', quantity: 2, currentPrice: 1500 },
    { type: 'Emas', quantity: 1, currentPrice: 1000 },
    { type: 'Saham', quantity: 1, currentPrice: 1000 },
    { type: 'Reksadana', quantity: 0, currentPrice: 500 },
  ]);
  expect(allocation).toEqual([
    { type: 'Saham', value: 4000, percentage: 80 },
    { type: 'Emas', value: 1000, percentage: 20 },
  ]);
});

test('labels blank asset types as Lainnya and sorts by value', () => {
  const allocation = calculateAllocation([
    { type: '  ', quantity: 1, currentPrice: 100 },
    { type: 'Kripto', quantity: 1, currentPrice: 300 },
  ]);
  expect(allocation[0]).toEqual({ type: 'Kripto', value: 300, percentage: 75 });
  expect(allocation[1]).toEqual({ type: 'Lainnya', value: 100, percentage: 25 });
});
