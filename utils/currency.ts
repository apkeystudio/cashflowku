/**
 * Helper utilities for formatting currency inputs.
 */

export const formatRupiahInput = (value: string | number): string => {
    if (value === undefined || value === null) return '';
    const stringValue = typeof value === 'number' ? value.toString() : value;
    const numericValue = stringValue.replace(/\D/g, '');

    if (!numericValue) return '';

    return new Intl.NumberFormat('id-ID', {
        maximumFractionDigits: 0,
    }).format(parseInt(numericValue, 10));
};

export const parseRupiahInput = (value: string | number): number => {
    if (value === undefined || value === null) return 0;
    const stringValue = typeof value === 'number' ? value.toString() : value;
    const numericValue = stringValue.replace(/\D/g, '');

    return numericValue ? parseInt(numericValue, 10) : 0;
};

export const formatRupiah = (value: number): string => new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
}).format(Math.abs(value));
