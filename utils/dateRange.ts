export type DatePreset = 'all' | '7d' | '30d' | 'month';

export interface DateRangeResult {
  startDate?: Date;
  endDate?: Date;
}

export function resolveDateRange(preset: DatePreset, today: Date = new Date()): DateRangeResult {
  if (preset === 'all') return {};
  const year = today.getFullYear();
  const month = today.getMonth();
  if (preset === 'month') {
    return {
      startDate: new Date(year, month, 1),
      endDate: new Date(year, month + 1, 0, 23, 59, 59, 999),
    };
  }
  const daysBack = preset === '7d' ? 6 : 29;
  return {
    startDate: new Date(year, month, today.getDate() - daysBack),
    endDate: new Date(year, month, today.getDate(), 23, 59, 59, 999),
  };
}
