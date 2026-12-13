import { calculateForecast } from './forecast';

test('calculates projected end-of-month balance', () => {
  const result = calculateForecast({
    recordedBalance: 1_000_000, today: '2026-12-12', monthEnd: '2026-12-31',
    recurring: [
      { type: 'income', amount: 500_000, nextDueDate: '2026-12-25', frequency: 'monthly', anchorDay: 25, endDate: null },
      { type: 'expense', amount: 200_000, nextDueDate: '2026-12-20', frequency: 'monthly', anchorDay: 20, endDate: null },
    ],
    financing: [
      { type: 'debt', remainingAmount: 100_000, monthlyPayment: 0, paymentType: 'one_time', dueDate: '2026-12-28' },
      { type: 'receivable', remainingAmount: 75_000, monthlyPayment: 0, paymentType: 'one_time', dueDate: '2026-12-30' },
    ],
  });
  expect(result).toEqual({
    recordedBalance: 1_000_000, recurringIncome: 500_000, recurringExpense: 200_000,
    debtDue: 100_000, receivableDue: 75_000, projectedBalance: 1_275_000,
  });
});

test('installment uses monthly payment capped by remaining', () => {
  const result = calculateForecast({
    recordedBalance: 0, today: '2026-12-01', monthEnd: '2026-12-31', recurring: [],
    financing: [{ type: 'debt', remainingAmount: 50_000, monthlyPayment: 200_000, paymentType: 'installment', dueDate: '2026-12-10' }],
  });
  expect(result.debtDue).toBe(50_000);
});

test('does not undercount a daily template left behind for months', () => {
  const result = calculateForecast({
    recordedBalance: 0, today: '2026-12-15', monthEnd: '2026-12-31',
    recurring: [{ type: 'expense', amount: 100, nextDueDate: '2026-09-01', frequency: 'daily', anchorDay: 1, endDate: null }],
    financing: [],
  });
  expect(result.recurringExpense).toBe(3_100);
});
