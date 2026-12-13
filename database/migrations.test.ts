import { V2_COLUMNS, V2_STATEMENTS } from './migrations';

test('v2 migration is additive only', () => {
  for (const statement of V2_STATEMENTS) {
    expect(statement.trim()).toMatch(/^(CREATE|ALTER)\b/i);
    expect(statement).not.toMatch(/^\s*(DROP|DELETE|TRUNCATE)\b/i);
  }
  expect(V2_COLUMNS.map((column) => column.column)).toEqual([
    'label', 'recurringId', 'periodKey', 'sourceTransactionId',
  ]);
  expect(V2_COLUMNS.find((column) => column.column === 'label')?.definition).toContain("DEFAULT ''");
  const sql = V2_STATEMENTS.join('\n');
  expect(sql).toContain('recurring_transactions');
  expect(sql).toContain('budget_alerts');
  expect(sql).toContain('CREATE UNIQUE INDEX');
});
