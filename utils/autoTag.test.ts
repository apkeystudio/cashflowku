import { inferCategoryName } from './autoTag';

test('recognizes common merchants and services', () => {
  expect(inferCategoryName('Belanja di Indomaret', 'expense')).toBe('Belanja');
  expect(inferCategoryName('Bayar Netflix', 'expense')).toBe('Hiburan');
  expect(inferCategoryName('Makan di warteg', 'expense')).toBe('Makanan');
  expect(inferCategoryName('Gaji bulan Desember', 'income')).toBe('Gaji');
});

test('recognizes common online shops and cinema chains', () => {
  expect(inferCategoryName('Checkout Tokopedia', 'expense')).toBe('Belanja');
  expect(inferCategoryName('Belanja di Transmart', 'expense')).toBe('Belanja');
  expect(inferCategoryName('Tiket CGV', 'expense')).toBe('Hiburan');
});

test('prioritizes food delivery over ride hailing', () => {
  expect(inferCategoryName('grabfood', 'expense')).toBe('Makanan');
  expect(inferCategoryName('Grab ke kantor', 'expense')).toBe('Transportasi');
});

test('does not match keywords inside unrelated words', () => {
  expect(inferCategoryName('grabage', 'expense')).toBeNull();
  expect(inferCategoryName('', 'expense')).toBeNull();
  expect(inferCategoryName('Netflix', 'income')).toBeNull();
});
