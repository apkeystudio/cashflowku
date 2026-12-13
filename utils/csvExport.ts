// @ts-ignore use the legacy API supported by this Expo runtime.
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { db } from '@/database/service';
import { CsvTransaction, transactionsToCsv } from './csv';

export const MAX_EXPORT_ROWS = 50_000;

export async function exportTransactionsCsv(filters: {
  startDate?: string;
  endDate?: string;
  type?: 'income' | 'expense';
}): Promise<{ count: number; uri: string }> {
  const rows = await db.getTransactions({ ...filters, sortBy: 'date_asc', limit: MAX_EXPORT_ROWS + 1 });
  if (rows.length === 0) throw new Error('Tidak ada transaksi untuk diekspor.');
  if (rows.length > MAX_EXPORT_ROWS) throw new Error(`Data terlalu besar. Maksimal ${MAX_EXPORT_ROWS.toLocaleString('id-ID')} transaksi per ekspor.`);
  const csv = transactionsToCsv(rows as CsvTransaction[]);
  const uri = `${FileSystem.cacheDirectory}cashflowku-export.csv`;
  await FileSystem.writeAsStringAsync(uri, `\uFEFF${csv}`, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Fitur berbagi tidak tersedia di perangkat ini.');
  await Sharing.shareAsync(uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Export Transaksi Cashflowku',
  });
  return { count: rows.length, uri };
}
