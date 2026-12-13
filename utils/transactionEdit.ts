export type TransactionEditSource = {
    id: number;
    type: 'income' | 'expense';
    amount: number;
    categoryId: number;
    categoryName: string;
    date: string;
    note?: string | null;
    imageUri?: string | null;
    label?: string | null;
};

export function buildTransactionEditParams(transaction: TransactionEditSource) {
    return {
        editId: String(transaction.id),
        editType: transaction.type,
        editAmount: String(transaction.amount),
        editCategoryId: String(transaction.categoryId),
        editCategoryName: transaction.categoryName,
        editDate: transaction.date,
        editNote: transaction.note ?? '',
        editImageUri: transaction.imageUri ?? '',
        editLabel: transaction.label ?? '',
    };
}

