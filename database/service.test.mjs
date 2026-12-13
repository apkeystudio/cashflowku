import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import DatabaseService from './service.ts';

class TestSQLiteDatabase {
    database = new DatabaseSync(':memory:');
    closeCount = 0;

    async execAsync(sql) {
        this.database.exec(sql);
    }

    async runAsync(sql, params = []) {
        const result = this.database.prepare(sql).run(...params);
        return {
            changes: Number(result.changes),
            lastInsertRowId: Number(result.lastInsertRowid),
        };
    }

    async getFirstAsync(sql, params = []) {
        return this.database.prepare(sql).get(...params) ?? null;
    }

    async getAllAsync(sql, params = []) {
        return this.database.prepare(sql).all(...params);
    }

    async withTransactionAsync(task) {
        this.database.exec('BEGIN');
        try {
            await task();
            this.database.exec('COMMIT');
        } catch (error) {
            this.database.exec('ROLLBACK');
            throw error;
        }
    }

    async closeAsync() {
        this.closeCount += 1;
    }
}

function createService() {
    const adapter = new TestSQLiteDatabase();
    let openCount = 0;
    const service = new DatabaseService(async () => {
        openCount += 1;
        return adapter;
    });

    return { service, adapter, getOpenCount: () => openCount };
}

globalThis.fetch = async () => {
    throw new Error('Network access should not be used by the local database service');
};

describe('DatabaseService', () => {
    it('initializes the local schema once and tolerates repeated opens', async () => {
        const { service, adapter, getOpenCount } = createService();

        await Promise.all([service.open(), service.open()]);
        await service.open();

        const tables = await adapter.getAllAsync(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        );
        assert.deepEqual(tables.map(({ name }) => name), [
            'budgets',
            'categories',
            'financing',
            'financing_payments',
            'investments',
            'savings',
            'savings_transactions',
            'shopping_items',
            'shopping_lists',
            'transactions',
        ]);
        assert.equal(
            (await adapter.getFirstAsync('SELECT COUNT(*) AS count FROM categories')).count,
            18,
        );
        assert.equal(getOpenCount(), 1);
    });

    it('closes the current connection and reopens it on the next operation', async () => {
        const { service, adapter, getOpenCount } = createService();
        await service.open();

        await service.close();
        assert.equal(adapter.closeCount, 1);

        await service.open();
        assert.equal(getOpenCount(), 2);
    });

    it('preserves existing SQLite transaction records while adding missing tables', async () => {
        const { service, adapter } = createService();
        adapter.database.exec(`
            CREATE TABLE categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                type TEXT NOT NULL,
                icon TEXT NOT NULL,
                color TEXT NOT NULL,
                createdAt TEXT
            );
            CREATE TABLE transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                type TEXT NOT NULL,
                amount REAL NOT NULL,
                categoryId INTEGER NOT NULL,
                categoryName TEXT NOT NULL,
                date TEXT NOT NULL,
                note TEXT,
                imageUri TEXT,
                createdAt TEXT,
                updatedAt TEXT
            );
            INSERT INTO categories (id, name, type, icon, color)
            VALUES (1, 'Makan lama', 'expense', 'Coffee', '#f59e0b');
            INSERT INTO transactions
                (id, type, amount, categoryId, categoryName, date, note)
            VALUES (42, 'expense', 25000, 1, 'Makan lama', '2025-03-02', 'Data lama');
        `);

        await service.open();

        const transactions = await service.getTransactions();
        assert.equal(transactions.length, 1);
        assert.equal(transactions[0].id, 42);
        assert.equal(transactions[0].note, 'Data lama');
        assert.ok(await adapter.getFirstAsync(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'financing_payments'",
        ));
    });

    it('stores, filters, updates, and deletes categories and transactions locally', async () => {
        const { service } = createService();
        await service.open();

        const categoryId = await service.addCategory('Makan', 'expense', 'Coffee', '#f59e0b');
        const categories = await service.getCategories('expense');
        assert.equal(categories.find(({ id }) => id === categoryId)?.name, 'Makan');

        const transactionId = await service.addTransaction({
            type: 'expense',
            amount: 12500,
            categoryId,
            categoryName: 'Makan',
            date: '2025-03-02',
            note: "Kopi O'Reilly",
        });
        const [transaction] = await service.getTransactions({
            categoryId,
            search: "O'Reilly",
            sortBy: 'date_desc',
        });
        assert.equal(transaction.id, transactionId);
        assert.equal(transaction.amount, 12500);
        assert.equal(transaction.note, "Kopi O'Reilly");

        await service.updateTransaction(transactionId, {
            type: 'expense',
            amount: 15000,
            categoryId,
            categoryName: 'Makan',
            date: '2025-03-03',
            note: 'Updated',
        });
        assert.equal((await service.getTransactions())[0].amount, 15000);

        await service.deleteTransaction(transactionId);
        assert.deepEqual(await service.getTransactions(), []);
    });


    it('calculates monthly totals and period-over-period insight from local transactions', async () => {
        const { service } = createService();
        await service.open();
        const foodId = await service.addCategory('Makan', 'expense', 'Coffee', '#f59e0b');
        const incomeId = await service.addCategory('Gaji', 'income', 'Briefcase', '#3b82f6');
        const add = (data) => service.addTransaction(data);

        await add({
            type: 'income',
            amount: 5000,
            categoryId: incomeId,
            categoryName: 'Gaji',
            date: '2025-03-01',
        });
        await add({
            type: 'expense',
            amount: 600,
            categoryId: foodId,
            categoryName: 'Makan',
            date: '2025-03-02',
        });
        await add({
            type: 'expense',
            amount: 400,
            categoryId: foodId,
            categoryName: 'Makan',
            date: '2025-03-03',
        });
        await add({
            type: 'expense',
            amount: 800,
            categoryId: foodId,
            categoryName: 'Makan',
            date: '2025-02-10',
        });

        assert.deepEqual(await service.getMonthlySummary(3, 2025), {
            income: 5000,
            expense: 1000,
            balance: 4000,
            transactionCount: 3,
            insightText: 'Pengeluaran bulan ini naik 25% dari bulan lalu, terbesar di kategori Makan.',
        });
    });

    it('saves category budgets locally and reports current-period spending', async () => {
        const { service } = createService();
        await service.open();
        const categoryId = await service.addCategory('Kebutuhan', 'expense', 'ShoppingBag', '#f43f5e');
        await service.saveBudget('Kebutuhan', 1000000, 3, 2025);
        await service.addTransaction({
            type: 'expense',
            amount: 125000,
            categoryId,
            categoryName: 'Kebutuhan',
            date: '2025-03-08',
        });

        let [budget] = await service.getBudgets(3, 2025);
        assert.equal(budget.amount, 1000000);
        assert.equal(budget.spent, 125000);

        await service.saveBudget('Kebutuhan', 1500000, 3, 2025);
        const budgets = await service.getBudgets(3, 2025);
        assert.equal(budgets.length, 1);
        assert.equal(budgets[0].amount, 1500000);

        await service.deleteBudget(budget.id);
        assert.deepEqual(await service.getBudgets(3, 2025), []);
    });

    it('records a debt payment atomically and reduces the remaining balance', async () => {
        const { service } = createService();
        await service.open();
        const incomeId = await service.addCategory('Gaji', 'income', 'Briefcase', '#3b82f6');
        const expenseId = await service.addCategory('Lainnya', 'expense', 'Wallet', '#64748b');
        const financingId = await service.addFinancing({
            name: 'Pinjaman', type: 'debt', totalAmount: 500, paymentType: 'one_time',
            startDate: '2025-03-01', creditor: 'Teman', categoryId: incomeId,
            categoryName: 'Gaji', createTransaction: true,
        });

        await service.recordFinancingPayment(financingId, 125, '2025-03-10', 'Cicilan', expenseId, 'Lainnya');

        const [financing] = await service.getFinancing('debt');
        assert.equal(financing.paidAmount, 125);
        assert.equal(financing.remainingAmount, 375);
        const [payment] = await service.getFinancingPayments(financingId);
        assert.equal(payment.amount, 125);
        const [transaction] = await service.getTransactions({ startDate: '2025-03-10', endDate: '2025-03-10' });
        assert.equal(transaction.type, 'expense');
        assert.equal(transaction.amount, 125);
        assert.equal(transaction.categoryId, expenseId);

        await service.recordFinancingPayment(financingId, 375, '2025-03-20', '', expenseId, 'Lainnya');
        const [completed] = await service.getFinancing('debt');
        assert.equal(completed.remainingAmount, 0);
        assert.equal(completed.status, 'completed');
        assert.equal((await service.getFinancingPayments(financingId)).length, 2);
    });

    it('rejects financing payments larger than the outstanding balance without writing records', async () => {
        const { service } = createService();
        await service.open();
        const expenseId = await service.addCategory('Lainnya', 'expense', 'Wallet', '#64748b');
        const financingId = await service.addFinancing({
            name: 'Pinjaman', type: 'debt', totalAmount: 100, paymentType: 'one_time',
            startDate: '2025-03-01', creditor: 'Teman',
        });

        await assert.rejects(
            service.recordFinancingPayment(financingId, 101, '2025-03-10', '', expenseId, 'Lainnya'),
            /melebihi sisa tagihan/,
        );
        assert.equal((await service.getFinancing('debt'))[0].remainingAmount, 100);
        assert.deepEqual(await service.getFinancingPayments(financingId), []);
        assert.equal((await service.getTransactions()).length, 0);
    });

    it('updates an investment value from its manually entered current price', async () => {
        const { service } = createService();
        await service.open();
        const investmentId = await service.addInvestment({
            name: 'Reksa Dana', type: 'reksadana', buyPrice: 100, quantity: 4, buyDate: '2025-03-01',
        });

        await service.updateInvestmentPrice(investmentId, 125);

        const [investment] = await service.getInvestments();
        assert.equal(investment.currentPrice, 125);
        assert.equal(investment.totalValue, 500);
        assert.equal(investment.profitLoss, 100);
        assert.equal(investment.profitLossPercent, 25);
    });

    it('keeps savings, investment, financing, and shopping operations local and consistent', async () => {
        const { service } = createService();
        await service.open();
        const expenseId = await service.addCategory('Belanja', 'expense', 'ShoppingBag', '#f43f5e');
        const incomeId = await service.addCategory('Gaji', 'income', 'Briefcase', '#3b82f6');

        const savingsId = await service.addSavings({ name: 'Dana darurat', targetAmount: 100 });
        await service.depositSavings(savingsId, 100, 'Setoran awal');
        const [savings] = await service.getSavings();
        assert.equal(savings.currentAmount, 100);
        assert.equal(savings.isCompleted, true);

        const financingId = await service.addFinancing({
            name: 'Pinjaman',
            type: 'debt',
            totalAmount: 500,
            paymentType: 'one_time',
            startDate: '2025-03-01',
            creditor: 'Teman',
            createTransaction: true,
            categoryId: incomeId,
            categoryName: 'Gaji',
        });
        assert.equal((await service.getFinancing('debt'))[0].id, financingId);

        const investmentId = await service.addInvestment({
            name: 'Reksa Dana',
            type: 'reksadana',
            buyPrice: 20,
            quantity: 10,
            buyDate: '2025-03-01',
            createTransaction: true,
            categoryId: expenseId,
            categoryName: 'Belanja',
        });
        await service.sellInvestment(investmentId, {
            sellPrice: 25,
            quantity: 4,
            date: '2025-03-10',
            createTransaction: true,
            categoryId: incomeId,
            categoryName: 'Gaji',
        });
        const [investment] = await service.getInvestments();
        assert.equal(investment.quantity, 6);
        assert.equal(investment.totalValue, 150);

        const listId = await service.createShoppingList('Belanja mingguan', 100);
        const itemId = await service.addShoppingItem(listId, {
            name: 'Buah',
            priority: 'necessary',
            quantity: 2,
        });
        await service.updateShoppingItem(itemId, {
            description: 'Buah segar',
            unit: 'kg',
            note: 'Pilih yang matang',
        });
        await service.updateShoppingItem(itemId, { name: 'Apel' });
        await service.updateShoppingItemStatus(itemId, 'bought', 15);
        const [shoppingList] = await service.getShoppingLists();
        assert.equal(shoppingList.itemCount, 1);
        assert.equal(shoppingList.boughtCount, 1);
        await service.finalizeShoppingList(listId, true, expenseId, 'Belanja');

        const details = await service.getShoppingListDetails(listId);
        assert.equal(details.list.status, 'completed');
        assert.equal(details.list.totalAmount, 30);
        assert.equal(details.items[0].status, 'bought');
        assert.equal(details.items[0].name, 'Apel');
        assert.equal(details.items[0].description, 'Buah segar');
        assert.equal(details.items[0].unit, 'kg');
        assert.equal(details.items[0].note, 'Pilih yang matang');

        const health = await service.getFinancialHealth();
        assert.equal(health.totalSavings, 100);
        assert.equal(health.totalInvestments, 150);
        assert.equal(health.totalDebts, 500);
        assert.equal(health.netWorth, -250);
        assert.equal((await service.getTransactions()).length, 4);

        await service.deleteSavings(savingsId);
        await service.deleteShoppingList(listId);
        assert.deepEqual(await service.getShoppingListDetails(listId), null);
    });
});
