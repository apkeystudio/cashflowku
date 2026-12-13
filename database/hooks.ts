/**
 * Custom Hooks untuk Database Operations (SQLite)
 */

import { useCallback, useEffect, useState } from 'react';
import { Budget, Category, db, Financing, Investment, RecurringTransaction, RecurringTransactionInput, Savings, ShoppingItem, ShoppingList, Transaction } from './service';
import * as apiService from './service';
import { fromLocalDateString, toLocalDateString } from './date';
import { canSendBudgetAlerts, notifyBudgetAlertIfEnabled } from '@/utils/budgetAlerts';
import { SplitShareInput } from '@/utils/split';

// ==================== CATEGORIES HOOK ====================

export const useCategories = (type?: 'income' | 'expense') => {
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchCategories = useCallback(async () => {
        try {
            setLoading(true);
            const results = await db.getCategories(type);
            setCategories(results);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat kategori');
        } finally {
            setLoading(false);
        }
    }, [type]);

    useEffect(() => {
        fetchCategories();
    }, [fetchCategories]);

    const addCategory = useCallback(async (name: string, categoryType: 'income' | 'expense', icon: string, color: string) => {
        try {
            await db.addCategory(name, categoryType, icon, color);
            await fetchCategories();
            return { success: true as const };
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Gagal menambah kategori';
            setError(message);
            return { success: false as const, message };
        }
    }, [fetchCategories]);

    const deleteCategory = useCallback(async (id: number) => {
        try {
            await db.deleteCategory(id);
            await fetchCategories();
            return { success: true as const };
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Gagal menghapus kategori';
            setError(message);
            return { success: false as const, message };
        }
    }, [fetchCategories]);

    return { categories, loading, error, refetch: fetchCategories, addCategory, deleteCategory };
};

// ==================== TRANSACTIONS HOOK ====================

export const useTransactions = (filters?: {
    type?: 'income' | 'expense';
    startDate?: Date;
    endDate?: Date;
    categoryId?: number;
    search?: string;
    label?: string;
    minAmount?: number;
    maxAmount?: number;
    sortBy?: string;
}) => {
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchTransactions = useCallback(async () => {
        try {
            setLoading(true);
            const dbFilters = filters ? {
                type: filters.type,
                startDate: filters.startDate ? toLocalDateString(filters.startDate) : undefined,
                endDate: filters.endDate ? toLocalDateString(filters.endDate) : undefined,
                categoryId: filters.categoryId,
                search: filters.search,
                label: filters.label,
                minAmount: filters.minAmount,
                maxAmount: filters.maxAmount,
                sortBy: filters.sortBy,
            } : undefined;
            const results = await db.getTransactions(dbFilters);
            setTransactions(results);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat transaksi');
        } finally {
            setLoading(false);
        }
    }, [filters?.type, filters?.startDate?.getTime(), filters?.endDate?.getTime(), filters?.categoryId, filters?.search, filters?.label, filters?.minAmount, filters?.maxAmount, filters?.sortBy]);

    useEffect(() => {
        fetchTransactions();
    }, [fetchTransactions]);

    const addTransaction = useCallback(async (data: {
        type: 'income' | 'expense';
        amount: number;
        categoryId: number;
        categoryName: string;
        date: Date;
        note?: string;
        imageUri?: string;
        label?: string;
    }) => {
        try {
            await db.addTransaction({
                ...data,
                date: toLocalDateString(data.date),
            });
            if (data.type === 'expense') {
                try {
                    if (await canSendBudgetAlerts()) {
                        const plan = await db.checkBudgetThresholds({
                            type: data.type,
                            amount: data.amount,
                            categoryId: data.categoryId,
                            categoryName: data.categoryName,
                            date: toLocalDateString(data.date),
                        });
                        if (plan) await notifyBudgetAlertIfEnabled(plan);
                    }
                } catch {
                    // Alert processing must not turn a successful transaction save into a failure.
                }
            }
            await fetchTransactions();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menambah transaksi');
            return false;
        }
    }, [fetchTransactions]);

    const deleteTransaction = useCallback(async (id: number) => {
        try {
            const financingIds = await db.deleteTransaction(id);
            await fetchTransactions();
            return { success: true, financingIds };
        } catch (err) {
            const error = err instanceof Error ? err.message : 'Gagal menghapus transaksi';
            setError(error);
            return { success: false, error };
        }
    }, [fetchTransactions]);

    const getSplitReceivables = useCallback((id: number) => db.getSplitReceivables(id), []);
    const cancelSplitReceivables = useCallback((id: number) => db.cancelSplitReceivables(id), []);
    const addTransactionWithSplits = useCallback(async (
        data: { type: 'expense'; amount: number; categoryId: number; categoryName: string; date: Date; note?: string; imageUri?: string; label?: string },
        splits: SplitShareInput[],
        dueDate?: string,
    ) => {
        try {
            const result = await db.addTransactionWithSplits({ ...data, date: toLocalDateString(data.date) }, splits, dueDate);
            try {
                if (await canSendBudgetAlerts()) {
                    const plan = await db.checkBudgetThresholds({
                        type: 'expense', amount: data.amount, categoryId: data.categoryId,
                        categoryName: data.categoryName, date: toLocalDateString(data.date),
                    });
                    if (plan) await notifyBudgetAlertIfEnabled(plan);
                }
            } catch {
                // Notification failure does not undo the split or transaction.
            }
            await fetchTransactions();
            return result;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menyimpan split bill.');
            return null;
        }
    }, [fetchTransactions]);

    const updateTransaction = useCallback(async (id: number, data: {
        type: 'income' | 'expense';
        amount: number;
        categoryId: number;
        categoryName: string;
        date: Date;
        note?: string;
        imageUri?: string;
        label?: string;
    }) => {
        try {
            await db.updateTransaction(id, {
                ...data,
                date: toLocalDateString(data.date),
            });
            if (data.type === 'expense') {
                try {
                    if (await canSendBudgetAlerts()) {
                        const plan = await db.checkBudgetThresholds({
                            type: data.type,
                            amount: data.amount,
                            categoryId: data.categoryId,
                            categoryName: data.categoryName,
                            date: toLocalDateString(data.date),
                        });
                        if (plan) await notifyBudgetAlertIfEnabled(plan);
                    }
                } catch {
                    // Alert processing must not turn a successful transaction save into a failure.
                }
            }
            await fetchTransactions();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal mengupdate transaksi');
            return false;
        }
    }, [fetchTransactions]);

    // Transform date strings to Date objects for components
    const transformedTransactions = transactions.map(t => ({
        ...t,
        date: fromLocalDateString(t.date),
    }));

    return {
        transactions: transformedTransactions,
        loading,
        error,
        refetch: fetchTransactions,
        addTransaction,
        addTransactionWithSplits,
        getSplitReceivables,
        cancelSplitReceivables,
        deleteTransaction,
        updateTransaction
    };
};

// ==================== SAVINGS HOOK ====================

export const useSavings = () => {
    const [savings, setSavings] = useState<Savings[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchSavings = useCallback(async () => {
        try {
            setLoading(true);
            const results = await db.getSavings();
            setSavings(results);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat tabungan');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSavings();
    }, [fetchSavings]);

    const addSavings = useCallback(async (data: {
        name: string;
        targetAmount: number;
        targetDate?: Date;
        note?: string;
        icon?: string;
        color?: string;
    }) => {
        try {
            await db.addSavings({
                ...data,
                targetDate: data.targetDate ? toLocalDateString(data.targetDate) : undefined,
            });
            await fetchSavings();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menambah tabungan');
            return false;
        }
    }, [fetchSavings]);

    const deposit = useCallback(async (savingsId: number, amount: number, note?: string) => {
        try {
            await db.depositSavings(savingsId, amount, note);
            await fetchSavings();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal setor tabungan');
            return false;
        }
    }, [fetchSavings]);

    const deleteSavings = useCallback(async (id: number) => {
        try {
            await db.deleteSavings(id);
            await fetchSavings();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus tabungan');
            return false;
        }
    }, [fetchSavings]);

    return { savings, loading, error, refetch: fetchSavings, addSavings, deposit, deleteSavings };
};

// ==================== INVESTMENTS HOOK ====================

export const useInvestments = () => {
    const [investments, setInvestments] = useState<Investment[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchInvestments = useCallback(async () => {
        try {
            setLoading(true);
            const results = await db.getInvestments();
            setInvestments(results);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat investasi');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchInvestments();
    }, [fetchInvestments]);

    const addInvestment = useCallback(async (data: {
        name: string;
        type: string;
        symbol?: string;
        buyPrice: number;
        quantity: number;
        buyDate: string; // Changed from Date to string to match service
        note?: string;
        createTransaction?: boolean;
        categoryId?: number;
        categoryName?: string;
    }) => {
        try {
            await db.addInvestment(data);
            await fetchInvestments();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menambah investasi');
            return false;
        }
    }, [fetchInvestments]);

    const sellInvestment = useCallback(async (id: number, data: {
        sellPrice: number;
        quantity: number;
        date: string;
        createTransaction?: boolean;
        categoryId?: number;
        categoryName?: string;
    }) => {
        try {
            await db.sellInvestment(id, data);
            await fetchInvestments();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menjual investasi');
            return false;
        }
    }, [fetchInvestments]);

    const updateInvestmentPrice = useCallback(async (id: number, currentPrice: number) => {
        try {
            await db.updateInvestmentPrice(id, currentPrice);
            await fetchInvestments();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memperbarui harga investasi');
            return false;
        }
    }, [fetchInvestments]);

    const deleteInvestment = useCallback(async (id: number) => {
        try {
            await db.deleteInvestment(id);
            await fetchInvestments();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus investasi');
            return false;
        }
    }, [fetchInvestments]);

    return { investments, loading, error, refetch: fetchInvestments, addInvestment, sellInvestment, updateInvestmentPrice, deleteInvestment };
};

// ==================== FINANCING HOOK ====================

export const useFinancing = (type?: 'debt' | 'receivable') => {
    const [financing, setFinancing] = useState<Financing[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchFinancing = useCallback(async () => {
        try {
            setLoading(true);
            const results = await db.getFinancing(type);
            setFinancing(results);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat pembiayaan');
        } finally {
            setLoading(false);
        }
    }, [type]);

    useEffect(() => {
        fetchFinancing();
    }, [fetchFinancing]);

    const addFinancing = useCallback(async (data: {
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
    }): Promise<number | null> => {
        try {
            const id = await db.addFinancing(data);
            await fetchFinancing();
            return id;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menambah pembiayaan');
            return null;
        }
    }, [fetchFinancing]);

    const recordPayment = useCallback(async (
        financingId: number,
        amount: number,
        date: string,
        note: string,
        categoryId: number,
        categoryName: string,
    ) => {
        try {
            await db.recordFinancingPayment(financingId, amount, date, note, categoryId, categoryName);
            await fetchFinancing();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran');
            return false;
        }
    }, [fetchFinancing]);

    const deleteFinancing = useCallback(async (id: number) => {
        try {
            await db.deleteFinancing(id);
            await fetchFinancing();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus pembiayaan');
            return false;
        }
    }, [fetchFinancing]);

    return { financing, loading, error, refetch: fetchFinancing, addFinancing, recordPayment, deleteFinancing };
};

// ==================== ANALYTICS HOOK ====================

export const useAnalytics = () => {
    const getForecast = useCallback(async (month: number, year: number) => {
        try {
            return await db.getForecast(month, year);
        } catch (err) {
            console.error('Error getting balance forecast:', err);
            return null;
        }
    }, []);

    const getMonthlySummary = useCallback(async (month: number, year: number) => {
        try {
            return await db.getMonthlySummary(month, year);
        } catch (err) {
            console.error('Error getting monthly summary:', err);
    return {
        getForecast,
                income: 0,
                expense: 0,
                balance: 0,
                transactionCount: 0,
                insightText: 'Belum ada cukup data untuk membandingkan.',
            };
        }
    }, []);

    const getYearlySummary = useCallback(async (year: number) => {
        try {
            return await db.getYearlySummary(year);
        } catch (err) {
            console.error('Error getting yearly summary:', err);
            return [];
        }
    }, []);

    const getCategorySpending = useCallback(async (month: number, year: number) => {
        try {
            return await db.getCategorySpending(month, year);
        } catch (err) {
            console.error('Error getting category spending:', err);
            return [];
        }
    }, []);

    const getFinancialHealth = useCallback(async () => {
        try {
            return await db.getFinancialHealth();
        } catch (err) {
            console.error('Error getting financial health:', err);
            return {
                totalAssets: 0,
                totalLiabilities: 0,
                netWorth: 0,
                totalSavings: 0,
                totalInvestments: 0,
                totalDebts: 0,
                totalReceivables: 0,
            };
        }
    }, []);

    const getAvailableYears = useCallback(async () => {
        try {
            return await db.getAvailableYears();
        } catch (err) {
            console.error('Error getting available years:', err);
            return [new Date().getFullYear()];
        }
    }, []);

    const getCumulativeBalanceBeforeMonth = useCallback(async (month: number, year: number) => {
        try {
            return await db.getCumulativeBalanceBeforeMonth(month, year);
        } catch (err) {
            console.error('Error getting cumulative balance:', err);
            return 0;
        }
    }, []);

    return { getForecast, getMonthlySummary, getYearlySummary, getCategorySpending, getFinancialHealth, getAvailableYears, getCumulativeBalanceBeforeMonth };
};

// ==================== SHOPPING LIST HOOK ====================

export const useShoppingLists = () => {
    const [lists, setLists] = useState<(ShoppingList & { itemCount: number, boughtCount: number })[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchLists = useCallback(async () => {
        try {
            setLoading(true);
            const data = await db.getShoppingLists();
            setLists(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat daftar belanja');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchLists();
    }, [fetchLists]);

    const addList = useCallback(async (name: string, budget: number = 0) => {
        try {
            return await db.createShoppingList(name, budget);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal membuat daftar');
            return null;
        } finally {
            fetchLists();
        }
    }, [fetchLists]);

    const deleteList = useCallback(async (id: number) => {
        try {
            await db.deleteShoppingList(id);
            fetchLists();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus daftar');
        }
    }, [fetchLists]);

    return { lists, loading, error, refetch: fetchLists, addList, deleteList };
};

export const useShoppingListDetails = (listId: number | null) => {
    const [details, setDetails] = useState<{ list: ShoppingList, items: ShoppingItem[] } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchDetails = useCallback(async () => {
        if (!listId) {
            setDetails(null);
            return;
        }
        try {
            setLoading(true);
            const data = await db.getShoppingListDetails(listId);
            setDetails(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat detail belanja');
        } finally {
            setLoading(false);
        }
    }, [listId]);

    useEffect(() => {
        fetchDetails();
    }, [fetchDetails]);

    const addItem = useCallback(async (data: {
        name: string;
        priority: 'urgent' | 'necessary' | 'optional';
        estimatedPrice?: number;
        quantity?: number;
        unit?: string;
        note?: string;
    }) => {
        if (!listId) return;
        await db.addShoppingItem(listId, data);
        fetchDetails();
    }, [listId, fetchDetails]);

    const updateItemStatus = useCallback(async (itemId: number, status: ShoppingItem['status'], actualPrice?: number) => {
        await db.updateShoppingItemStatus(itemId, status, actualPrice);
        fetchDetails();
    }, [fetchDetails]);

    const updateItem = useCallback(async (itemId: number, data: Partial<ShoppingItem>) => {
        await db.updateShoppingItem(itemId, data);
        fetchDetails();
    }, [fetchDetails]);

    const deleteItem = useCallback(async (itemId: number) => {
        await db.deleteShoppingItem(itemId);
        fetchDetails();
    }, [fetchDetails]);

    const finalizeList = useCallback(async (createTransaction: boolean, categoryId?: number, categoryName?: string) => {
        if (!listId) return;
        await db.finalizeShoppingList(listId, createTransaction, categoryId, categoryName);
        fetchDetails();
    }, [listId, fetchDetails]);

    return { details, loading, error, refetch: fetchDetails, addItem, updateItemStatus, updateItem, deleteItem, finalizeList };
};

// ==================== BUDGETS HOOK ====================

export const useBudgets = (month: number, year: number) => {
    const [budgets, setBudgets] = useState<Budget[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchBudgets = useCallback(async () => {
        try {
            setLoading(true);
            const results = await apiService.getBudgets(month, year);
            setBudgets(results);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat anggaran');
        } finally {
            setLoading(false);
        }
    }, [month, year]);

    useEffect(() => {
        fetchBudgets();
    }, [fetchBudgets]);

    const saveBudget = useCallback(async (categoryName: string, amount: number) => {
        try {
            await apiService.saveBudget(categoryName, amount, month, year);
            await fetchBudgets();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menyimpan anggaran');
            return false;
        }
    }, [fetchBudgets, month, year]);

    const deleteBudget = useCallback(async (id: number) => {
        try {
            await apiService.deleteBudget(id);
            await fetchBudgets();
            return true;
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus anggaran');
            return false;
        }
    }, [fetchBudgets]);

    return { budgets, loading, error, refetch: fetchBudgets, saveBudget, deleteBudget };
};

export const useRecurringTransactions = () => {
    const [recurring, setRecurring] = useState<RecurringTransaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const refetch = useCallback(async () => {
        try {
            setLoading(true);
            setRecurring(await db.getRecurringTransactions());
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat transaksi berulang.');
        } finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => { refetch(); }, [refetch]);

    const addRecurring = useCallback(async (data: RecurringTransactionInput) => {
        try { await db.addRecurringTransaction(data); await refetch(); return true; }
        catch (err) { setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi berulang.'); return false; }
    }, [refetch]);
    const updateRecurring = useCallback(async (id: number, data: RecurringTransactionInput) => {
        try { await db.updateRecurringTransaction(id, data); await refetch(); return true; }
        catch (err) { setError(err instanceof Error ? err.message : 'Gagal memperbarui transaksi berulang.'); return false; }
    }, [refetch]);
    const setActive = useCallback(async (id: number, active: boolean) => {
        try { await db.setRecurringTransactionActive(id, active); await refetch(); return true; }
        catch (err) { setError(err instanceof Error ? err.message : 'Gagal mengubah status transaksi berulang.'); return false; }
    }, [refetch]);
    const removeRecurring = useCallback(async (id: number) => {
        try { await db.deleteRecurringTransaction(id); await refetch(); return true; }
        catch (err) { setError(err instanceof Error ? err.message : 'Gagal menghapus transaksi berulang.'); return false; }
    }, [refetch]);
    return { recurring, loading, error, refetch, addRecurring, updateRecurring, setActive, removeRecurring };
};
