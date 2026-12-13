export interface BudgetAlertPlan {
  categoryId: number;
  categoryName: string;
  month: number;
  year: number;
  budgetAmount: number;
  spent: number;
  threshold: 80 | 100;
  percent: number;
  remaining: number;
}

export function selectBudgetThresholds(spent: number, budgetAmount: number): Array<80 | 100> {
  if (!Number.isFinite(spent) || !Number.isFinite(budgetAmount) || budgetAmount <= 0 || spent < 0) return [];
  const ratio = spent / budgetAmount;
  const thresholds: Array<80 | 100> = [];
  if (ratio >= 0.8) thresholds.push(80);
  if (ratio >= 1) thresholds.push(100);
  return thresholds;
}
