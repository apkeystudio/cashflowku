type CategoryType = 'income' | 'expense';

const categoryKeywords: Record<CategoryType, { category: string; keywords: string[] }[]> = {
    income: [
        { category: 'Gaji', keywords: ['gaji', 'salary'] },
        { category: 'Bonus', keywords: ['bonus', 'thr'] },
        { category: 'Freelance', keywords: ['freelance', 'project'] },
        { category: 'Investasi', keywords: ['dividen', 'capital gain'] },
    ],
    expense: [
        { category: 'Belanja', keywords: ['indomaret', 'alfamart', 'superindo', 'familymart', 'supermarket', 'hypermat', 'transmart', 'lottemart', 'tokopedia', 'shopee', 'lazada', 'blibli', 'tiktok shop'] },
        { category: 'Tagihan', keywords: ['listrik', 'pln', 'token', 'pdam', 'wifi', 'internet', 'indihome', 'biznet'] },
        { category: 'Makanan', keywords: ['gofood', 'grabfood', 'shopeefood', 'mcd', 'kfc', 'starbucks', 'kopi', 'makan', 'sarapan', 'warteg'] },
        { category: 'Transportasi', keywords: ['bensin', 'pertamax', 'pertalite', 'shell', 'grab', 'gojek', 'maxim', 'parkir', 'tol', 'krl', 'mrt', 'transjakarta'] },
        { category: 'Hiburan', keywords: ['netflix', 'spotify', 'youtube', 'bioskop', 'cgv', 'xxi', 'game', 'steam', 'disney+', 'vidio'] },
        { category: 'Kesehatan', keywords: ['obat', 'dokter', 'apotek', 'klinik', 'vitamin'] },
    ],
};

export function inferCategoryName(description: string, type: CategoryType): string | null {
    const normalized = description.toLocaleLowerCase('id-ID');
    const match = categoryKeywords[type].find(({ keywords }) =>
        keywords.some((keyword) => {
            const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}([^\\p{L}\\p{N}]|$)`, 'iu').test(normalized);
        }),
    );

    return match?.category ?? null;
}
