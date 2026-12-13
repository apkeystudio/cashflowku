export interface PortfolioHolding {
  type?: string;
  buyPrice?: number;
  currentPrice: number;
  quantity: number;
}

export interface PortfolioSummary {
  totalValue: number;
  totalCost: number;
  totalPL: number;
  returnPercent: number;
}

export interface AllocationSlice {
  type: string;
  value: number;
  percentage: number;
}

const finite = (value: number) => (Number.isFinite(value) ? value : 0);
const round2 = (value: number) => Math.round((finite(value) + Number.EPSILON) * 100) / 100;
const round1 = (value: number) => Math.round((finite(value) + Number.EPSILON) * 10) / 10;

export function summarizePortfolio(holdings: PortfolioHolding[]): PortfolioSummary {
  let totalValue = 0;
  let totalCost = 0;
  for (const item of holdings) {
    const quantity = finite(item.quantity);
    if (quantity <= 0) continue;
    totalValue += quantity * finite(item.currentPrice);
    totalCost += quantity * finite(item.buyPrice ?? 0);
  }
  const totalPL = totalValue - totalCost;
  return {
    totalValue: round2(totalValue),
    totalCost: round2(totalCost),
    totalPL: round2(totalPL),
    returnPercent: totalCost > 0 ? round2((totalPL / totalCost) * 100) : 0,
  };
}

export function calculateAllocation(holdings: PortfolioHolding[]): AllocationSlice[] {
  const values = new Map<string, number>();
  for (const item of holdings) {
    const quantity = finite(item.quantity);
    const value = quantity * finite(item.currentPrice);
    if (quantity <= 0 || value <= 0) continue;
    const type = item.type?.trim() || 'Lainnya';
    values.set(type, (values.get(type) ?? 0) + value);
  }
  const total = Array.from(values.values()).reduce((sum, value) => sum + value, 0);
  if (total <= 0) return [];
  return Array.from(values.entries())
    .map(([type, value]) => ({ type, value: round2(value), percentage: round1((value / total) * 100) }))
    .sort((a, b) => b.value - a.value);
}
