import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getInitialRoute } from './routing.ts';
import { buildTransactionEditParams } from './transactionEdit.ts';
import { inferCategoryName } from './autoTag.ts';

describe('getInitialRoute', () => {
  it('sends first-time users to onboarding', () => {
    assert.equal(getInitialRoute(null), '/onboarding');
    assert.equal(getInitialRoute('false'), '/onboarding');
  });

  it('sends completed users directly to home', () => {
    assert.equal(getInitialRoute('true'), '/home');
  });
});

describe('buildTransactionEditParams', () => {
  it('uses the parameter names consumed by the transaction editor', () => {
    const params = buildTransactionEditParams({
      id: 7,
      type: 'expense',
      amount: 12500,
      categoryId: 3,
      categoryName: 'Makanan',
      date: '2025-03-02',
      note: 'Lunch',
      imageUri: 'file:///receipt.jpg',
    });

    assert.deepEqual(params, {
      editId: '7',
      editType: 'expense',
      editAmount: '12500',
      editCategoryId: '3',
      editCategoryName: 'Makanan',
      editDate: '2025-03-02',
      editNote: 'Lunch',
      editImageUri: 'file:///receipt.jpg',
    });
  });
});

describe('inferCategoryName', () => {
  it('suggests a category for a merchant name without matching partial words', () => {
    assert.equal(inferCategoryName('Belanja di Indomaret', 'expense'), 'Belanja');
    assert.equal(inferCategoryName('smarty', 'expense'), null);
    assert.equal(inferCategoryName('gaji bulanan', 'income'), 'Gaji');
  });
});
