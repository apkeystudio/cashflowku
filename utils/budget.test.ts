import { selectBudgetThresholds } from './budget';

test('selects crossed budget thresholds', () => {
  expect(selectBudgetThresholds(700, 1000)).toEqual([]);
  expect(selectBudgetThresholds(800, 1000)).toEqual([80]);
  expect(selectBudgetThresholds(1050, 1000)).toEqual([80, 100]);
  expect(selectBudgetThresholds(0, 0)).toEqual([]);
});
