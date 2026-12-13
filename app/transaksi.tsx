import { useTransactions, useCategories } from '@/database';
import { formatRupiah } from '@/utils/currency';
import { buildTransactionEditParams } from '@/utils/transactionEdit';
import { fromLocalDateString, toDateInputValue, toLocalDateString } from '@/database/date';
import { DatePreset, resolveDateRange } from '@/utils/dateRange';
import { db } from '@/database/service';
import { useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { ArrowLeft, ArrowDown, ArrowUp, Calendar, Filter, Search, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const categoryEmojiMap: Record<string, string> = {
    'Gaji': '💼', 'Bonus': '🎁', 'Investasi': '📈', 'Lainnya': '📌',
    'Makanan': '🍔', 'Transportasi': '🚗', 'Belanja': '🛍️', 'Tagihan': '⚡',
    'Hiburan': '🎮', 'Kesehatan': '❤️', 'Pendidikan': '🎓', 'Donasi': '💝',
};

export default function RiwayatTransaksiScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();

    const [searchKeyword, setSearchKeyword] = useState('');
    const [debouncedKeyword, setDebouncedKeyword] = useState('');
    const [selectedType, setSelectedType] = useState<'all' | 'income' | 'expense'>('all');
    const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
    const [showFilters, setShowFilters] = useState(false);
    const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
    const [labels, setLabels] = useState<{ label: string; count: number; total: number }[]>([]);
    const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
    const [datePreset, setDatePreset] = useState<DatePreset>('all');
    const [customStart, setCustomStart] = useState('');
    const [customEnd, setCustomEnd] = useState('');
    const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | null>(null);
    const [minAmount, setMinAmount] = useState('');
    const [maxAmount, setMaxAmount] = useState('');
    const { categories } = useCategories(selectedType === 'all' ? undefined : selectedType);

    React.useEffect(() => {
        db.getTransactionLabels().then(setLabels).catch(() => setLabels([]));
    }, []);

    // Debounce search input
    React.useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedKeyword(searchKeyword);
        }, 500);
        return () => clearTimeout(timer);
    }, [searchKeyword]);

    const { transactions, loading } = useTransactions({
        type: selectedType === 'all' ? undefined : selectedType,
        search: debouncedKeyword || undefined,
        label: selectedLabel ?? undefined,
        categoryId: selectedCategoryId ?? undefined,
        startDate: customStart ? fromLocalDateString(customStart) : resolveDateRange(datePreset).startDate,
        endDate: customEnd ? fromLocalDateString(customEnd) : resolveDateRange(datePreset).endDate,
        minAmount: minAmount ? parseInt(minAmount, 10) : undefined,
        maxAmount: maxAmount ? parseInt(maxAmount, 10) : undefined,
        sortBy: sortBy,
    });

    const hasActiveFilters = selectedType !== 'all' || selectedLabel !== null || selectedCategoryId !== null ||
        datePreset !== 'all' || !!customStart || !!customEnd || !!minAmount || !!maxAmount;

    const resetFilters = () => {
        setSelectedType('all');
        setSelectedLabel(null);
        setSelectedCategoryId(null);
        setDatePreset('all');
        setCustomStart('');
        setCustomEnd('');
        setMinAmount('');
        setMaxAmount('');
        setSortBy('date_desc');
    };

    const chooseDate = (target: 'start' | 'end', date: Date) => {
        const value = toDateInputValue(date);
        if (target === 'start') setCustomStart(value);
        else setCustomEnd(value);
        setDatePreset('all');
        setPickerTarget(null);
    };

    const getEmoji = (name: string) => categoryEmojiMap[name] || '📌';

    const handleTransactionPress = (t: any) => {
        router.push({
            pathname: '/add_new',
            params: buildTransactionEditParams({ ...t, date: toLocalDateString(t.date) })
        });
    };

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 24 : 0) }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Riwayat Transaksi</Text>
                <TouchableOpacity onPress={() => setShowFilters(!showFilters)} style={styles.filterButton}>
                    <Filter size={20} color={showFilters ? "#3B82F6" : "#64748B"} />
                </TouchableOpacity>
            </View>

            {/* Search Bar */}
            <View style={styles.searchContainer}>
                <View style={styles.searchInputWrapper}>
                    <Search size={20} color="#94A3B8" />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Cari transaksi, catatan, kategori, label..."
                        value={searchKeyword}
                        onChangeText={setSearchKeyword}
                        returnKeyType="search"
                    />
                    {searchKeyword.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchKeyword('')}>
                            <X size={20} color="#94A3B8" />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* Filters */}
            {showFilters && (
                <View style={styles.filtersWrapper}>
                    <Text style={styles.filterLabel}>Jenis Transaksi</Text>
                    <View style={styles.typeFilters}>
                        {(['all', 'income', 'expense'] as const).map(type => (
                            <TouchableOpacity
                                key={type}
                                style={[styles.typeChip, selectedType === type && styles.typeChipActive]}
                                onPress={() => {
                                    setSelectedType(type);
                                    setSelectedCategoryId(null);
                                }}
                            >
                                <Text style={[styles.typeChipText, selectedType === type && styles.typeChipTextActive]}>
                                    {type === 'all' ? 'Semua' : type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <Text style={styles.filterLabel}>Kategori</Text>
                    <View style={styles.sortFilters}>
                        <TouchableOpacity
                            style={[styles.typeChip, selectedCategoryId === null && styles.typeChipActive]}
                            onPress={() => setSelectedCategoryId(null)}
                        >
                            <Text style={[styles.typeChipText, selectedCategoryId === null && styles.typeChipTextActive]}>Semua kategori</Text>
                        </TouchableOpacity>
                        {categories.map((category) => (
                            <TouchableOpacity
                                key={category.id}
                                style={[styles.typeChip, selectedCategoryId === category.id && styles.typeChipActive]}
                                onPress={() => setSelectedCategoryId(selectedCategoryId === category.id ? null : category.id)}
                            >
                                <Text style={[styles.typeChipText, selectedCategoryId === category.id && styles.typeChipTextActive]}>
                                    {category.name}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <Text style={styles.filterLabel}>Tanggal</Text>
                    <View style={styles.sortFilters}>
                        {([['all', 'Semua'], ['month', 'Bulan ini'], ['30d', '30 hari'], ['7d', '7 hari']] as const).map(([value, text]) => (
                            <TouchableOpacity
                                key={value}
                                style={[styles.typeChip, datePreset === value && !customStart && !customEnd && styles.typeChipActive]}
                                onPress={() => {
                                    setDatePreset(value);
                                    setCustomStart('');
                                    setCustomEnd('');
                                }}
                            >
                                <Text style={[styles.typeChipText, datePreset === value && !customStart && !customEnd && styles.typeChipTextActive]}>{text}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                    <View style={styles.customDateRow}>
                        <TouchableOpacity style={styles.customDateButton} onPress={() => setPickerTarget('start')}>
                            <Text style={styles.customDateText}>{customStart || 'Dari tanggal'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.customDateButton} onPress={() => setPickerTarget('end')}>
                            <Text style={styles.customDateText}>{customEnd || 'Sampai tanggal'}</Text>
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.filterLabel}>Nominal (Rp)</Text>
                    <View style={styles.customDateRow}>
                        <TextInput
                            style={styles.amountFilterInput}
                            value={minAmount}
                            onChangeText={(text) => setMinAmount(text.replace(/[^0-9]/g, ''))}
                            placeholder="Minimal"
                            keyboardType="numeric"
                        />
                        <TextInput
                            style={styles.amountFilterInput}
                            value={maxAmount}
                            onChangeText={(text) => setMaxAmount(text.replace(/[^0-9]/g, ''))}
                            placeholder="Maksimal"
                            keyboardType="numeric"
                        />
                    </View>

                    <Text style={styles.filterLabel}>Label</Text>
                    <View style={styles.sortFilters}>
                        <TouchableOpacity
                            style={[styles.typeChip, selectedLabel === null && styles.typeChipActive]}
                            onPress={() => setSelectedLabel(null)}
                        >
                            <Text style={[styles.typeChipText, selectedLabel === null && styles.typeChipTextActive]}>Semua label</Text>
                        </TouchableOpacity>
                        {labels.slice(0, 10).map(({ label }) => (
                            <TouchableOpacity
                                key={label}
                                style={[styles.typeChip, selectedLabel === label && styles.typeChipActive]}
                                onPress={() => setSelectedLabel(selectedLabel === label ? null : label)}
                            >
                                <Text style={[styles.typeChipText, selectedLabel === label && styles.typeChipTextActive]}>{label}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <Text style={styles.filterLabel}>Urutkan Berdasarkan</Text>
                    <View style={styles.sortFilters}>
                        <TouchableOpacity
                            style={[styles.sortChip, sortBy === 'date_desc' && styles.sortChipActive]}
                            onPress={() => setSortBy('date_desc')}
                        >
                            <Calendar size={14} color={sortBy === 'date_desc' ? '#FFFFFF' : '#64748B'} />
                            <Text style={[styles.sortChipText, sortBy === 'date_desc' && styles.sortChipTextActive]}>Terbaru</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.sortChip, sortBy === 'date_asc' && styles.sortChipActive]}
                            onPress={() => setSortBy('date_asc')}
                        >
                            <Calendar size={14} color={sortBy === 'date_asc' ? '#FFFFFF' : '#64748B'} />
                            <Text style={[styles.sortChipText, sortBy === 'date_asc' && styles.sortChipTextActive]}>Terlama</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.sortChip, sortBy === 'amount_desc' && styles.sortChipActive]}
                            onPress={() => setSortBy('amount_desc')}
                        >
                            <ArrowUp size={14} color={sortBy === 'amount_desc' ? '#FFFFFF' : '#64748B'} />
                            <Text style={[styles.sortChipText, sortBy === 'amount_desc' && styles.sortChipTextActive]}>Tertinggi</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.sortChip, sortBy === 'amount_asc' && styles.sortChipActive]}
                            onPress={() => setSortBy('amount_asc')}
                        >
                            <ArrowDown size={14} color={sortBy === 'amount_asc' ? '#FFFFFF' : '#64748B'} />
                            <Text style={[styles.sortChipText, sortBy === 'amount_asc' && styles.sortChipTextActive]}>Terendah</Text>
                        </TouchableOpacity>
                    </View>

                    {hasActiveFilters && (
                        <TouchableOpacity onPress={resetFilters} style={styles.resetButton}>
                            <Text style={styles.resetText}>Reset semua filter</Text>
                        </TouchableOpacity>
                    )}
                </View>
            )}

            {/* Custom date picker */}
            {pickerTarget && Platform.OS === 'android' && (
                <DateTimePicker
                    value={fromLocalDateString(pickerTarget === 'start' ? customStart || toLocalDateString(new Date()) : customEnd || toLocalDateString(new Date()))}
                    mode="date"
                    display="default"
                    onChange={(_, selected) => {
                        if (selected) chooseDate(pickerTarget, selected);
                        else setPickerTarget(null);
                    }}
                />
            )}
            {pickerTarget && Platform.OS === 'ios' && (
                <Modal transparent animationType="fade" visible onRequestClose={() => setPickerTarget(null)}>
                    <View style={styles.pickerOverlay}>
                        <View style={styles.pickerCard}>
                            <DateTimePicker
                                value={fromLocalDateString(pickerTarget === 'start' ? customStart || toLocalDateString(new Date()) : customEnd || toLocalDateString(new Date()))}
                                mode="date"
                                display="spinner"
                                onChange={(_, selected) => { if (selected) chooseDate(pickerTarget, selected); }}
                            />
                            <TouchableOpacity style={styles.pickerDone} onPress={() => setPickerTarget(null)}>
                                <Text style={styles.pickerDoneText}>Selesai</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>
            )}

            {/* List */}
            <ScrollView style={styles.scrollView} contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
                {!loading && transactions.length > 0 && (
                    <Text style={styles.resultCount}>
                        {transactions.length} transaksi ditemukan
                    </Text>
                )}
                {loading ? (
                    <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 40 }} />
                ) : transactions.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Search size={48} color="#CBD5E1" />
                        <Text style={styles.emptyTitle}>Tidak Ada Transaksi</Text>
                        <Text style={styles.emptyText}>Coba gunakan kata kunci atau filter yang berbeda.</Text>
                    </View>
                ) : (
                    transactions.map((t) => (
                        <TouchableOpacity
                            key={t.id.toString()}
                            style={styles.transactionItem}
                            onPress={() => handleTransactionPress(t)}
                        >
                            <View style={[styles.transactionIcon, { backgroundColor: t.type === 'income' ? '#DBEAFE' : '#FEE2E2' }]}>
                                <Text style={styles.transactionEmoji}>{getEmoji(t.categoryName)}</Text>
                            </View>
                            <View style={styles.transactionInfo}>
                                <Text style={styles.transactionTitle}>{t.categoryName}</Text>
                                <Text style={styles.transactionMeta}>
                                    {t.date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    {t.note ? ` • ${t.note}` : ''}
                                    {t.label ? ` • 🏷️ ${t.label}` : ''}
                                    {t.recurringId != null ? ' • Otomatis' : ''}
                                </Text>
                            </View>
                            <Text style={[styles.transactionAmount, { color: t.type === 'income' ? '#10B981' : '#1E293B' }]}>
                                {t.type === 'income' ? '+' : '-'}{formatRupiah(t.amount)}
                            </Text>
                        </TouchableOpacity>
                    ))
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    backButton: { padding: 8, marginLeft: -8, borderRadius: 20 },
    headerTitle: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
    filterButton: { padding: 8, marginRight: -8, borderRadius: 20 },
    searchContainer: { paddingHorizontal: 24, paddingVertical: 16, backgroundColor: '#FFFFFF' },
    searchInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', borderRadius: 12, paddingHorizontal: 16, height: 48, gap: 12 },
    searchInput: { flex: 1, fontSize: 15, color: '#1E293B' },
    filtersWrapper: { paddingHorizontal: 24, paddingBottom: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    filterLabel: { fontSize: 13, fontWeight: '600', color: '#64748B', marginBottom: 8, marginTop: 4 },
    typeFilters: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    typeChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
    typeChipActive: { backgroundColor: '#3B82F6', borderColor: '#3B82F6' },
    typeChipText: { fontSize: 13, fontWeight: '500', color: '#64748B' },
    typeChipTextActive: { color: '#FFFFFF' },
    sortFilters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    customDateRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
    customDateButton: { flex: 1, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
    customDateText: { fontSize: 13, color: '#334155' },
    amountFilterInput: { flex: 1, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: '#1E293B' },
    resetButton: { alignSelf: 'flex-start', marginTop: 12, paddingVertical: 4 },
    resetText: { color: '#DC2626', fontSize: 13, fontWeight: '600' },
    pickerOverlay: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)', padding: 24 },
    pickerCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16 },
    pickerDone: { backgroundColor: '#3B82F6', alignItems: 'center', borderRadius: 12, padding: 12, marginTop: 8 },
    pickerDoneText: { color: '#FFFFFF', fontWeight: '700' },
    sortChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
    sortChipActive: { backgroundColor: '#1E293B', borderColor: '#1E293B' },
    sortChipText: { fontSize: 13, fontWeight: '500', color: '#64748B' },
    sortChipTextActive: { color: '#FFFFFF' },
    resultCount: { fontSize: 12, fontWeight: '600', color: '#94A3B8', marginBottom: 12 },
    scrollView: { flex: 1 },
    scrollContent: { padding: 24 },
    transactionItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', padding: 16, borderRadius: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
    transactionIcon: { width: 48, height: 48, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginRight: 16 },
    transactionEmoji: { fontSize: 24 },
    transactionInfo: { flex: 1, marginRight: 12 },
    transactionTitle: { fontSize: 16, fontWeight: '600', color: '#1E293B', marginBottom: 4 },
    transactionMeta: { fontSize: 13, color: '#64748B' },
    transactionAmount: { fontSize: 16, fontWeight: '700' },
    emptyState: { alignItems: 'center', paddingVertical: 64 },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: '#94A3B8', marginTop: 16 },
    emptyText: { fontSize: 13, color: '#CBD5E1', textAlign: 'center', marginTop: 8 },
});
