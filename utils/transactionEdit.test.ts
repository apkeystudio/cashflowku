import { buildTransactionEditParams } from './transactionEdit';

test('includes label in edit params', () => {
  const params = buildTransactionEditParams({
    id: 1, type: 'expense', amount: 1000, categoryId: 2, categoryName: 'Makanan',
    date: '2026-12-12', note: 'n', imageUri: null, label: 'trip Bali',
  });
  expect(params.editLabel).toBe('trip Bali');
});
