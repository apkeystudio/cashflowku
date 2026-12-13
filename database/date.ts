export const toLocalDateString = (date: Date): string => (
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

export const fromLocalDateString = (date: string): Date => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match) {
        return new Date(date);
    }

    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

export const toDateInputValue = (value: string | Date): string => {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return value;
    }
    return toLocalDateString(typeof value === 'string' ? new Date(value) : value);
};

export const addDaysToDateString = (date: string, days: number): string => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match || !Number.isInteger(days)) throw new Error('Tanggal tidak valid.');
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const validation = new Date(Date.UTC(year, month - 1, day));
    if (month < 1 || month > 12 || validation.getUTCFullYear() !== year ||
        validation.getUTCMonth() !== month - 1 || validation.getUTCDate() !== day) {
        throw new Error('Tanggal tidak valid.');
    }
    const value = new Date(Date.UTC(year, month - 1, day + days));
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
};
