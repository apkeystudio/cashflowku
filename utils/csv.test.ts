import { escapeCsvField, transactionsToCsv } from './csv';

test('escapes csv fields', () => {
  expect(escapeCsvField('a,b')).toBe('"a,b"');
  expect(escapeCsvField('a"b')).toBe('"a""b"');
  expect(escapeCsvField('a\nb')).toBe('"a\nb"');
});

test('guards spreadsheet formulas', () => {
  expect(escapeCsvField('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
  expect(escapeCsvField('  +SUM(A1)')).toBe("'  +SUM(A1)");
});

test('writes header and typed rows', () => {
  const csv = transactionsToCsv([
    { id: 1, date: '2026-12-01', type: 'expense', categoryName: 'Makanan', label: 'trip Bali', note: 'n', amount: 50000 },
  ]);
  expect(csv.split('\n')[0]).toBe('Tanggal,Jenis,Kategori,Label,Catatan,Nominal,ID');
  expect(csv).toContain('2026-12-01,Pengeluaran,Makanan,trip Bali,n,50000,1');
});

test('normalizes legacy ISO dates to the date part', () => {
  const csv = transactionsToCsv([
    { id: 2, date: '2026-12-31T10:30:00.000Z', type: 'income', categoryName: 'Lainnya', label: '', note: '', amount: 1000 },
  ]);
  expect(csv).toContain('2026-12-31,Pemasukan,Lainnya,,,1000,2');
});
