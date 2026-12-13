export const MAX_SPLIT_PARTICIPANTS = 20;

export interface SplitShareInput {
  name: string;
  amount: number;
}

export function normalizePersonName(name: string): string {
  return name.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 50);
}

export function splitEqually(total: number, peopleCount: number): number[] {
  if (!Number.isInteger(total) || total <= 0 || !Number.isInteger(peopleCount) ||
    peopleCount < 1 || peopleCount > MAX_SPLIT_PARTICIPANTS + 1) {
    throw new Error('Jumlah pembagian tidak valid.');
  }
  const base = Math.floor(total / peopleCount);
  const remainder = total % peopleCount;
  return Array.from({ length: peopleCount }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function validateSplitShares(total: number, shares: SplitShareInput[]): string | null {
  if (!Number.isFinite(total) || total <= 0) return 'Nominal transaksi tidak valid.';
  if (!Array.isArray(shares) || shares.length < 1 || shares.length > MAX_SPLIT_PARTICIPANTS) {
    return `Jumlah teman harus 1 sampai ${MAX_SPLIT_PARTICIPANTS}.`;
  }
  const names = new Set<string>();
  let sum = 0;
  for (const share of shares) {
    const name = normalizePersonName(share.name ?? '');
    if (!name) return 'Nama teman wajib diisi.';
    const normalized = name.toLocaleLowerCase('id-ID');
    if (names.has(normalized)) return 'Nama teman harus unik.';
    names.add(normalized);
    if (!Number.isFinite(share.amount) || !Number.isInteger(share.amount) || share.amount <= 0) {
      return 'Nominal bagian harus bilangan bulat lebih dari nol.';
    }
    sum += share.amount;
  }
  if (sum - total > 0.005) return 'Total bagian melebihi nominal transaksi.';
  return null;
}
