import { useDatabase, useTransactions } from '@/database';
import { buildTransactionEditParams } from '@/utils/transactionEdit';
import { toLocalDateString } from '@/database/date';
import { cancelDueDateReminder } from '@/utils/notifications';
import { useRouter } from 'expo-router';
import {
    ArrowLeft,
    Briefcase,
    Car,
    ChevronLeft,
    ChevronRight,
    Coffee,
    DollarSign,
    Gift,
    Heart,
    Home as HomeIcon,
    PieChart,
    Plus,
    ShoppingBag,
    Smartphone,
    TrendingUp,
    Wallet,
    Zap
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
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

const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

// Icon mapping
const iconMap: Record<string, any> = {
    Briefcase,
    Gift,
    TrendingUp,
    DollarSign,
    PieChart,
    ShoppingBag,
    Coffee,
    Car,
    Home: HomeIcon,
    Zap,
    Smartphone,
    Heart,
    Wallet,
};

const categoryEmojiMap: Record<string, string> = {
    'Gaji': '💰',
    'Bonus': '🎁',
    'Investasi': '📈',
    'Freelance': '💼',
    'Dividen': '📊',
    'Belanja': '🛒',
    'Makanan': '☕',
    'Transportasi': '🚗',
    'Tempat Tinggal': '🏠',
    'Tagihan': '⚡',
    'Pulsa & Data': '📱',
    'Kesehatan': '❤️',
    'Hiburan': '🎮',
    'Pendidikan': '🎓',
    'Donasi': '💝',
    'Lainnya': '📌',
};

export default function CalendarScreen() {
    const router = useRouter();
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState<number | null>(new Date().getDate());
    const [rangeMode, setRangeMode] = useState(false);
    const [rangeStart, setRangeStart] = useState<number | null>(null);
    const [rangeEnd, setRangeEnd] = useState<number | null>(null);
    const insets = useSafeAreaInsets();

    const { isReady } = useDatabase();

    // Get date range for current month
    const startDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const endDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0, 23, 59, 59);

    const { transactions, loading, deleteTransaction, getSplitReceivables } = useTransactions({
        startDate,
        endDate,
    });

    // Helper: Get days in month
    const getDaysInMonth = (date: Date) => {
        const year = date.getFullYear();
        const month = date.getMonth();
        const days = new Date(year, month + 1, 0).getDate();
        const firstDay = new Date(year, month, 1).getDay();
        return { days, firstDay };
    };

    const { days, firstDay } = getDaysInMonth(currentDate);
    const monthName = currentDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });

    // Handle day selection - support both single and range mode
    const handleDayPress = (day: number) => {
        if (rangeMode) {
            if (rangeStart === null || (rangeStart !== null && rangeEnd !== null)) {
                // Start new range
                setRangeStart(day);
                setRangeEnd(null);
                setSelectedDate(null);
            } else {
                // Complete range
                if (day < rangeStart) {
                    setRangeEnd(rangeStart);
                    setRangeStart(day);
                } else {
                    setRangeEnd(day);
                }
            }
        } else {
            setSelectedDate(day);
            setRangeStart(null);
            setRangeEnd(null);
        }
    };

    // Check if a day is in the selected range
    const isInRange = (day: number) => {
        if (rangeStart === null || rangeEnd === null) return false;
        return day >= rangeStart && day <= rangeEnd;
    };

    const isRangeStart = (day: number) => rangeStart === day;
    const isRangeEnd = (day: number) => rangeEnd === day;

    // Filter transactions by selected date or range
    const selectedTransactions = useMemo(() => {
        if (rangeMode && rangeStart !== null && rangeEnd !== null) {
            // Range mode - filter by date range
            return transactions.filter(t => {
                const day = t.date.getDate();
                return day >= rangeStart && day <= rangeEnd;
            });
        } else if (selectedDate) {
            // Single date mode
            return transactions.filter(t => t.date.getDate() === selectedDate);
        }
        return [];
    }, [transactions, selectedDate, rangeMode, rangeStart, rangeEnd]);

    // Calculate daily summary
    const dailySummary = useMemo(() => {
        return selectedTransactions.reduce(
            (acc, curr) => {
                if (curr.type === 'income') acc.income += curr.amount;
                else acc.expense += curr.amount;
                return acc;
            },
            { income: 0, expense: 0 }
        );
    }, [selectedTransactions]);

    // Create transaction map by day
    const transactionsByDay = useMemo(() => {
        const map = new Map<number, { hasIncome: boolean; hasExpense: boolean }>();
        transactions.forEach(t => {
            const day = t.date.getDate();
            const existing = map.get(day) || { hasIncome: false, hasExpense: false };
            if (t.type === 'income') existing.hasIncome = true;
            else existing.hasExpense = true;
            map.set(day, existing);
        });
        return map;
    }, [transactions]);

    const formatRupiah = (val: number) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(val);
    };

    const handlePrevMonth = () => {
        setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
        setSelectedDate(null);
        setRangeStart(null);
        setRangeEnd(null);
    };

    const handleNextMonth = () => {
        setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
        setSelectedDate(null);
        setRangeStart(null);
        setRangeEnd(null);
    };

    const getEmoji = (categoryName: string) => {
        return categoryEmojiMap[categoryName] || '📌';
    };

    const handleDeleteTransaction = async (id: number, categoryName: string) => {
        let linked;
        try { linked = await getSplitReceivables(id); } catch {
            Alert.alert('Gagal', 'Tidak dapat memeriksa piutang split transaksi ini.'); return;
        }
        if (linked.some((item) => item.paidAmount > 0)) {
            Alert.alert('Tidak bisa menghapus transaksi', 'Sudah ada pembayaran piutang.'); return;
        }
        Alert.alert(
            'Hapus Transaksi',
            linked.length
                ? `Transaksi ini memiliki ${linked.length} piutang split yang belum dibayar. Menghapus transaksi juga menghapus piutang terkait.`
                : `Apakah Anda yakin ingin menghapus transaksi "${categoryName}"?`,
            [
                { text: 'Batal', style: 'cancel' },
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: async () => {
                        const result = await deleteTransaction(id);
                        if (!result.success) Alert.alert('Gagal', result.error ?? 'Gagal menghapus transaksi.');
                        else for (const financingId of result.financingIds ?? []) await cancelDueDateReminder(financingId);
                    }
                }
            ]
        );
    };

    const handleEditTransaction = (transaction: any) => {
        router.push({
            pathname: '/add_new',
            params: buildTransactionEditParams({ ...transaction, date: toLocalDateString(transaction.date) })
        });
    };

    const handleTransactionPress = (transaction: any) => {
        Alert.alert(
            transaction.categoryName,
            `Jumlah: ${formatRupiah(transaction.amount)}\n${transaction.note ? `Catatan: ${transaction.note}` : ''}`,
            [
                { text: 'Tutup', style: 'cancel' },
                {
                    text: 'Edit',
                    onPress: () => handleEditTransaction(transaction)
                },
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: () => handleDeleteTransaction(transaction.id, transaction.categoryName)
                }
            ]
        );
    };

    // Generate calendar days
    const calendarDays = useMemo(() => {
        const result = [];

        // Empty slots for previous month
        for (let i = 0; i < firstDay; i++) {
            result.push({ day: null, key: `empty-${i}` });
        }

        // Days
        for (let d = 1; d <= days; d++) {
            const dayData = transactionsByDay.get(d) || { hasIncome: false, hasExpense: false };
            result.push({
                day: d,
                hasIncome: dayData.hasIncome,
                hasExpense: dayData.hasExpense,
                key: `day-${d}`
            });
        }

        return result;
    }, [firstDay, days, transactionsByDay]);

    if (!isReady || loading) {
        return (
            <View style={[styles.container, styles.loadingContainer]}>
                <ActivityIndicator size="large" color="#3B82F6" />
                <Text style={styles.loadingText}>Memuat kalender...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 16 : 0) }]}>
                <TouchableOpacity style={styles.headerButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color="#94A3B8" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Kalender Transaksi</Text>
                <TouchableOpacity
                    style={styles.headerButton}
                    onPress={() => router.push('/add_new')}
                >
                    <Plus size={24} color="#94A3B8" />
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.scrollView}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: insets.bottom }}
            >
                {/* Month Navigator */}
                <View style={styles.monthNavContainer}>
                    <View style={styles.monthNav}>
                        <TouchableOpacity style={styles.monthNavButton} onPress={handlePrevMonth}>
                            <ChevronLeft size={20} color="#64748B" />
                        </TouchableOpacity>
                        <Text style={styles.monthNavText}>{monthName}</Text>
                        <TouchableOpacity style={styles.monthNavButton} onPress={handleNextMonth}>
                            <ChevronRight size={20} color="#64748B" />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Range Mode Toggle */}
                <View style={styles.rangeModeContainer}>
                    <TouchableOpacity
                        style={[styles.rangeModeButton, rangeMode && styles.rangeModeButtonActive]}
                        onPress={() => {
                            setRangeMode(!rangeMode);
                            setRangeStart(null);
                            setRangeEnd(null);
                            if (rangeMode) setSelectedDate(new Date().getDate());
                        }}
                    >
                        <Text style={[styles.rangeModeText, rangeMode && styles.rangeModeTextActive]}>
                            📅 {rangeMode ? 'Mode Rentang Aktif' : 'Pilih Rentang Tanggal'}
                        </Text>
                    </TouchableOpacity>
                    {rangeMode && (
                        <Text style={styles.rangeModeHint}>
                            {rangeStart === null
                                ? 'Pilih tanggal awal'
                                : rangeEnd === null
                                    ? `Dari ${rangeStart} - Pilih tanggal akhir`
                                    : `${rangeStart} - ${rangeEnd} ${monthName}`}
                        </Text>
                    )}
                </View>

                {/* Calendar Grid */}
                <View style={styles.calendarContainer}>
                    {/* Day Names Header */}
                    <View style={styles.dayNamesRow}>
                        {DAY_NAMES.map(day => (
                            <View key={day} style={styles.dayNameCell}>
                                <Text style={styles.dayNameText}>{day}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Days Grid */}
                    <View style={styles.daysGrid}>
                        {calendarDays.map(item => {
                            const isSelected = selectedDate === item.day;
                            const inRange = item.day ? isInRange(item.day) : false;
                            const isStart = item.day ? isRangeStart(item.day) : false;
                            const isEnd = item.day ? isRangeEnd(item.day) : false;

                            return (
                                <TouchableOpacity
                                    key={item.key}
                                    style={[
                                        styles.dayCell,
                                        inRange && styles.dayCellInRange,
                                        isStart && styles.dayCellRangeStart,
                                        isEnd && styles.dayCellRangeEnd,
                                    ]}
                                    onPress={() => item.day && handleDayPress(item.day)}
                                    disabled={!item.day}
                                >
                                    {item.day && (
                                        <>
                                            <View
                                                style={[
                                                    styles.dayNumber,
                                                    isSelected && styles.dayNumberSelected,
                                                    (isStart || isEnd) && styles.dayNumberRangeEdge,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.dayNumberText,
                                                        isSelected && styles.dayNumberTextSelected,
                                                        (isStart || isEnd) && styles.dayNumberTextSelected,
                                                        inRange && !isStart && !isEnd && styles.dayNumberTextInRange,
                                                    ]}
                                                >
                                                    {item.day}
                                                </Text>
                                            </View>
                                            <View style={styles.dotsContainer}>
                                                {item.hasIncome && <View style={[styles.dot, styles.dotIncome]} />}
                                                {item.hasExpense && <View style={[styles.dot, styles.dotExpense]} />}
                                            </View>
                                        </>
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {/* Daily Details Section */}
                <View style={styles.detailsSection}>
                    {(selectedDate || (rangeMode && rangeStart !== null && rangeEnd !== null)) ? (
                        <>
                            <View style={styles.detailsHeader}>
                                <View>
                                    <Text style={styles.detailsTitle}>
                                        {rangeMode && rangeStart !== null && rangeEnd !== null
                                            ? `${rangeStart} - ${rangeEnd} ${monthName}`
                                            : `${selectedDate} ${monthName}`}
                                    </Text>
                                    <Text style={styles.detailsSubtitle}>
                                        {rangeMode && rangeStart !== null && rangeEnd !== null
                                            ? `Ringkasan ${rangeEnd - rangeStart + 1} Hari`
                                            : 'Ringkasan Harian'}
                                    </Text>
                                </View>
                                <View style={styles.summaryPills}>
                                    {dailySummary.income > 0 && (
                                        <View style={[styles.summaryPill, styles.summaryPillIncome]}>
                                            <Text style={styles.summaryPillTextIncome}>
                                                +{formatRupiah(dailySummary.income)}
                                            </Text>
                                        </View>
                                    )}
                                    {dailySummary.expense > 0 && (
                                        <View style={[styles.summaryPill, styles.summaryPillExpense]}>
                                            <Text style={styles.summaryPillTextExpense}>
                                                -{formatRupiah(dailySummary.expense)}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                            </View>

                            {/* Transactions List */}
                            <View style={styles.transactionsList}>
                                {selectedTransactions.length > 0 ? (
                                    selectedTransactions.map(t => (
                                        <TouchableOpacity key={t.id.toString()} style={styles.transactionItem} onPress={() => handleTransactionPress(t)}>
                                            <View
                                                style={[
                                                    styles.transactionIcon,
                                                    {
                                                        backgroundColor:
                                                            t.type === 'income' ? '#DBEAFE' : '#FEE2E2',
                                                    },
                                                ]}
                                            >
                                                <Text style={styles.transactionEmoji}>
                                                    {getEmoji(t.categoryName)}
                                                </Text>
                                            </View>
                                            <View style={styles.transactionInfo}>
                                                <Text style={styles.transactionTitle}>{t.categoryName}</Text>
                                                <Text style={styles.transactionCategory}>
                                                    {rangeMode ? `${t.date.getDate()} ${monthName.split(' ')[0]} • ` : ''}
                                                    {t.note || (t.type === 'income' ? 'Pemasukan' : 'Pengeluaran')}
                                                </Text>
                                            </View>
                                            <Text
                                                style={[
                                                    styles.transactionAmount,
                                                    {
                                                        color: t.type === 'income' ? '#3B82F6' : '#1E293B',
                                                    },
                                                ]}
                                            >
                                                {t.type === 'income' ? '+' : '-'} {formatRupiah(t.amount)}
                                            </Text>
                                        </TouchableOpacity>
                                    ))
                                ) : (
                                    <View style={styles.emptyState}>
                                        <Text style={styles.emptyStateTitle}>Tidak ada transaksi</Text>
                                        <Text style={styles.emptyStateDesc}>
                                            {rangeMode ? 'Pilih rentang tanggal yang memiliki transaksi' : 'Ketuk tanggal lain untuk melihat detail'}
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </>
                    ) : (
                        <View style={styles.emptyState}>
                            <Text style={styles.emptyStateTitle}>
                                {rangeMode ? 'Pilih Rentang Tanggal' : 'Pilih Tanggal'}
                            </Text>
                            <Text style={styles.emptyStateDesc}>
                                {rangeMode
                                    ? 'Ketuk tanggal awal, lalu tanggal akhir untuk melihat transaksi'
                                    : 'Ketuk tanggal di kalender untuk melihat detail'}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={{ height: 100 }} />
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    loadingContainer: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 12,
        fontSize: 14,
        color: '#64748B',
    },
    header: {
        backgroundColor: '#FFFFFF',
        paddingTop: 48,
        paddingBottom: 16,
        paddingHorizontal: 24,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#F8FAFC',
    },
    headerButton: {
        padding: 8,
        borderRadius: 20,
    },
    headerTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1E293B',
        textTransform: 'uppercase',
        letterSpacing: 2,
    },
    scrollView: {
        flex: 1,
    },
    monthNavContainer: {
        paddingHorizontal: 24,
        paddingVertical: 24,
        backgroundColor: '#FFFFFF',
    },
    monthNav: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F8FAFC',
        padding: 4,
        borderRadius: 16,
    },
    monthNavButton: {
        padding: 12,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    monthNavText: {
        fontSize: 18,
        fontWeight: '900',
        color: '#1E293B',
    },
    calendarContainer: {
        paddingHorizontal: 16,
        marginBottom: 24,
    },
    dayNamesRow: {
        flexDirection: 'row',
        marginBottom: 8,
    },
    dayNameCell: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 8,
    },
    dayNameText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#94A3B8',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    daysGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    dayCell: {
        width: (width - 32) / 7,
        height: 56,
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingTop: 8,
    },
    dayNumber: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dayNumberSelected: {
        backgroundColor: '#3B82F6',
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    dayNumberText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155',
    },
    dayNumberTextSelected: {
        color: '#FFFFFF',
    },
    dotsContainer: {
        flexDirection: 'row',
        gap: 2,
        marginTop: 4,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    dotIncome: {
        backgroundColor: '#34D399',
    },
    dotExpense: {
        backgroundColor: '#FB7185',
    },
    detailsSection: {
        backgroundColor: '#F8FAFC',
        minHeight: 300,
        borderTopLeftRadius: 40,
        borderTopRightRadius: 40,
        paddingHorizontal: 24,
        paddingTop: 32,
        paddingBottom: 40,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    detailsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        marginBottom: 24,
    },
    detailsTitle: {
        fontSize: 18,
        fontWeight: '900',
        color: '#1E293B',
    },
    detailsSubtitle: {
        fontSize: 10,
        fontWeight: '700',
        color: '#94A3B8',
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginTop: 4,
    },
    summaryPills: {
        flexDirection: 'row',
        gap: 8,
    },
    summaryPill: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    summaryPillIncome: {
        backgroundColor: '#D1FAE5',
    },
    summaryPillExpense: {
        backgroundColor: '#FEE2E2',
    },
    summaryPillTextIncome: {
        fontSize: 10,
        fontWeight: '700',
        color: '#059669',
    },
    summaryPillTextExpense: {
        fontSize: 10,
        fontWeight: '700',
        color: '#DC2626',
    },
    transactionsList: {
        gap: 12,
    },
    transactionItem: {
        backgroundColor: '#FFFFFF',
        padding: 16,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#F1F5F9',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    transactionIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 16,
    },
    transactionEmoji: {
        fontSize: 18,
    },
    transactionInfo: {
        flex: 1,
    },
    transactionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155',
    },
    transactionCategory: {
        fontSize: 10,
        color: '#94A3B8',
        fontWeight: '500',
        marginTop: 2,
    },
    transactionAmount: {
        fontSize: 14,
        fontWeight: '700',
    },
    emptyState: {
        paddingVertical: 40,
        alignItems: 'center',
        opacity: 0.5,
    },
    emptyStateTitle: {
        fontSize: 14,
        fontWeight: '500',
        color: '#94A3B8',
    },
    emptyStateDesc: {
        fontSize: 12,
        color: '#CBD5E1',
        marginTop: 4,
        textAlign: 'center',
    },
    // Range Mode Styles
    rangeModeContainer: {
        paddingHorizontal: 24,
        paddingVertical: 12,
        alignItems: 'center',
    },
    rangeModeButton: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    rangeModeButtonActive: {
        backgroundColor: '#DBEAFE',
        borderColor: '#3B82F6',
    },
    rangeModeText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#64748B',
    },
    rangeModeTextActive: {
        color: '#3B82F6',
    },
    rangeModeHint: {
        marginTop: 8,
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
    },
    // Day Cell Range Styles
    dayCellInRange: {
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
    },
    dayCellRangeStart: {
        backgroundColor: 'rgba(59, 130, 246, 0.15)',
        borderTopLeftRadius: 12,
        borderBottomLeftRadius: 12,
    },
    dayCellRangeEnd: {
        backgroundColor: 'rgba(59, 130, 246, 0.15)',
        borderTopRightRadius: 12,
        borderBottomRightRadius: 12,
    },
    dayNumberRangeEdge: {
        backgroundColor: '#3B82F6',
    },
    dayNumberTextInRange: {
        color: '#3B82F6',
        fontWeight: '700',
    },
});

