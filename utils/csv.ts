export interface CsvTransaction {
  id: number;
  date: string;
  type: 'income' | 'expense';
  categoryName: string;
  label?: string | null;
  note?: string | null;
  amount: number;
}

export function escapeCsvField(value: string): string {
  const safe = /^[\s]*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[,"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function transactionsToCsv(rows: CsvTransaction[]): string {
  const header = ['Tanggal', 'Jenis', 'Kategori', 'Label', 'Catatan', 'Nominal', 'ID'];
  const records = rows.map((row) => [
    row.date.slice(0, 10),
    row.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
    row.categoryName,
    row.label ?? '',
    row.note ?? '',
    String(row.amount),
    String(row.id),
  ]);
  return [header, ...records].map((record) => record.map((value) => escapeCsvField(String(value))).join(',')).join('\n');
}
