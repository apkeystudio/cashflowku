import type { SQLiteDatabase } from 'expo-sqlite';
import { normalizeLabel } from '@/utils/labels';
import { BudgetAlertPlan, selectBudgetThresholds } from '@/utils/budget';
import { addDaysToDateString, toLocalDateString } from './date';
import { addRecurrence, nextOccurrenceOnOrAfter, occurrencesThrough, RecurrenceFrequency } from '@/utils/recurrence';
import { SplitShareInput, normalizePersonName, validateSplitShares } from '@/utils/split';
import { calculateForecast, ForecastResult } from '@/utils/forecast';
import { daysInMonth } from '@/utils/recurrence';
import { backupDatabaseBeforeV2Migration } from './backup';
import { SCHEMA_VERSION, V2_COLUMNS, V2_STATEMENTS } from './migrations';

type SQLiteConnection = Pick<
    SQLiteDatabase,
    'execAsync' | 'runAsync' | 'getAllAsync' | 'getFirstAsync' | 'withTransactionAsync' | 'closeAsync'
>;
type SQLiteDatabaseFactory = () => Promise<SQLiteConnection>;
type SQLiteValue = string | number | null;

const DATABASE_NAME = 'cashflowku.db';
const schema = `
    CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
        amount REAL NOT NULL,
        categoryId INTEGER NOT NULL,
        categoryName TEXT NOT NULL,
        date TEXT NOT NULL,
        note TEXT DEFAULT '',
        imageUri TEXT,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS savings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        targetAmount REAL NOT NULL,
        currentAmount REAL DEFAULT 0,
        targetDate TEXT,
        note TEXT DEFAULT '',
        icon TEXT DEFAULT '🎯',
        color TEXT DEFAULT '#3B82F6',
        isCompleted INTEGER DEFAULT 0,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS savings_transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        savingsId INTEGER NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('deposit', 'withdraw')),
        amount REAL NOT NULL,
        date TEXT NOT NULL,
        note TEXT DEFAULT '',
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (savingsId) REFERENCES savings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS financing (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('debt', 'receivable')),
        totalAmount REAL NOT NULL,
        paidAmount REAL DEFAULT 0,
        remainingAmount REAL NOT NULL,
        paymentType TEXT DEFAULT 'one_time',
        tenor INTEGER DEFAULT 1,
        monthlyPayment REAL DEFAULT 0,
        interestRate REAL DEFAULT 0,
        startDate TEXT NOT NULL,
        dueDate TEXT,
        creditor TEXT NOT NULL,
        note TEXT DEFAULT '',
        status TEXT DEFAULT 'active' CHECK(status IN ('active', 'completed', 'overdue')),
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS financing_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        financingId INTEGER NOT NULL,
        amount REAL NOT NULL,
        date TEXT NOT NULL,
        note TEXT DEFAULT '',
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (financingId) REFERENCES financing(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS investments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        symbol TEXT,
        buyPrice REAL NOT NULL,
        currentPrice REAL NOT NULL,
        quantity REAL NOT NULL,
        totalValue REAL NOT NULL,
        profitLoss REAL DEFAULT 0,
        profitLossPercent REAL DEFAULT 0,
        buyDate TEXT NOT NULL,
        note TEXT DEFAULT '',
        status TEXT DEFAULT 'active' CHECK(status IN ('active', 'sold')),
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        categoryId INTEGER NOT NULL,
        categoryName TEXT NOT NULL,
        month INTEGER NOT NULL,
        year INTEGER NOT NULL,
        budgetAmount REAL NOT NULL,
        spentAmount REAL DEFAULT 0,
        remainingAmount REAL NOT NULL,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS shopping_lists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        totalAmount REAL DEFAULT 0,
        budget REAL DEFAULT 0,
        status TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'completed')),
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shopping_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listId INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        priority TEXT DEFAULT 'necessary' CHECK(priority IN ('urgent', 'necessary', 'optional')),
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'bought', 'unavailable', 'skipped')),
        estimatedPrice REAL DEFAULT 0,
        actualPrice REAL DEFAULT 0,
        quantity REAL DEFAULT 1,
        unit TEXT,
        note TEXT,
        createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (listId) REFERENCES shopping_lists(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
    CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(categoryId, date);
    CREATE INDEX IF NOT EXISTS idx_savings_transactions_savings ON savings_transactions(savingsId);
    CREATE INDEX IF NOT EXISTS idx_financing_payments_financing ON financing_payments(financingId);
    CREATE INDEX IF NOT EXISTS idx_shopping_items_list ON shopping_items(listId);
`;

export interface Category {
    id: number;
    name: string;
    type: 'income' | 'expense';
    icon: string;
    color: string;
    createdAt: string;
}

export interface Transaction {
    id: number;
    type: 'income' | 'expense';
    amount: number;
    categoryId: number;
    categoryName: string;
    date: string;
    note: string;
    imageUri: string | null;
    createdAt: string;
    updatedAt: string;
    label: string;
    recurringId: number | null;
    periodKey: string | null;
}

export interface RecurringTransaction {
    id: number;
    type: 'income' | 'expense';
    amount: number;
    categoryId: number;
    categoryName: string;
    note: string;
    label: string;
    frequency: RecurrenceFrequency;
    startDate: string;
    endDate: string | null;
    nextDueDate: string;
    anchorDay: number;
    lastGeneratedDate: string | null;
    isActive: boolean;
}

export type RecurringTransactionInput = Omit<
    RecurringTransaction,
    'id' | 'nextDueDate' | 'anchorDay' | 'lastGeneratedDate'
>;

export interface Savings {
    id: number;
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string | null;
    note: string;
    icon: string;
    color: string;
    isCompleted: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface SavingsTransaction {
    id: number;
    savingsId: number;
    type: 'deposit' | 'withdraw';
    amount: number;
    date: string;
    note: string;
    createdAt: string;
}

export interface Financing {
    id: number;
    name: string;
    type: 'debt' | 'receivable';
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    paymentType: 'one_time' | 'installment';
    tenor: number;
    monthlyPayment: number;
    interestRate: number;
    startDate: string;
    dueDate: string | null;
    creditor: string;
    note: string;
    sourceTransactionId?: number | null;
    status: 'active' | 'completed' | 'overdue';
    createdAt: string;
    updatedAt: string;
}

export interface Investment {
    id: number;
    name: string;
    type: string;
    symbol: string | null;
    buyPrice: number;
    currentPrice: number;
    quantity: number;
    totalValue: number;
    profitLoss: number;
    profitLossPercent: number;
    buyDate: string;
    note: string;
    status: 'active' | 'sold';
    createdAt: string;
    updatedAt: string;
}

export interface ShoppingList {
    id: number;
    name: string;
    totalAmount: number;
    budget: number;
    status: 'draft' | 'completed';
    createdAt: string;
    updatedAt: string;
}

export interface ShoppingItem {
    id: number;
    listId: number;
    name: string;
    description?: string;
    priority: 'urgent' | 'necessary' | 'optional';
    status: 'pending' | 'bought' | 'unavailable' | 'skipped';
    estimatedPrice: number;
    actualPrice: number;
    quantity: number;
    unit?: string;
    note?: string;
    createdAt: string;
}

export interface Budget {
    id: number;
    category_name: string;
    amount: number;
    spent: number;
    month: number;
    year: number;
    created_at?: string;
    updated_at?: string;
}

type CategorySeed = Omit<Category, 'id' | 'createdAt'>;

export const defaultIncomeCategories: CategorySeed[] = [
    { name: 'Gaji', type: 'income', icon: 'Briefcase', color: '#3B82F6' },
    { name: 'Bonus', type: 'income', icon: 'Gift', color: '#9333EA' },
    { name: 'Investasi', type: 'income', icon: 'TrendingUp', color: '#10B981' },
    { name: 'Freelance', type: 'income', icon: 'DollarSign', color: '#F97316' },
    { name: 'Dividen', type: 'income', icon: 'PieChart', color: '#06B6D4' },
    { name: 'Penjualan', type: 'income', icon: 'ShoppingBag', color: '#EC4899' },
    { name: 'Lainnya', type: 'income', icon: 'Wallet', color: '#64748B' },
];

export const defaultExpenseCategories: CategorySeed[] = [
    { name: 'Belanja', type: 'expense', icon: 'ShoppingBag', color: '#F43F5E' },
    { name: 'Makanan', type: 'expense', icon: 'Coffee', color: '#F59E0B' },
    { name: 'Transportasi', type: 'expense', icon: 'Car', color: '#6366F1' },
    { name: 'Tempat Tinggal', type: 'expense', icon: 'Home', color: '#14B8A6' },
    { name: 'Tagihan', type: 'expense', icon: 'Zap', color: '#EAB308' },
    { name: 'Pulsa & Data', type: 'expense', icon: 'Smartphone', color: '#0EA5E9' },
    { name: 'Kesehatan', type: 'expense', icon: 'Heart', color: '#EF4444' },
    { name: 'Hiburan', type: 'expense', icon: 'Gamepad2', color: '#8B5CF6' },
    { name: 'Pendidikan', type: 'expense', icon: 'GraduationCap', color: '#059669' },
    { name: 'Donasi', type: 'expense', icon: 'HandHeart', color: '#EC4899' },
    { name: 'Lainnya', type: 'expense', icon: 'Wallet', color: '#64748B' },
];

function monthRange(month: number, year: number) {
    const start = `${year}-${String(month).padStart(2, '0')}-01`;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const end = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
    return { start, end };
}

function today() {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function toNumber(value: unknown): number {
    return typeof value === 'number' ? value : Number(value ?? 0);
}

class DatabaseService {
    private static instance: DatabaseService;
    private databasePromise: Promise<SQLiteConnection> | null = null;
    private readonly databaseFactory: SQLiteDatabaseFactory;

    constructor(
        databaseFactory: SQLiteDatabaseFactory = async () => {
            const SQLite = await import('expo-sqlite');
            return SQLite.openDatabaseAsync(DATABASE_NAME);
        },
    ) {
        this.databaseFactory = databaseFactory;
    }

    static getInstance(): DatabaseService {
        if (!DatabaseService.instance) {
            DatabaseService.instance = new DatabaseService();
        }
        return DatabaseService.instance;
    }

    private getDatabase(): Promise<SQLiteConnection> {
        if (!this.databasePromise) {
            let openedDatabase: SQLiteConnection | null = null;
            this.databasePromise = (async () => {
                    await backupDatabaseBeforeV2Migration();
                    const database = await this.databaseFactory();
                    openedDatabase = database;
                    await database.execAsync('PRAGMA foreign_keys = ON;');
                    await database.execAsync(schema);
                    await database.withTransactionAsync(async () => {
                        for (const category of [...defaultIncomeCategories, ...defaultExpenseCategories]) {
                            await database.runAsync(
                                `INSERT INTO categories (name, type, icon, color)
                                 SELECT ?, ?, ?, ?
                                 WHERE NOT EXISTS (
                                     SELECT 1 FROM categories WHERE name = ? AND type = ?
                                 )`,
                                [
                                    category.name,
                                    category.type,
                                    category.icon,
                                    category.color,
                                    category.name,
                                    category.type,
                                ],
                            );
                        }
                    });
                    const versionRow = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
                    if (Number(versionRow?.user_version ?? 0) < SCHEMA_VERSION) {
                        await database.withTransactionAsync(async () => {
                            for (const column of V2_COLUMNS) {
                                const existing = await database.getAllAsync<{ name: string }>(
                                    `PRAGMA table_info(${column.table})`,
                                );
                                if (!existing.some((item) => item.name === column.column)) {
                                    await database.execAsync(
                                        `ALTER TABLE ${column.table} ADD COLUMN ${column.column} ${column.definition};`,
                                    );
                                }
                            }
                            for (const statement of V2_STATEMENTS) {
                                await database.execAsync(statement);
                            }
                            await database.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
                        });
                    }
                    return database;
                })().catch(async (error: unknown) => {
                    try { await openedDatabase?.closeAsync(); } catch { /* best effort */ }
                    this.databasePromise = null;
                    throw error;
                });
        }
        return this.databasePromise;
    }

    async open(): Promise<void> {
        await this.getDatabase();
    }

    async close(): Promise<void> {
        const databasePromise = this.databasePromise;
        if (!databasePromise) {
            return;
        }

        const database = await databasePromise;
        await database.closeAsync();
        if (this.databasePromise === databasePromise) {
            this.databasePromise = null;
        }
    }

    private async run(sql: string, params: SQLiteValue[] = []) {
        return (await this.getDatabase()).runAsync(sql, params);
    }

    private async first<T>(sql: string, params: SQLiteValue[] = []) {
        return (await this.getDatabase()).getFirstAsync<T>(sql, params);
    }

    private async all<T>(sql: string, params: SQLiteValue[] = []) {
        return (await this.getDatabase()).getAllAsync<T>(sql, params);
    }

    async getCategories(type?: 'income' | 'expense'): Promise<Category[]> {
        const categories = type
            ? await this.all<Category>('SELECT * FROM categories WHERE type = ? ORDER BY name', [type])
            : await this.all<Category>('SELECT * FROM categories ORDER BY type, name');
        return categories;
    }

    async addCategory(name: string, type: 'income' | 'expense', icon: string, color: string): Promise<number> {
        if (!name.trim()) throw new Error('Nama kategori wajib diisi.');
        if (type !== 'income' && type !== 'expense') throw new Error('Jenis kategori tidak valid.');
        const result = await this.run(
            'INSERT INTO categories (name, type, icon, color) VALUES (?, ?, ?, ?)',
            [name.trim(), type, icon, color],
        );
        return Number(result.lastInsertRowId);
    }

    async deleteCategory(id: number): Promise<void> {
        const category = await this.first<{ id: number }>('SELECT id FROM categories WHERE id = ?', [id]);
        if (!category) throw new Error('Kategori tidak ditemukan.');
        // Transaksi dan template berulang menyimpan nama kategori sebagai snapshot,
        // jadi riwayat tetap utuh. Anggaran ikut dihapus agar tidak menjadi baris yatim.
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            await database.runAsync('DELETE FROM budgets WHERE categoryId = ?', [id]);
            await database.runAsync('DELETE FROM categories WHERE id = ?', [id]);
        });
    }

    async getTransactions(filters?: {
        type?: 'income' | 'expense';
        startDate?: string;
        endDate?: string;
        categoryId?: number;
        search?: string;
        label?: string;
        minAmount?: number;
        maxAmount?: number;
        sortBy?: string;
        limit?: number;
    }): Promise<Transaction[]> {
        const conditions: string[] = [];
        const params: SQLiteValue[] = [];

        if (filters?.type) {
            conditions.push('type = ?');
            params.push(filters.type);
        }
        if (filters?.startDate) {
            conditions.push('date >= ?');
            params.push(filters.startDate);
        }
        if (filters?.endDate) {
            conditions.push('date < ?');
            params.push(addDaysToDateString(filters.endDate, 1));
        }
        if (filters?.categoryId !== undefined) {
            conditions.push('categoryId = ?');
            params.push(filters.categoryId);
        }
        if (filters?.label) {
            conditions.push('LOWER(label) = LOWER(?)');
            params.push(filters.label);
        }
        if (filters?.search) {
            conditions.push('(note LIKE ? OR categoryName LIKE ? OR label LIKE ?)');
            params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
        }
        if (typeof filters?.minAmount === 'number' && Number.isFinite(filters.minAmount)) {
            conditions.push('amount >= ?');
            params.push(filters.minAmount);
        }
        if (typeof filters?.maxAmount === 'number' && Number.isFinite(filters.maxAmount)) {
            conditions.push('amount <= ?');
            params.push(filters.maxAmount);
        }

        const sortBy = {
            date_asc: 'date ASC, id ASC',
            amount_desc: 'amount DESC, date DESC, id DESC',
            amount_asc: 'amount ASC, date DESC, id DESC',
            date_desc: 'date DESC, id DESC',
        }[filters?.sortBy ?? 'date_desc'] ?? 'date DESC, id DESC';
        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const limit = Number.isInteger(filters?.limit) && (filters?.limit ?? 0) > 0 ? filters?.limit : undefined;
        return this.all<Transaction>(
            `SELECT id, type, amount, categoryId, categoryName, date, COALESCE(note, '') AS note,
                    imageUri, createdAt, updatedAt, COALESCE(label, '') AS label, recurringId, periodKey
             FROM transactions ${where} ORDER BY ${sortBy}${limit ? ' LIMIT ?' : ''}`,
            limit ? [...params, limit] : params,
        );
    }

    async getTransactionCount(filters?: {
        type?: 'income' | 'expense';
        startDate?: string;
        endDate?: string;
        categoryId?: number;
        search?: string;
        label?: string;
        minAmount?: number;
        maxAmount?: number;
    }): Promise<number> {
        const conditions: string[] = [];
        const params: SQLiteValue[] = [];
        if (filters?.type) { conditions.push('type = ?'); params.push(filters.type); }
        if (filters?.startDate) { conditions.push('date >= ?'); params.push(filters.startDate); }
        if (filters?.endDate) { conditions.push('date < ?'); params.push(addDaysToDateString(filters.endDate, 1)); }
        if (filters?.categoryId !== undefined) { conditions.push('categoryId = ?'); params.push(filters.categoryId); }
        if (filters?.label) { conditions.push('LOWER(label) = LOWER(?)'); params.push(filters.label); }
        if (filters?.search) {
            conditions.push('(note LIKE ? OR categoryName LIKE ? OR label LIKE ?)');
            params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
        }
        if (typeof filters?.minAmount === 'number' && Number.isFinite(filters.minAmount)) {
            conditions.push('amount >= ?');
            params.push(filters.minAmount);
        }
        if (typeof filters?.maxAmount === 'number' && Number.isFinite(filters.maxAmount)) {
            conditions.push('amount <= ?');
            params.push(filters.maxAmount);
        }
        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const row = await this.first<{ count: number }>(`SELECT COUNT(*) AS count FROM transactions ${where}`, params);
        return toNumber(row?.count);
    }

    async getTransactionLabels(): Promise<{ label: string; count: number; total: number }[]> {
        const rows = await this.all<{ label: string; count: number; total: number }>(
            `SELECT MIN(TRIM(label)) AS label, COUNT(*) AS count, SUM(amount) AS total
             FROM transactions
             WHERE TRIM(COALESCE(label, '')) <> ''
             GROUP BY LOWER(TRIM(label))
             ORDER BY count DESC, label COLLATE NOCASE
             LIMIT 50`,
        );
        return rows.map((row) => ({
            label: row.label,
            count: toNumber(row.count),
            total: toNumber(row.total),
        }));
    }

    async getLabelSpending(month: number, year: number): Promise<{ label: string; amount: number; percentage: number }[]> {
        const period = `${year}-${String(month).padStart(2, '0')}`;
        const rows = await this.all<{ label: string; amount: number }>(
            `SELECT MIN(TRIM(label)) AS label, SUM(amount) AS amount
             FROM transactions
             WHERE type = 'expense' AND TRIM(COALESCE(label, '')) <> '' AND substr(date, 1, 7) = ?
             GROUP BY LOWER(TRIM(label))
             ORDER BY amount DESC
             LIMIT 20`,
            [period],
        );
        const total = rows.reduce((sum, row) => sum + toNumber(row.amount), 0);
        return rows.map((row) => {
            const amount = toNumber(row.amount);
            return { label: row.label, amount, percentage: total > 0 ? (amount / total) * 100 : 0 };
        });
    }

    async addTransaction(data: {
        type: 'income' | 'expense';
        amount: number;
        categoryId: number;
        categoryName: string;
        date: string;
        note?: string;
        imageUri?: string;
        label?: string;
    }): Promise<number> {
        const result = await this.run(
            `INSERT INTO transactions (type, amount, categoryId, categoryName, date, note, imageUri, label)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                data.type,
                data.amount,
                data.categoryId,
                data.categoryName,
                data.date,
                data.note ?? '',
                data.imageUri ?? null,
                normalizeLabel(data.label),
            ],
        );
        return Number(result.lastInsertRowId);
    }

    async updateTransaction(id: number, data: {
        type: 'income' | 'expense';
        amount: number;
        categoryId: number;
        categoryName: string;
        date: string;
        note?: string;
        imageUri?: string;
        label?: string;
    }): Promise<void> {
        const existing = await this.first<{ type: string; amount: number; date: string }>(
            'SELECT type, amount, date FROM transactions WHERE id = ?', [id],
        );
        const linked = await this.getSplitReceivables(id);
        if (linked.length && existing &&
            (existing.type !== data.type || toNumber(existing.amount) !== data.amount || existing.date.slice(0, 10) !== data.date.slice(0, 10))) {
            throw new Error('Transaksi split dengan piutang terkait tidak dapat mengubah jenis, nominal, atau tanggal.');
        }
        await this.run(
            `UPDATE transactions
             SET type = ?, amount = ?, categoryId = ?, categoryName = ?, date = ?,
                 note = ?, imageUri = ?, label = COALESCE(?, label), updatedAt = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [
                data.type,
                data.amount,
                data.categoryId,
                data.categoryName,
                data.date,
                data.note ?? '',
                data.imageUri ?? null,
                data.label === undefined ? null : normalizeLabel(data.label),
                id,
            ],
        );
    }

    async addTransactionWithSplits(data: {
        type: 'expense'; amount: number; categoryId: number; categoryName: string;
        date: string; note?: string; imageUri?: string; label?: string;
    }, splits: SplitShareInput[], dueDate?: string): Promise<{ transactionId: number; financingIds: number[] }> {
        if (data.type !== 'expense' || !Number.isInteger(data.amount) || data.amount <= 0 || data.amount > 1e12) {
            throw new Error('Transaksi split harus berupa pengeluaran dengan nominal bulat yang valid.');
        }
        const validation = validateSplitShares(data.amount, splits);
        if (validation) throw new Error(validation);
        const date = data.date.slice(0, 10);
        addDaysToDateString(date, 0);
        if (dueDate && dueDate.slice(0, 10) < date) throw new Error('Jatuh tempo tidak boleh sebelum tanggal transaksi.');
        const normalized = splits.map((share) => ({ name: normalizePersonName(share.name), amount: share.amount }));
        const financingIds: number[] = [];
        let transactionId = 0;
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            const tx = await database.runAsync(
                `INSERT INTO transactions (type, amount, categoryId, categoryName, date, note, imageUri, label)
                 VALUES ('expense', ?, ?, ?, ?, ?, ?, ?)`,
                [data.amount, data.categoryId, data.categoryName, date, data.note ?? '', data.imageUri ?? null, normalizeLabel(data.label)],
            );
            transactionId = Number(tx.lastInsertRowId);
            for (const share of normalized) {
                const name = `Split: ${data.note || data.label || data.categoryName}`.slice(0, 100);
                const result = await database.runAsync(
                    `INSERT INTO financing
                     (name, type, totalAmount, remainingAmount, paidAmount, paymentType, tenor, monthlyPayment,
                      startDate, dueDate, creditor, note, sourceTransactionId)
                     VALUES (?, 'receivable', ?, ?, 0, 'one_time', 1, 0, ?, ?, ?, ?, ?)`,
                    [name, share.amount, share.amount, date, dueDate ?? null, share.name, `Split bill dari transaksi #${transactionId}`, transactionId],
                );
                financingIds.push(Number(result.lastInsertRowId));
            }
        });
        return { transactionId, financingIds };
    }

    async getSplitReceivables(transactionId: number): Promise<Financing[]> {
        return this.all<Financing>('SELECT * FROM financing WHERE sourceTransactionId = ? ORDER BY id', [transactionId]);
    }

    async cancelSplitReceivables(transactionId: number): Promise<number> {
        const linked = await this.getSplitReceivables(transactionId);
        if (linked.some((item) => toNumber(item.paidAmount) > 0)) throw new Error('Piutang split sudah memiliki pembayaran.');
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            await database.runAsync('DELETE FROM financing WHERE sourceTransactionId = ?', [transactionId]);
        });
        return linked.length;
    }

    async deleteTransaction(id: number): Promise<number[]> {
        const linked = await this.getSplitReceivables(id);
        if (linked.some((item) => toNumber(item.paidAmount) > 0)) {
            throw new Error('Tidak bisa menghapus transaksi: sudah ada pembayaran piutang.');
        }
        const financingIds = linked.map((item) => Number(item.id));
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            await database.runAsync('DELETE FROM financing WHERE sourceTransactionId = ?', [id]);
            await database.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
        });
        return financingIds;
    }

    async getAvailableYears(): Promise<number[]> {
        const rows = await this.all<{ year: number }>(
            `SELECT DISTINCT CAST(substr(date, 1, 4) AS INTEGER) AS year
             FROM transactions ORDER BY year DESC`,
        );
        return rows.length ? rows.map(({ year }) => toNumber(year)) : [new Date().getFullYear()];
    }

    async getBalanceThroughDate(date: string): Promise<number> {
        const row = await this.first<{ balance: number }>(
            `SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END), 0) AS balance
             FROM transactions WHERE substr(date, 1, 10) <= ?`,
            [date.slice(0, 10)],
        );
        return toNumber(row?.balance);
    }

    async getForecast(month: number, year: number): Promise<ForecastResult> {
        if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) {
            throw new Error('Periode forecast tidak valid.');
        }
        const monthEnd = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth(year, month)).padStart(2, '0')}`;
        const [recordedBalance, recurring, financing] = await Promise.all([
            this.getBalanceThroughDate(monthEnd),
            this.all<RecurringTransaction>(
                'SELECT * FROM recurring_transactions WHERE isActive = 1',
            ),
            this.all<Financing>(
                `SELECT * FROM financing WHERE status IN ('active', 'overdue') AND dueDate IS NOT NULL
                 AND substr(dueDate, 1, 10) <= ?`,
                [monthEnd],
            ),
        ]);
        return calculateForecast({
            recordedBalance,
            today: toLocalDateString(new Date()),
            monthEnd,
            recurring: recurring.map((item) => ({ ...item, amount: toNumber(item.amount), nextDueDate: item.nextDueDate.slice(0, 10) })),
            financing: financing.map((item) => ({
                type: item.type,
                remainingAmount: toNumber(item.remainingAmount),
                monthlyPayment: toNumber(item.monthlyPayment),
                paymentType: item.paymentType,
                dueDate: item.dueDate?.slice(0, 10) ?? null,
            })),
        });
    }

    async getMonthlySummary(month: number, year: number) {
        const current = monthRange(month, year);
        const previous = monthRange(month === 1 ? 12 : month - 1, month === 1 ? year - 1 : year);
        const summary = await this.first<{
            income: number;
            expense: number;
            transactionCount: number;
        }>(
            `SELECT
                COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
                COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense,
                COUNT(*) AS transactionCount
             FROM transactions WHERE date >= ? AND date < ?`,
            [current.start, current.end],
        );
        const previousSummary = await this.first<{ expense: number }>(
            `SELECT COALESCE(SUM(amount), 0) AS expense FROM transactions
             WHERE type = 'expense' AND date >= ? AND date < ?`,
            [previous.start, previous.end],
        );
        const topCategory = await this.first<{ categoryName: string }>(
            `SELECT categoryName FROM transactions
             WHERE type = 'expense' AND date >= ? AND date < ?
             GROUP BY categoryName ORDER BY SUM(amount) DESC, categoryName ASC LIMIT 1`,
            [current.start, current.end],
        );

        const income = toNumber(summary?.income);
        const expense = toNumber(summary?.expense);
        const previousExpense = toNumber(previousSummary?.expense);
        const categoryName = topCategory?.categoryName ?? '';
        let insightText = 'Belum ada cukup data untuk membandingkan.';

        if (previousExpense > 0 && expense > 0) {
            const difference = expense - previousExpense;
            const percentage = Math.abs(Math.round((difference / previousExpense) * 100));
            if (difference > 0) {
                insightText = `Pengeluaran bulan ini naik ${percentage}% dari bulan lalu, terbesar di kategori ${categoryName}.`;
            } else if (difference < 0) {
                insightText = `Hebat! Pengeluaran bulan ini turun ${percentage}% dari bulan lalu.`;
            } else {
                insightText = 'Pengeluaran bulan ini sama persis dengan bulan lalu.';
            }
        } else if (expense > 0) {
            insightText = `Pengeluaran terbesarmu bulan ini ada di kategori ${categoryName}.`;
        }

        return {
            income,
            expense,
            balance: income - expense,
            transactionCount: toNumber(summary?.transactionCount),
            insightText,
        };
    }

    async getCumulativeBalanceBeforeMonth(month: number, year: number): Promise<number> {
        const { start } = monthRange(month, year);
        const result = await this.first<{ balance: number }>(
            `SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END), 0) AS balance
             FROM transactions WHERE date < ?`,
            [start],
        );
        return toNumber(result?.balance);
    }

    async getYearlySummary(year: number) {
        const { start } = monthRange(1, year);
        const { end } = monthRange(12, year);
        const rows = await this.all<{
            month: number;
            income: number;
            expense: number;
        }>(
            `SELECT CAST(substr(date, 6, 2) AS INTEGER) AS month,
                    COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
                    COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
             FROM transactions WHERE date >= ? AND date < ?
             GROUP BY substr(date, 1, 7) ORDER BY month`,
            [start, end],
        );
        const months = new Map(rows.map((row) => [toNumber(row.month), row]));
        return Array.from({ length: 12 }, (_, index) => {
            const month = index + 1;
            const row = months.get(month);
            const income = toNumber(row?.income);
            const expense = toNumber(row?.expense);
            return { month, income, expense, balance: income - expense };
        });
    }

    async getCategorySpending(month: number, year: number) {
        const { start, end } = monthRange(month, year);
        const rows = await this.all<{ categoryName: string; amount: number }>(
            `SELECT categoryName, SUM(amount) AS amount FROM transactions
             WHERE type = 'expense' AND date >= ? AND date < ?
             GROUP BY categoryName ORDER BY amount DESC, categoryName ASC`,
            [start, end],
        );
        const total = rows.reduce((sum, row) => sum + toNumber(row.amount), 0);
        return rows.map((row) => {
            const amount = toNumber(row.amount);
            return {
                categoryName: row.categoryName,
                amount,
                percentage: total > 0 ? (amount / total) * 100 : 0,
            };
        });
    }

    async getFinancialHealth() {
        const totals = await this.first<{
            totalSavings: number;
            totalInvestments: number;
            totalDebts: number;
            totalReceivables: number;
        }>(
            `SELECT
                (SELECT COALESCE(SUM(currentAmount), 0) FROM savings) AS totalSavings,
                (SELECT COALESCE(SUM(totalValue), 0) FROM investments WHERE status = 'active') AS totalInvestments,
                (SELECT COALESCE(SUM(remainingAmount), 0) FROM financing WHERE type = 'debt' AND status = 'active') AS totalDebts,
                (SELECT COALESCE(SUM(remainingAmount), 0) FROM financing WHERE type = 'receivable' AND status = 'active') AS totalReceivables`,
        );
        const totalSavings = toNumber(totals?.totalSavings);
        const totalInvestments = toNumber(totals?.totalInvestments);
        const totalDebts = toNumber(totals?.totalDebts);
        const totalReceivables = toNumber(totals?.totalReceivables);
        const totalAssets = totalSavings + totalInvestments + totalReceivables;
        return {
            totalAssets,
            totalLiabilities: totalDebts,
            netWorth: totalAssets - totalDebts,
            totalSavings,
            totalInvestments,
            totalDebts,
            totalReceivables,
        };
    }

    async getSavings(): Promise<Savings[]> {
        const rows = await this.all<Savings>('SELECT * FROM savings ORDER BY createdAt DESC, id DESC');
        return rows.map((row) => ({
            ...row,
            targetAmount: toNumber(row.targetAmount),
            currentAmount: toNumber(row.currentAmount),
            isCompleted: Number(row.isCompleted) === 1,
        }));
    }

    async addSavings(data: {
        name: string;
        targetAmount: number;
        targetDate?: string;
        note?: string;
        icon?: string;
        color?: string;
    }): Promise<number> {
        const result = await this.run(
            `INSERT INTO savings (name, targetAmount, targetDate, note, icon, color)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                data.name,
                data.targetAmount,
                data.targetDate ?? null,
                data.note ?? '',
                data.icon ?? '🎯',
                data.color ?? '#3B82F6',
            ],
        );
        return Number(result.lastInsertRowId);
    }

    async deleteSavings(id: number): Promise<void> {
        await (await this.getDatabase()).withTransactionAsync(async () => {
            await this.run('DELETE FROM savings_transactions WHERE savingsId = ?', [id]);
            await this.run('DELETE FROM savings WHERE id = ?', [id]);
        });
    }

    async depositSavings(savingsId: number, amount: number, note?: string): Promise<void> {
        if (!(amount > 0)) throw new Error('Nominal setoran harus lebih dari nol.');
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            const savings = await this.first<{ id: number }>(
                'SELECT id FROM savings WHERE id = ?',
                [savingsId],
            );
            if (!savings) throw new Error('Target tabungan tidak ditemukan.');
            await this.run(
                `INSERT INTO savings_transactions (savingsId, type, amount, date, note)
                 VALUES (?, 'deposit', ?, ?, ?)`,
                [savingsId, amount, today(), note ?? ''],
            );
            await this.run(
                `UPDATE savings
                 SET currentAmount = currentAmount + ?,
                     isCompleted = CASE WHEN currentAmount + ? >= targetAmount THEN 1 ELSE 0 END,
                     updatedAt = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [amount, amount, savingsId],
            );
        });
    }

    async getInvestments(): Promise<Investment[]> {
        const rows = await this.all<Investment>('SELECT * FROM investments ORDER BY createdAt DESC, id DESC');
        return rows.map((row) => ({
            ...row,
            buyPrice: toNumber(row.buyPrice),
            currentPrice: toNumber(row.currentPrice),
            quantity: toNumber(row.quantity),
            totalValue: toNumber(row.totalValue),
            profitLoss: toNumber(row.profitLoss),
            profitLossPercent: toNumber(row.profitLossPercent),
        }));
    }

    async updateInvestmentPrice(id: number, currentPrice: number): Promise<void> {
        if (!(currentPrice > 0) || !Number.isFinite(currentPrice)) {
            throw new Error('Harga pasar harus lebih dari nol.');
        }
        const result = await this.run(
            `UPDATE investments SET currentPrice = ?, totalValue = quantity * ?,
                profitLoss = (? - buyPrice) * quantity,
                profitLossPercent = ((? - buyPrice) / buyPrice) * 100,
                updatedAt = CURRENT_TIMESTAMP WHERE id = ? AND status = 'active'`,
            [currentPrice, currentPrice, currentPrice, currentPrice, id],
        );
        if (!result.changes) throw new Error('Investasi tidak ditemukan atau sudah dijual.');
    }

    async deleteInvestment(id: number): Promise<void> {
        const existing = await this.first<{ id: number }>('SELECT id FROM investments WHERE id = ?', [id]);
        if (!existing) throw new Error('Investasi tidak ditemukan.');
        await this.run('DELETE FROM investments WHERE id = ?', [id]);
    }

    async addInvestment(data: {
        name: string;
        type: string;
        symbol?: string;
        buyPrice: number;
        quantity: number;
        buyDate: string;
        note?: string;
        createTransaction?: boolean;
        categoryId?: number;
        categoryName?: string;
    }): Promise<number> {
        if (!(data.buyPrice > 0) || !(data.quantity > 0)) {
            throw new Error('Harga beli dan jumlah unit harus lebih dari nol.');
        }
        const database = await this.getDatabase();
        let investmentId = 0;
        await database.withTransactionAsync(async () => {
            const totalValue = data.buyPrice * data.quantity;
            const result = await this.run(
                `INSERT INTO investments
                    (name, type, symbol, buyPrice, currentPrice, quantity, totalValue, buyDate, note)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    data.name,
                    data.type,
                    data.symbol ?? null,
                    data.buyPrice,
                    data.buyPrice,
                    data.quantity,
                    totalValue,
                    data.buyDate,
                    data.note ?? '',
                ],
            );
            investmentId = Number(result.lastInsertRowId);
            if (data.createTransaction && data.categoryId !== undefined && data.categoryName) {
                await this.run(
                    `INSERT INTO transactions (type, amount, categoryId, categoryName, date, note)
                     VALUES ('expense', ?, ?, ?, ?, ?)`,
                    [
                        totalValue,
                        data.categoryId,
                        data.categoryName,
                        data.buyDate,
                        `Investasi: Beli ${data.name} (${data.quantity} unit @ ${data.buyPrice})`,
                    ],
                );
            }
        });
        return investmentId;
    }

    async sellInvestment(id: number, data: {
        sellPrice: number;
        quantity: number;
        date: string;
        createTransaction?: boolean;
        categoryId?: number;
        categoryName?: string;
    }): Promise<void> {
        if (!(data.sellPrice > 0) || !(data.quantity > 0)) {
            throw new Error('Harga jual dan jumlah unit harus lebih dari nol.');
        }
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            const investment = await this.first<Investment>(
                'SELECT * FROM investments WHERE id = ?',
                [id],
            );
            if (!investment) throw new Error('Investasi tidak ditemukan.');
            const remainingQuantity = toNumber(investment.quantity) - data.quantity;
            if (remainingQuantity < 0) throw new Error('Jumlah unit melebihi kepemilikan.');

            const soldValue = data.sellPrice * data.quantity;
            if (remainingQuantity === 0) {
                await this.run(
                    `UPDATE investments
                     SET quantity = 0, totalValue = 0, status = 'sold', updatedAt = CURRENT_TIMESTAMP
                     WHERE id = ?`,
                    [id],
                );
            } else {
                await this.run(
                    `UPDATE investments
                     SET quantity = ?, currentPrice = ?, totalValue = ?, updatedAt = CURRENT_TIMESTAMP
                     WHERE id = ?`,
                    [remainingQuantity, data.sellPrice, remainingQuantity * data.sellPrice, id],
                );
            }
            if (data.createTransaction && data.categoryId !== undefined && data.categoryName) {
                await this.run(
                    `INSERT INTO transactions (type, amount, categoryId, categoryName, date, note)
                     VALUES ('income', ?, ?, ?, ?, ?)`,
                    [
                        soldValue,
                        data.categoryId,
                        data.categoryName,
                        data.date,
                        `Investasi: Jual ${investment.name} (${data.quantity} unit @ ${data.sellPrice})`,
                    ],
                );
            }
        });
    }

    async getFinancing(type?: 'debt' | 'receivable'): Promise<Financing[]> {
        const rows = type
            ? await this.all<Financing>(
                'SELECT * FROM financing WHERE type = ? ORDER BY createdAt DESC, id DESC',
                [type],
            )
            : await this.all<Financing>('SELECT * FROM financing ORDER BY createdAt DESC, id DESC');
        return rows.map((row) => ({
            ...row,
            totalAmount: toNumber(row.totalAmount),
            paidAmount: toNumber(row.paidAmount),
            remainingAmount: toNumber(row.remainingAmount),
            tenor: toNumber(row.tenor),
            monthlyPayment: toNumber(row.monthlyPayment),
            interestRate: toNumber(row.interestRate),
        }));
    }

    async getFinancingPayments(financingId: number) {
        return this.all<{ id: number; financingId: number; amount: number; date: string; note: string; createdAt: string }>(
            `SELECT id, financingId, amount, date, COALESCE(note, '') AS note, createdAt
             FROM financing_payments WHERE financingId = ? ORDER BY date DESC, id DESC`,
            [financingId],
        );
    }

    async recordFinancingPayment(
        financingId: number,
        amount: number,
        date: string,
        note: string,
        categoryId: number,
        categoryName: string,
    ): Promise<void> {
        if (!(amount > 0) || !Number.isFinite(amount)) throw new Error('Nominal pembayaran harus lebih dari nol.');
        if (!categoryName.trim()) throw new Error('Kategori transaksi wajib dipilih.');
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            const financing = await this.first<Financing>(
                'SELECT * FROM financing WHERE id = ?', [financingId],
            );
            if (!financing) throw new Error('Hutang/piutang tidak ditemukan.');
            const remaining = toNumber(financing.remainingAmount);
            if (amount > remaining) throw new Error('Pembayaran melebihi sisa tagihan.');
            const remainingAmount = Math.max(0, Number((remaining - amount).toFixed(2)));
            const type = financing.type === 'debt' ? 'expense' : 'income';
            const category = await this.first<{ id: number }>(
                'SELECT id FROM categories WHERE id = ? AND type = ?',
                [categoryId, type],
            );
            if (!category) throw new Error('Kategori pembayaran tidak valid untuk jenis transaksi ini.');

            await this.run(
                'INSERT INTO financing_payments (financingId, amount, date, note) VALUES (?, ?, ?, ?)',
                [financingId, amount, date, note],
            );
            await this.run(
                `UPDATE financing SET paidAmount = paidAmount + ?, remainingAmount = ?,
                    status = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`,
                [amount, remainingAmount, remainingAmount === 0 ? 'completed' : 'active', financingId],
            );
            await this.run(
                `INSERT INTO transactions (type, amount, categoryId, categoryName, date, note)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [type, amount, categoryId, categoryName, date, `${financing.type === 'debt' ? 'Pembayaran hutang' : 'Penerimaan piutang'}: ${financing.name} (${financing.creditor})${note ? ` - ${note}` : ''}`],
            );
        });
    }

    async deleteFinancing(id: number): Promise<void> {
        const financing = await this.first<Financing>('SELECT * FROM financing WHERE id = ?', [id]);
        if (!financing) throw new Error('Hutang/piutang tidak ditemukan.');
        if (toNumber(financing.paidAmount) > 0) {
            throw new Error('Tidak dapat menghapus: sudah ada pembayaran tercatat pada hutang/piutang ini.');
        }
        if (financing.sourceTransactionId) {
            throw new Error('Hutang/piutang ini berasal dari split bill. Batalkan lewat transaksi split terlebih dahulu.');
        }
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            await database.runAsync('DELETE FROM financing_payments WHERE financingId = ?', [id]);
            await database.runAsync('DELETE FROM financing WHERE id = ?', [id]);
        });
    }

    async addFinancing(data: {
        name: string;
        type: 'debt' | 'receivable';
        totalAmount: number;
        paymentType: 'one_time' | 'installment';
        tenor?: number;
        monthlyPayment?: number;
        interestRate?: number;
        startDate: string;
        dueDate?: string;
        creditor: string;
        note?: string;
        createTransaction?: boolean;
        categoryId?: number;
        categoryName?: string;
    }): Promise<number> {
        const database = await this.getDatabase();
        let financingId = 0;
        await database.withTransactionAsync(async () => {
            const result = await this.run(
                `INSERT INTO financing
                    (name, type, totalAmount, remainingAmount, paymentType, tenor, monthlyPayment,
                     interestRate, startDate, dueDate, creditor, note)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    data.name,
                    data.type,
                    data.totalAmount,
                    data.totalAmount,
                    data.paymentType,
                    data.tenor ?? 1,
                    data.monthlyPayment ?? 0,
                    data.interestRate ?? 0,
                    data.startDate,
                    data.dueDate ?? null,
                    data.creditor,
                    data.note ?? '',
                ],
            );
            financingId = Number(result.lastInsertRowId);
            if (data.createTransaction && data.categoryId !== undefined && data.categoryName) {
                const transactionType = data.type === 'debt' ? 'income' : 'expense';
                const transactionLabel = data.type === 'debt' ? 'Pinjaman' : 'Piutang';
                await this.run(
                    `INSERT INTO transactions (type, amount, categoryId, categoryName, date, note)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [
                        transactionType,
                        data.totalAmount,
                        data.categoryId,
                        data.categoryName,
                        data.startDate,
                        `${transactionLabel}: ${data.name} (${data.creditor})`,
                    ],
                );
            }
        });
        return financingId;
    }

    async getShoppingLists(): Promise<(ShoppingList & { itemCount: number; boughtCount: number })[]> {
        return this.all<ShoppingList & { itemCount: number; boughtCount: number }>(
            `SELECT shopping_lists.*,
                    COUNT(shopping_items.id) AS itemCount,
                    COALESCE(SUM(CASE WHEN shopping_items.status = 'bought' THEN 1 ELSE 0 END), 0) AS boughtCount
             FROM shopping_lists
             LEFT JOIN shopping_items ON shopping_items.listId = shopping_lists.id
             GROUP BY shopping_lists.id
             ORDER BY shopping_lists.createdAt DESC, shopping_lists.id DESC`,
        );
    }

    async getShoppingListDetails(id: number): Promise<{ list: ShoppingList; items: ShoppingItem[] } | null> {
        const list = await this.first<ShoppingList>(
            'SELECT * FROM shopping_lists WHERE id = ?',
            [id],
        );
        if (!list) return null;
        const items = await this.all<ShoppingItem>(
            'SELECT * FROM shopping_items WHERE listId = ? ORDER BY createdAt, id',
            [id],
        );
        return { list, items };
    }

    async createShoppingList(name: string, budget = 0): Promise<number> {
        const result = await this.run(
            'INSERT INTO shopping_lists (name, budget) VALUES (?, ?)',
            [name, budget],
        );
        return Number(result.lastInsertRowId);
    }

    async addShoppingItem(listId: number, data: {
        name: string;
        priority: 'urgent' | 'necessary' | 'optional';
        estimatedPrice?: number;
        quantity?: number;
        unit?: string;
        note?: string;
    }): Promise<number> {
        const result = await this.run(
            `INSERT INTO shopping_items (listId, name, priority, estimatedPrice, quantity, unit, note)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                listId,
                data.name,
                data.priority,
                data.estimatedPrice ?? 0,
                data.quantity ?? 1,
                data.unit ?? null,
                data.note ?? null,
            ],
        );
        return Number(result.lastInsertRowId);
    }

    async updateShoppingItemStatus(itemId: number, status: ShoppingItem['status'], actualPrice?: number): Promise<void> {
        if (actualPrice === undefined) {
            await this.run('UPDATE shopping_items SET status = ? WHERE id = ?', [status, itemId]);
        } else {
            await this.run(
                'UPDATE shopping_items SET status = ?, actualPrice = ? WHERE id = ?',
                [status, actualPrice, itemId],
            );
        }
    }

    async updateShoppingItem(itemId: number, data: Partial<ShoppingItem>): Promise<void> {
        const values: Record<string, SQLiteValue | undefined> = {
            name: data.name,
            description: data.description,
            priority: data.priority,
            status: data.status,
            estimatedPrice: data.estimatedPrice,
            actualPrice: data.actualPrice,
            quantity: data.quantity,
            unit: data.unit,
            note: data.note,
        };
        const updates: [string, SQLiteValue][] = [];
        for (const [column, value] of Object.entries(values)) {
            if (value !== undefined) updates.push([column, value]);
        }
        if (!updates.length) throw new Error('Tidak ada data item untuk diperbarui.');
        const assignments = updates.map(([column]) => `${column} = ?`).join(', ');
        await this.run(
            `UPDATE shopping_items SET ${assignments} WHERE id = ?`,
            [...updates.map(([, value]) => value), itemId],
        );
    }

    async deleteShoppingItem(itemId: number): Promise<void> {
        await this.run('DELETE FROM shopping_items WHERE id = ?', [itemId]);
    }

    async deleteShoppingList(id: number): Promise<void> {
        await (await this.getDatabase()).withTransactionAsync(async () => {
            await this.run('DELETE FROM shopping_items WHERE listId = ?', [id]);
            await this.run('DELETE FROM shopping_lists WHERE id = ?', [id]);
        });
    }

    async finalizeShoppingList(
        id: number,
        createTransaction: boolean,
        categoryId?: number,
        categoryName?: string,
    ): Promise<void> {
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            const list = await this.first<{ name: string }>(
                'SELECT name FROM shopping_lists WHERE id = ?',
                [id],
            );
            if (!list) throw new Error('Daftar belanja tidak ditemukan.');
            const amount = await this.first<{ total: number }>(
                `SELECT COALESCE(SUM(actualPrice * quantity), 0) AS total
                 FROM shopping_items WHERE listId = ? AND status = 'bought'`,
                [id],
            );
            const total = toNumber(amount?.total);
            await this.run(
                `UPDATE shopping_lists
                 SET status = 'completed', totalAmount = ?, updatedAt = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [total, id],
            );
            if (createTransaction && total > 0 && categoryId !== undefined && categoryName) {
                await this.run(
                    `INSERT INTO transactions (type, amount, categoryId, categoryName, date, note)
                     VALUES ('expense', ?, ?, ?, ?, ?)`,
                    [total, categoryId, categoryName, today(), `Belanja: ${list.name}`],
                );
            }
        });
    }

    async checkBudgetThresholds(input: {
        type: 'income' | 'expense';
        amount: number;
        categoryId: number;
        categoryName: string;
        date: string;
    }): Promise<BudgetAlertPlan | null> {
        if (input.type !== 'expense') return null;
        const period = /^(\d{4})-(\d{2})/.exec(input.date);
        if (!period) return null;
        const year = Number(period[1]);
        const month = Number(period[2]);
        if (month < 1 || month > 12) return null;
        return this.checkBudgetThresholdsForCategory(input.categoryId, input.categoryName, month, year);
    }

    async checkBudgetThresholdsForCategory(
        categoryId: number,
        categoryName: string,
        month: number,
        year: number,
    ): Promise<BudgetAlertPlan | null> {
        if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) return null;
        const budget = await this.first<{ categoryId: number; categoryName: string; budgetAmount: number }>(
            `SELECT categoryId, categoryName, budgetAmount FROM budgets
             WHERE month = ? AND year = ? AND (categoryId = ? OR categoryName = ?)
             ORDER BY CASE WHEN categoryId = ? THEN 0 ELSE 1 END LIMIT 1`,
            [month, year, categoryId, categoryName, categoryId],
        );
        if (!budget) return null;
        const spentRow = await this.first<{ amount: number }>(
            `SELECT COALESCE(SUM(amount), 0) AS amount FROM transactions
             WHERE type = 'expense' AND categoryName = ? AND substr(date, 1, 7) = ?`,
            [budget.categoryName, `${year}-${String(month).padStart(2, '0')}`],
        );
        const spent = toNumber(spentRow?.amount);
        const budgetAmount = toNumber(budget.budgetAmount);
        const thresholds = selectBudgetThresholds(spent, budgetAmount);
        const inserted: Array<80 | 100> = [];
        for (const threshold of thresholds) {
            const result = await this.run(
                `INSERT OR IGNORE INTO budget_alerts (categoryId, categoryName, month, year, threshold)
                 VALUES (?, ?, ?, ?, ?)`,
                [budget.categoryId, budget.categoryName, month, year, threshold],
            );
            if (result.changes > 0) inserted.push(threshold);
        }
        if (inserted.length === 0) return null;
        const threshold = Math.max(...inserted) as 80 | 100;
        return {
            categoryId: budget.categoryId,
            categoryName: budget.categoryName,
            month,
            year,
            budgetAmount,
            spent,
            threshold,
            percent: Math.round((spent / budgetAmount) * 100),
            remaining: Math.max(budgetAmount - spent, 0),
        };
    }

    async getRecurringTransactions(): Promise<RecurringTransaction[]> {
        const rows = await this.all<Omit<RecurringTransaction, 'isActive'> & { isActive: number }>(
            'SELECT * FROM recurring_transactions ORDER BY isActive DESC, nextDueDate ASC, id ASC',
        );
        return rows.map((row) => ({
            ...row,
            amount: toNumber(row.amount),
            categoryId: toNumber(row.categoryId),
            anchorDay: toNumber(row.anchorDay),
            isActive: Boolean(row.isActive),
            note: row.note ?? '',
            label: row.label ?? '',
        }));
    }

    private validateRecurringInput(data: RecurringTransactionInput): void {
        if (!Number.isFinite(data.amount) || data.amount <= 0 || data.amount > 1e12) {
            throw new Error('Nominal transaksi berulang tidak valid.');
        }
        if (!data.categoryName.trim()) throw new Error('Kategori wajib dipilih.');
        nextOccurrenceOnOrAfter(
            { startDate: data.startDate, frequency: data.frequency, anchorDay: Number(data.startDate.slice(8, 10)) },
            data.startDate,
        );
        if (data.endDate && data.endDate < data.startDate) throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai.');
    }

    async addRecurringTransaction(data: RecurringTransactionInput): Promise<number> {
        this.validateRecurringInput(data);
        const category = await this.first<{ id: number; name: string }>(
            'SELECT id, name FROM categories WHERE id = ? AND name = ? AND type = ?',
            [data.categoryId, data.categoryName, data.type],
        );
        if (!category) throw new Error('Kategori tidak valid untuk jenis transaksi ini.');
        const result = await this.run(
            `INSERT INTO recurring_transactions
             (type, amount, categoryId, categoryName, note, label, frequency, startDate, endDate,
              nextDueDate, anchorDay, isActive)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                data.type, data.amount, data.categoryId, data.categoryName, data.note ?? '',
                normalizeLabel(data.label), data.frequency, data.startDate, data.endDate,
                data.startDate, Number(data.startDate.slice(8, 10)), data.isActive ? 1 : 0,
            ],
        );
        return Number(result.lastInsertRowId);
    }

    async updateRecurringTransaction(id: number, data: RecurringTransactionInput): Promise<void> {
        this.validateRecurringInput(data);
        const existing = await this.first<RecurringTransaction>(
            'SELECT * FROM recurring_transactions WHERE id = ?',
            [id],
        );
        if (!existing) throw new Error('Transaksi berulang tidak ditemukan.');
        const category = await this.first<{ id: number }>(
            'SELECT id FROM categories WHERE id = ? AND name = ? AND type = ?',
            [data.categoryId, data.categoryName, data.type],
        );
        if (!category) throw new Error('Kategori tidak valid untuk jenis transaksi ini.');
        const scheduleChanged = existing.startDate !== data.startDate || existing.frequency !== data.frequency;
        const anchorDay = scheduleChanged ? Number(data.startDate.slice(8, 10)) : existing.anchorDay;
        const nextDueDate = scheduleChanged
            ? nextOccurrenceOnOrAfter(
                { startDate: data.startDate, frequency: data.frequency, anchorDay },
                toLocalDateString(new Date()),
            )
            : existing.nextDueDate;
        await this.run(
            `UPDATE recurring_transactions SET type = ?, amount = ?, categoryId = ?, categoryName = ?,
             note = ?, label = ?, frequency = ?, startDate = ?, endDate = ?, nextDueDate = ?,
             anchorDay = ?, isActive = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`,
            [
                data.type, data.amount, data.categoryId, data.categoryName, data.note ?? '',
                normalizeLabel(data.label), data.frequency, data.startDate, data.endDate, nextDueDate,
                anchorDay, data.isActive ? 1 : 0, id,
            ],
        );
    }

    async setRecurringTransactionActive(id: number, isActive: boolean, todayStr = toLocalDateString(new Date())): Promise<void> {
        if (isActive) {
            const existing = await this.first<RecurringTransaction>(
                'SELECT * FROM recurring_transactions WHERE id = ?',
                [id],
            );
            if (!existing) throw new Error('Transaksi berulang tidak ditemukan.');
            const nextScheduled = nextOccurrenceOnOrAfter({
                startDate: existing.startDate,
                frequency: existing.frequency,
                anchorDay: existing.anchorDay,
            }, todayStr);
            const nextDueDate = existing.nextDueDate > nextScheduled ? existing.nextDueDate : nextScheduled;
            await this.run(
                'UPDATE recurring_transactions SET isActive = 1, nextDueDate = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?',
                [nextDueDate, id],
            );
        } else {
            await this.run(
                'UPDATE recurring_transactions SET isActive = 0, updatedAt = CURRENT_TIMESTAMP WHERE id = ?',
                [id],
            );
        }
    }

    async deleteRecurringTransaction(id: number): Promise<void> {
        await this.run('DELETE FROM recurring_transactions WHERE id = ?', [id]);
    }

    async processDueRecurringTransactions(
        todayStr = toLocalDateString(new Date()),
        checkBudgetAlerts = true,
    ): Promise<{ generated: number; templates: number; alerts: BudgetAlertPlan[] }> {
        await this.run(
            'UPDATE recurring_transactions SET isActive = 0, updatedAt = CURRENT_TIMESTAMP WHERE isActive = 1 AND endDate IS NOT NULL AND endDate < nextDueDate',
        );
        const templates = await this.all<RecurringTransaction>(
            'SELECT * FROM recurring_transactions WHERE isActive = 1 AND nextDueDate <= ? ORDER BY nextDueDate, id',
            [todayStr],
        );
        let generated = 0;
        const alerts: BudgetAlertPlan[] = [];
        for (const template of templates) {
            const dates = occurrencesThrough({
                nextDueDate: template.nextDueDate,
                frequency: template.frequency,
                anchorDay: template.anchorDay,
                endDate: template.endDate,
            }, todayStr, 100);
            if (dates.length === 0) continue;
            const database = await this.getDatabase();
            await database.withTransactionAsync(async () => {
                for (const date of dates) {
                    const result = await database.runAsync(
                        `INSERT OR IGNORE INTO transactions
                         (type, amount, categoryId, categoryName, date, note, label, recurringId, periodKey)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [template.type, template.amount, template.categoryId, template.categoryName,
                            date, template.note ?? '', template.label ?? '', template.id, date],
                    );
                    generated += result.changes;
                }
                const nextDueDate = addRecurrence(dates[dates.length - 1], template.frequency, template.anchorDay);
                const ended = template.endDate != null && nextDueDate > template.endDate;
                await database.runAsync(
                    `UPDATE recurring_transactions SET nextDueDate = ?, lastGeneratedDate = ?, isActive = ?,
                     updatedAt = CURRENT_TIMESTAMP WHERE id = ?`,
                    [nextDueDate, dates[dates.length - 1], ended ? 0 : 1, template.id],
                );
            });
            if (template.type === 'expense' && checkBudgetAlerts) {
                const months = [...new Set(dates.map((date) => date.slice(0, 7)))];
                for (const yearMonth of months) {
                    try {
                        const plan = await this.checkBudgetThresholdsForCategory(
                            template.categoryId,
                            template.categoryName,
                            Number(yearMonth.slice(5, 7)),
                            Number(yearMonth.slice(0, 4)),
                        );
                        if (plan) alerts.push(plan);
                    } catch {
                        console.warn('[Recurring] Budget check failed');
                    }
                }
            }
        }
        return { generated, templates: templates.length, alerts };
    }

    async getBudgets(month: number, year: number): Promise<Budget[]> {
        const period = `${year}-${String(month).padStart(2, '0')}`;
        return this.all<Budget>(
            `SELECT budgets.id, budgets.categoryName AS category_name,
                    budgets.budgetAmount AS amount,
                    COALESCE((
                        SELECT SUM(transactions.amount) FROM transactions
                        WHERE transactions.type = 'expense'
                          AND transactions.categoryName = budgets.categoryName
                          AND substr(transactions.date, 1, 7) = ?
                    ), 0) AS spent,
                    budgets.month, budgets.year,
                    budgets.createdAt AS created_at, budgets.updatedAt AS updated_at
             FROM budgets WHERE budgets.month = ? AND budgets.year = ?
             ORDER BY budgets.categoryName`,
            [period, month, year],
        );
    }

    async saveBudget(categoryName: string, amount: number, month: number, year: number): Promise<void> {
        if (!categoryName.trim()) throw new Error('Kategori anggaran wajib dipilih.');
        if (!(amount > 0)) throw new Error('Nominal anggaran harus lebih dari nol.');
        if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error('Bulan anggaran tidak valid.');
        const database = await this.getDatabase();
        await database.withTransactionAsync(async () => {
            const category = await this.first<{ id: number }>(
                "SELECT id FROM categories WHERE name = ? AND type = 'expense' ORDER BY id LIMIT 1",
                [categoryName],
            );
            if (!category) throw new Error(`Kategori "${categoryName}" tidak ditemukan.`);
            const existing = await this.first<{ id: number }>(
                'SELECT id FROM budgets WHERE categoryId = ? AND month = ? AND year = ? ORDER BY id LIMIT 1',
                [category.id, month, year],
            );
            const spent = await this.first<{ amount: number }>(
                `SELECT COALESCE(SUM(amount), 0) AS amount FROM transactions
                 WHERE type = 'expense' AND categoryName = ? AND substr(date, 1, 7) = ?`,
                [categoryName, `${year}-${String(month).padStart(2, '0')}`],
            );
            const spentAmount = toNumber(spent?.amount);
            if (existing) {
                await this.run(
                    `UPDATE budgets SET categoryName = ?, budgetAmount = ?, spentAmount = ?,
                        remainingAmount = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`,
                    [categoryName, amount, spentAmount, amount - spentAmount, existing.id],
                );
            } else {
                await this.run(
                    `INSERT INTO budgets
                        (categoryId, categoryName, month, year, budgetAmount, spentAmount, remainingAmount)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [category.id, categoryName, month, year, amount, spentAmount, amount - spentAmount],
                );
            }
        });
    }

    async deleteBudget(id: number): Promise<void> {
        await this.run('DELETE FROM budgets WHERE id = ?', [id]);
    }
}

export const db = DatabaseService.getInstance();
export default DatabaseService;

export const getBudgets = (month: number, year: number): Promise<Budget[]> => db.getBudgets(month, year);
export const saveBudget = (
    categoryName: string,
    amount: number,
    month: number,
    year: number,
): Promise<void> => db.saveBudget(categoryName, amount, month, year);
export const deleteBudget = (id: number): Promise<void> => db.deleteBudget(id);
