import { useAnalytics, useDatabase, useTransactions } from '@/database';
import { db } from '@/database/service';
import { ExportCsvModal } from '@/components/ExportCsvModal';
import { useRouter } from 'expo-router';
import {
    ArrowLeft,
    Calendar,
    ChevronDown,
    Share2,
    TrendingDown,
    TrendingUp,
    Wallet
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const categoryEmojiMap: Record<string, string> = {
    'Gaji': '💼',
    'Bonus': '🎁',
    'Investasi': '📈',
    'Lainnya': '📌',
    'Makanan': '🍔',
    'Transportasi': '🚗',
    'Belanja': '🛍️',
    'Tagihan': '⚡',
    'Hiburan': '🎮',
    'Kesehatan': '❤️',
    'Pendidikan': '🎓',
    'Donasi': '💝',
};

export default function RekapScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { isReady } = useDatabase();
    const { getMonthlySummary, getCategorySpending, getAvailableYears, getForecast } = useAnalytics();

    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
    const [showYearPicker, setShowYearPicker] = useState(false);
    const [availableYears, setAvailableYears] = useState<number[]>([]);
    const [summary, setSummary] = useState({ income: 0, expense: 0, balance: 0, insightText: '' });
    const [categoryData, setCategoryData] = useState<any[]>([]);
    const [labelData, setLabelData] = useState<{ label: string; amount: number; percentage: number }[]>([]);
    const [exportVisible, setExportVisible] = useState(false);
    const [forecast, setForecast] = useState<Awaited<ReturnType<typeof getForecast>>>(null);
    const [loading, setLoading] = useState(true);

    // Get date range for selected month
    const startDate = new Date(selectedYear, selectedMonth - 1, 1);
    const endDate = new Date(selectedYear, selectedMonth, 0, 23, 59, 59);

    const { transactions } = useTransactions({ startDate, endDate });

    // Fetch available years
    useEffect(() => {
        const fetchYears = async () => {
            if (!isReady) return;
            const years = await getAvailableYears();
            const currentYear = new Date().getFullYear();
            const yearSet = new Set(years);
            yearSet.add(currentYear);
            setAvailableYears(Array.from(yearSet).sort((a, b) => b - a));
        };
        fetchYears();
    }, [isReady]);

    // Fetch summary data when month/year changes
    useEffect(() => {
        const fetchData = async () => {
            if (!isReady) return;
            setLoading(true);
            try {
                const monthlySummary = await getMonthlySummary(selectedMonth, selectedYear);
                setSummary(monthlySummary);

                const categories = await getCategorySpending(selectedMonth, selectedYear);
                setCategoryData(categories);
                setLabelData(await db.getLabelSpending(selectedMonth, selectedYear));
                const now = new Date();
                if (selectedYear > now.getFullYear() ||
                    (selectedYear === now.getFullYear() && selectedMonth >= now.getMonth() + 1)) {
                    setForecast(await getForecast(selectedMonth, selectedYear));
                } else {
                    setForecast(null);
                }
            } catch (error) {
                console.error('Error fetching rekap data:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [isReady, selectedMonth, selectedYear, getForecast]);

    // Group transactions by category for income
    const incomeByCategory = useMemo(() => {
        const map = new Map<string, number>();
        transactions.filter(t => t.type === 'income').forEach(t => {
            const current = map.get(t.categoryName) || 0;
            map.set(t.categoryName, current + t.amount);
        });
        return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    }, [transactions]);

    const formatRupiah = (val: number) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(val);
    };

    const getEmoji = (categoryName: string) => categoryEmojiMap[categoryName] || '📌';

    if (!isReady || loading) {
        return (
            <View style={[styles.container, styles.loadingContainer]}>
                <ActivityIndicator size="large" color="#3B82F6" />
                <Text style={styles.loadingText}>Memuat rekap...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 24 : 0) }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Laporan Keuangan</Text>
                <TouchableOpacity style={styles.downloadButton} onPress={() => setExportVisible(true)}>
                    <Share2 size={20} color="#3B82F6" />
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 + insets.bottom }]}
                showsVerticalScrollIndicator={false}
            >
                {/* Filters */}
                <View style={styles.filterSection}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthScroll}>
                        {MONTH_NAMES.map((m, i) => {
                            const num = i + 1;
                            const isSelected = selectedMonth === num;
                            return (
                                <TouchableOpacity
                                    key={i}
                                    style={[styles.monthChip, isSelected && styles.monthChipActive]}
                                    onPress={() => setSelectedMonth(num)}
                                >
                                    <Text style={[styles.monthChipText, isSelected && styles.monthChipTextActive]}>
                                        {m}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    <View style={styles.yearRow}>
                        <TouchableOpacity
                            style={styles.yearSelector}
                            onPress={() => setShowYearPicker(!showYearPicker)}
                        >
                            <Calendar size={14} color="#64748B" />
                            <Text style={styles.yearText}>{selectedYear}</Text>
                            <ChevronDown size={14} color="#64748B" />
                        </TouchableOpacity>
                        {showYearPicker && (
                            <View style={styles.yearDropdown}>
                                {availableYears.map(year => (
                                    <TouchableOpacity
                                        key={year}
                                        style={styles.yearOption}
                                        onPress={() => {
                                            setSelectedYear(year);
                                            setShowYearPicker(false);
                                        }}
                                    >
                                        <Text style={[
                                            styles.yearOptionText,
                                            year === selectedYear && styles.yearOptionTextActive
                                        ]}>
                                            {year}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                        <View style={{ flex: 1 }} />
                        <Text style={styles.periodText}>{MONTH_NAMES[selectedMonth - 1]} {selectedYear}</Text>
                    </View>
                </View>

                {/* Summary Cards */}
                <View style={styles.summaryGrid}>
                    <View style={styles.summaryCard}>
                        <View style={styles.summaryHeader}>
                            <View style={[styles.iconBox, { backgroundColor: '#DCFCE7' }]}>
                                <TrendingUp size={16} color="#16A34A" />
                            </View>
                            <Text style={styles.summaryLabel}>Pemasukan</Text>
                        </View>
                        <Text style={[styles.summaryValue, { color: '#16A34A' }]}>
                            {formatRupiah(summary.income)}
                        </Text>
                    </View>
                    <View style={styles.summaryCard}>
                        <View style={styles.summaryHeader}>
                            <View style={[styles.iconBox, { backgroundColor: '#FEE2E2' }]}>
                                <TrendingDown size={16} color="#DC2626" />
                            </View>
                            <Text style={styles.summaryLabel}>Pengeluaran</Text>
                        </View>
                        <Text style={[styles.summaryValue, { color: '#DC2626' }]}>
                            {formatRupiah(summary.expense)}
                        </Text>
                    </View>
                </View>

                {/* Net Balance */}
                <View style={styles.balanceCard}>
                    <View style={styles.balanceHeader}>
                        <Wallet size={20} color="#3B82F6" />
                        <Text style={styles.balanceLabel}>Sisa Cashflow Bersih</Text>
                    </View>
                    <Text style={[
                        styles.balanceValue,
                        { color: summary.balance >= 0 ? '#16A34A' : '#DC2626' }
                    ]}>
                        {summary.balance >= 0 ? '+' : ''}{formatRupiah(summary.balance)}
                    </Text>
                    <Text style={styles.balanceSubtext}>
                        {summary.balance >= 0
                            ? `Anda berhasil menyisihkan ${((summary.balance / (summary.income || 1)) * 100).toFixed(0)}% dari pemasukan`
                            : `Pengeluaran melebihi pemasukan sebesar ${formatRupiah(Math.abs(summary.balance))}`}
                    </Text>
                </View>

                {summary.insightText ? (
                    <View style={styles.insightCard}>
                        <Text style={styles.insightTitle}>💡 Insight bulan ini</Text>
                        <Text style={styles.insightText}>{summary.insightText}</Text>
                    </View>
                ) : null}

                {forecast && (
                    <View style={styles.forecastCard}>
                        <Text style={styles.forecastTitle}>🔮 Perkiraan saldo akhir bulan</Text>
                        <Text style={[styles.forecastValue, { color: forecast.projectedBalance >= 0 ? '#047857' : '#DC2626' }]}>
                            {formatRupiah(forecast.projectedBalance)}
                        </Text>
                        <Text style={styles.forecastLine}>Saldo tercatat · {formatRupiah(forecast.recordedBalance)}</Text>
                        <Text style={styles.forecastLine}>Pemasukan rutin · +{formatRupiah(forecast.recurringIncome)}</Text>
                        <Text style={styles.forecastLine}>Pengeluaran rutin · −{formatRupiah(forecast.recurringExpense)}</Text>
                        <Text style={styles.forecastLine}>Hutang jatuh tempo · −{formatRupiah(forecast.debtDue)}</Text>
                        <Text style={styles.forecastLine}>Piutang jatuh tempo · +{formatRupiah(forecast.receivableDue)}</Text>
                        <Text style={styles.forecastDisclaimer}>Perkiraan berdasarkan transaksi rutin dan jatuh tempo yang tercatat; bukan saldo aktual.</Text>
                    </View>
                )}

                {/* Income Categories */}
                {incomeByCategory.length > 0 && (
                    <View style={styles.sectionCard}>
                        <Text style={styles.sectionTitle}>📥 Sumber Pemasukan</Text>
                        {incomeByCategory.map(([category, amount], idx) => (
                            <View key={idx} style={styles.categoryRow}>
                                <View style={styles.categoryLeft}>
                                    <Text style={styles.categoryEmoji}>{getEmoji(category)}</Text>
                                    <Text style={styles.categoryName}>{category}</Text>
                                </View>
                                <Text style={[styles.categoryAmount, { color: '#16A34A' }]}>
                                    +{formatRupiah(amount)}
                                </Text>
                            </View>
                        ))}
                    </View>
                )}

                {/* Expense Categories */}
                {categoryData.length > 0 && (
                    <View style={styles.sectionCard}>
                        <Text style={styles.sectionTitle}>📤 Alokasi Pengeluaran</Text>
                        {categoryData.map((cat, idx) => (
                            <View key={idx} style={styles.categoryRow}>
                                <View style={styles.categoryLeft}>
                                    <Text style={styles.categoryEmoji}>{getEmoji(cat.categoryName)}</Text>
                                    <View>
                                        <Text style={styles.categoryName}>{cat.categoryName}</Text>
                                        <Text style={styles.categoryPercent}>{cat.percentage.toFixed(1)}%</Text>
                                    </View>
                                </View>
                                <Text style={[styles.categoryAmount, { color: '#DC2626' }]}>
                                    -{formatRupiah(cat.amount)}
                                </Text>
                            </View>
                        ))}
                    </View>
                )}

                {labelData.length > 0 && (
                    <View style={styles.sectionCard}>
                        <Text style={styles.sectionTitle}>🏷️ Pengeluaran per Label</Text>
                        {labelData.map((item) => (
                            <View key={item.label} style={styles.categoryRow}>
                                <View style={styles.categoryLeft}>
                                    <Text style={styles.categoryEmoji}>🏷️</Text>
                                    <View>
                                        <Text style={styles.categoryName}>{item.label}</Text>
                                        <Text style={styles.categoryPercent}>{item.percentage.toFixed(1)}%</Text>
                                    </View>
                                </View>
                                <Text style={[styles.categoryAmount, { color: '#DC2626' }]}>-{formatRupiah(item.amount)}</Text>
                            </View>
                        ))}
                    </View>
                )}

                {/* Statistics */}
                <View style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>📊 Statistik Bulan Ini</Text>
                    <View style={styles.statsGrid}>
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>{transactions.length}</Text>
                            <Text style={styles.statLabel}>Total Transaksi</Text>
                        </View>
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>
                                {transactions.filter(t => t.type === 'income').length}
                            </Text>
                            <Text style={styles.statLabel}>Pemasukan</Text>
                        </View>
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>
                                {transactions.filter(t => t.type === 'expense').length}
                            </Text>
                            <Text style={styles.statLabel}>Pengeluaran</Text>
                        </View>
                    </View>
                    <View style={styles.statRow}>
                        <Text style={styles.statRowLabel}>Rata-rata pengeluaran harian</Text>
                        <Text style={styles.statRowValue}>
                            {formatRupiah(summary.expense / new Date(selectedYear, selectedMonth, 0).getDate())}
                        </Text>
                    </View>
                </View>

                {/* Empty State */}
                {transactions.length === 0 && (
                    <View style={styles.emptyState}>
                        <Wallet size={48} color="#CBD5E1" />
                        <Text style={styles.emptyTitle}>Belum Ada Transaksi</Text>
                        <Text style={styles.emptyText}>
                            Belum ada transaksi yang tercatat di {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
                        </Text>
                    </View>
                )}
            </ScrollView>
            <ExportCsvModal
                visible={exportVisible}
                onClose={() => setExportVisible(false)}
                defaultMonth={selectedMonth}
                defaultYear={selectedYear}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    loadingContainer: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 12,
        color: '#64748B',
        fontSize: 14,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingBottom: 16,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    backButton: {
        padding: 8,
        marginLeft: -8,
        borderRadius: 20,
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
    },
    downloadButton: {
        padding: 8,
        marginRight: -8,
        backgroundColor: '#EFF6FF',
        borderRadius: 20,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingTop: 16,
    },
    filterSection: {
        marginBottom: 24,
    },
    monthScroll: {
        paddingHorizontal: 24,
        marginBottom: 16,
    },
    monthChip: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        marginRight: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    monthChipActive: {
        backgroundColor: '#3B82F6',
        borderColor: '#3B82F6',
    },
    monthChipText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#64748B',
    },
    monthChipTextActive: {
        color: '#FFFFFF',
    },
    yearRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 24,
        position: 'relative',
    },
    yearSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    yearText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#1E293B',
    },
    yearDropdown: {
        position: 'absolute',
        top: 44,
        left: 24,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 5,
        zIndex: 100,
    },
    yearOption: {
        paddingHorizontal: 20,
        paddingVertical: 12,
    },
    yearOptionText: {
        fontSize: 14,
        color: '#64748B',
    },
    yearOptionTextActive: {
        color: '#3B82F6',
        fontWeight: '700',
    },
    periodText: {
        fontSize: 12,
        color: '#94A3B8',
        fontWeight: '500',
    },
    summaryGrid: {
        flexDirection: 'row',
        paddingHorizontal: 24,
        gap: 12,
        marginBottom: 12,
    },
    summaryCard: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    summaryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    iconBox: {
        width: 28,
        height: 28,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    summaryLabel: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
    },
    summaryValue: {
        fontSize: 18,
        fontWeight: '800',
    },
    balanceCard: {
        marginHorizontal: 24,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    balanceHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    balanceLabel: {
        fontSize: 14,
        color: '#64748B',
        fontWeight: '600',
    },
    balanceValue: {
        fontSize: 28,
        fontWeight: '800',
    },
    balanceSubtext: {
        fontSize: 12,
        color: '#94A3B8',
        marginTop: 8,
    },
    insightCard: { marginHorizontal: 24, backgroundColor: '#FFFBEB', borderColor: '#FDE68A', borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 16 },
    insightTitle: { color: '#92400E', fontWeight: '700', fontSize: 14, marginBottom: 6 },
    insightText: { color: '#78350F', fontSize: 13, lineHeight: 19 },
    forecastCard: { marginHorizontal: 24, backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, borderRadius: 18, padding: 18, marginBottom: 18 },
    forecastTitle: { color: '#1E3A8A', fontWeight: '700', fontSize: 15, marginBottom: 8 },
    forecastValue: { fontSize: 24, fontWeight: '800', marginBottom: 8 },
    forecastLine: { color: '#475569', fontSize: 12, marginTop: 4 },
    forecastDisclaimer: { color: '#64748B', fontSize: 11, marginTop: 12, lineHeight: 16 },
    sectionCard: {
        marginHorizontal: 24,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
        marginBottom: 16,
    },
    categoryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    categoryLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    categoryEmoji: {
        fontSize: 24,
    },
    categoryName: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1E293B',
    },
    categoryPercent: {
        fontSize: 11,
        color: '#94A3B8',
        marginTop: 2,
    },
    categoryAmount: {
        fontSize: 14,
        fontWeight: '700',
    },
    statsGrid: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        marginBottom: 16,
    },
    statItem: {
        alignItems: 'center',
    },
    statValue: {
        fontSize: 24,
        fontWeight: '800',
        color: '#1E293B',
    },
    statLabel: {
        fontSize: 11,
        color: '#94A3B8',
        marginTop: 4,
    },
    statRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    statRowLabel: {
        fontSize: 13,
        color: '#64748B',
    },
    statRowValue: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1E293B',
    },
    emptyState: {
        alignItems: 'center',
        paddingVertical: 48,
        marginHorizontal: 24,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#94A3B8',
        marginTop: 16,
    },
    emptyText: {
        fontSize: 13,
        color: '#CBD5E1',
        textAlign: 'center',
        marginTop: 8,
    },
});
