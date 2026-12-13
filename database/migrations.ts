export const SCHEMA_VERSION = 2;

export const V2_COLUMNS = [
  { table: 'transactions', column: 'label', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'transactions', column: 'recurringId', definition: 'INTEGER' },
  { table: 'transactions', column: 'periodKey', definition: 'TEXT' },
  { table: 'financing', column: 'sourceTransactionId', definition: 'INTEGER' },
] as const;

export const V2_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS recurring_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
    amount REAL NOT NULL CHECK(amount > 0),
    categoryId INTEGER NOT NULL,
    categoryName TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    label TEXT NOT NULL DEFAULT '',
    frequency TEXT NOT NULL CHECK(frequency IN ('daily', 'weekly', 'monthly')),
    startDate TEXT NOT NULL,
    endDate TEXT,
    nextDueDate TEXT NOT NULL,
    anchorDay INTEGER NOT NULL,
    lastGeneratedDate TEXT,
    isActive INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE RESTRICT
  );`,
  `CREATE TABLE IF NOT EXISTS budget_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    categoryId INTEGER NOT NULL,
    categoryName TEXT NOT NULL,
    month INTEGER NOT NULL,
    year INTEGER NOT NULL,
    threshold INTEGER NOT NULL CHECK(threshold IN (80, 100)),
    notifiedAt TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(categoryId, month, year, threshold)
  );`,
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_recurring_period ON transactions(recurringId, periodKey) WHERE recurringId IS NOT NULL;',
] as const;
