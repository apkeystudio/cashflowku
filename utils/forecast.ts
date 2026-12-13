import { nextOccurrenceOnOrAfter, occurrencesThrough, RecurrenceFrequency } from './recurrence';

export interface ForecastInput {
  recordedBalance: number;
  today: string;
  monthEnd: string;
  recurring: Array<{
    type: 'income' | 'expense';
    amount: number;
    nextDueDate: string;
    frequency: RecurrenceFrequency;
    anchorDay: number;
    endDate: string | null;
  }>;
  financing: Array<{
    type: 'debt' | 'receivable';
    remainingAmount: number;
    monthlyPayment: number;
    paymentType: 'one_time' | 'installment';
    dueDate: string | null;
  }>;
}

export interface ForecastResult {
  recordedBalance: number;
  recurringIncome: number;
  recurringExpense: number;
  debtDue: number;
  receivableDue: number;
  projectedBalance: number;
}

const finite = (value: number) => Number.isFinite(value) ? value : 0;
const round = (value: number) => Math.round((finite(value) + Number.EPSILON) * 100) / 100;

export function calculateForecast(input: ForecastInput): ForecastResult {
  const firstDayOfMonth = `${input.monthEnd.slice(0, 7)}-01`;
  let recurringIncome = 0;
  let recurringExpense = 0;
  for (const item of input.recurring) {
    const schedule = {
      startDate: item.nextDueDate,
      frequency: item.frequency,
      anchorDay: item.anchorDay,
    };
    const fromDate = item.nextDueDate < firstDayOfMonth
      ? nextOccurrenceOnOrAfter(schedule, firstDayOfMonth)
      : item.nextDueDate;
    const dates = occurrencesThrough({
      nextDueDate: fromDate,
      frequency: item.frequency,
      anchorDay: item.anchorDay,
      endDate: item.endDate,
    }, input.monthEnd, 62);
    const total = finite(item.amount) * dates.length;
    if (item.type === 'income') recurringIncome += total;
    else recurringExpense += total;
  }
  let debtDue = 0;
  let receivableDue = 0;
  for (const item of input.financing) {
    if (!item.dueDate || item.dueDate.slice(0, 10) > input.monthEnd) continue;
    const amount = item.paymentType === 'installment'
      ? Math.min(finite(item.monthlyPayment), finite(item.remainingAmount))
      : finite(item.remainingAmount);
    if (item.type === 'debt') debtDue += amount;
    else receivableDue += amount;
  }
  const recordedBalance = round(input.recordedBalance);
  recurringIncome = round(recurringIncome);
  recurringExpense = round(recurringExpense);
  debtDue = round(debtDue);
  receivableDue = round(receivableDue);
  return {
    recordedBalance,
    recurringIncome,
    recurringExpense,
    debtDue,
    receivableDue,
    projectedBalance: round(recordedBalance + recurringIncome - recurringExpense - debtDue + receivableDue),
  };
}
