import { useAnalytics, useDatabase, useTransactions } from '@/database';
import { buildTransactionEditParams } from '@/utils/transactionEdit';
import { toLocalDateString } from '@/database/date';
import { cancelDueDateReminder } from '@/utils/notifications';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import {
    ArrowLeft,
    Briefcase,
    Calendar,
    Car,
    Coffee,
    CreditCard,
    DollarSign,
    FileText,
    Gift,
    Heart,
    Home as HomeIcon,
    PieChart,
    Repeat,
    Settings,
    ShoppingBag,
    Smartphone,
    Target,
    TrendingUp,
    Wallet,
    Zap
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import {
    ActivityIndicator,
    Alert,
    Animated,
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
    'Hutang': '💸',
    'Piutang': '💰',
};

const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Math.abs(val));
};

export default function CashflowScreen() {
    const router = useRouter();
    const { month: monthParam, year: yearParam } = useLocalSearchParams();
    const insets = useSafeAreaInsets();

    const month = parseInt(monthParam as string) || new Date().getMonth() + 1;
    const year = parseInt(yearParam as string) || new Date().getFullYear();

    const { isReady } = useDatabase();
    const { getMonthlySummary, getCategorySpending, getCumulativeBalanceBeforeMonth } = useAnalytics();
    
    // Get date range for transactions
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    const { transactions, loading: transactionsLoading, deleteTransaction, getSplitReceivables, refetch } = useTransactions({
        startDate,
        endDate,
    });

    const [summary, setSummary] = useState({ income: 0, expense: 0, balance: 0, transactionCount: 0, insightText: '' });
    
    // Animated value for gradient opacity (breathing effect)
    const gradientAnim = useRef(new Animated.Value(0.2)).current;

    useEffect(() => {
        // Natural breathing animation for gradient colors
        Animated.loop(
            Animated.sequence([
                Animated.timing(gradientAnim, {
                    toValue: 1,
                    duration: 4000,
                    useNativeDriver: true,
                }),
                Animated.timing(gradientAnim, {
                    toValue: 0.2,
                    duration: 4000,
                    useNativeDriver: true,
                })
            ])
        ).start();
    }, []);

    const [cumulativeBalance, setCumulativeBalance] = useState(0);
    const [categorySpending, setCategorySpending] = useState<Array<{ categoryName: string; amount: number; percentage: number }>>([]);

    useFocusEffect(
        React.useCallback(() => {
            const fetchData = async () => {
                if (isReady) {
                    const monthlySummary = await getMonthlySummary(month, year);
                    setSummary(monthlySummary);

                    // Get cumulative balance from all previous months
                    const prevBalance = await getCumulativeBalanceBeforeMonth(month, year);
                    setCumulativeBalance(prevBalance);

                    const spending = await getCategorySpending(month, year);
                    setCategorySpending(spending);
                    
                    // Refetch transactions list
                    refetch();
                }
            };
            fetchData();
        }, [isReady, month, year])
    );

    const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const monthName = monthNames[month - 1];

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
        // Navigate to edit screen with transaction data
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

    if (!isReady || transactionsLoading) {
        return (
            <View style={[styles.container, styles.loadingContainer]}>
                <ActivityIndicator size="large" color="#3B82F6" />
                <Text style={styles.loadingText}>Memuat data...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 24 : 0) }]}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => router.back()}
                >
                    <ArrowLeft size={24} color="#94A3B8" />
                </TouchableOpacity>

                <View style={styles.headerCenter}>
                    <Text style={styles.headerTitle}>
                        {monthName} {year}
                    </Text>
                    <Text style={styles.headerSubtitle}>CASHFLOW DETAIL</Text>
                </View>

                <View style={styles.headerRightButtons}>
                    <TouchableOpacity
                        style={styles.headerIconButton}
                        onPress={() => router.push('/calendar')}
                    >
                        <Calendar size={20} color="#94A3B8" />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.headerIconButton}
                        onPress={() => router.push('/pengaturan')}
                    >
                        <Settings size={20} color="#94A3B8" />
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 + insets.bottom }]}
                showsVerticalScrollIndicator={false}
            >
                {/* Balance Card */}
                <View style={[styles.balanceCard, { overflow: 'hidden' }]}>
                    {/* Primary Gradient Background */}
                    <LinearGradient
                        colors={['#2563EB', '#4F46E5']} // Blue to Indigo
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFill}
                    />
                    
                    {/* Animated Secondary Gradient for color shifting */}
                    <Animated.View style={[
                        StyleSheet.absoluteFill,
                        { opacity: gradientAnim }
                    ]}>
                        <LinearGradient
                            colors={['#8B5CF6', '#3B82F6']} // Purple to Light Blue
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={StyleSheet.absoluteFill}
                        />
                    </Animated.View>

                    <View style={styles.balanceCardHeader}>
                        <View style={styles.balanceInfo}>
                            <Text style={[styles.balanceLabel, { color: '#E0E7FF' }]}>Total Saldo</Text>
                            <Text style={[
                                styles.balanceAmount,
                                { color: '#FFFFFF' }
                            ]}>
                                {(cumulativeBalance + summary.balance) >= 0 ? '+' : ''}{formatRupiah(cumulativeBalance + summary.balance)}
                            </Text>
                        </View>
                        <TouchableOpacity 
                            style={styles.cardFab}
                            onPress={() => router.push('/add_new')}
                        >
                            <Text style={styles.cardFabText}>Catat</Text>
                        </TouchableOpacity>
                    </View>
                    {cumulativeBalance !== 0 && (
                        <Text style={[styles.carryOverText, { color: '#C7D2FE' }]}>
                            Saldo bawaan: {formatRupiah(cumulativeBalance)} • Bulan ini: {summary.balance >= 0 ? '+' : ''}{formatRupiah(summary.balance)}
                        </Text>
                    )}

                    <View style={styles.statsRow}>
                        <View style={[styles.statBox, styles.statBoxIncome]}>
                            <View style={styles.statHeader}>
                                <Text style={styles.statIcon}>📈</Text>
                                <Text style={styles.statLabel}>Pemasukan</Text>
                            </View>
                            <Text style={styles.statAmount}>{formatRupiah(summary.income)}</Text>
                        </View>

                        <View style={[styles.statBox, styles.statBoxExpense]}>
                            <View style={styles.statHeader}>
                                <Text style={styles.statIcon}>📉</Text>
                                <Text style={styles.statLabel}>Pengeluaran</Text>
                            </View>
                            <Text style={styles.statAmount}>{formatRupiah(summary.expense)}</Text>
                        </View>
                    </View>
                </View>

                {/* Insight Text */}
                {summary.insightText ? (
                    <View style={styles.insightCard}>
                        <Text style={styles.insightIcon}>
                            {summary.insightText.includes('naik') ? '⚠️' : summary.insightText.includes('turun') ? '🎉' : '💡'}
                        </Text>
                        <Text style={styles.insightTextContent}>{summary.insightText}</Text>
                    </View>
                ) : null}

                {/* Quick Menu Grid */}
                <View style={styles.menuSection}>
                    <Text style={styles.menuSectionTitle}>Menu Utama</Text>
                    <View style={styles.menuGrid}>
                        {[
                            { icon: Target, label: 'Goals', route: '/goals', color: '#3B82F6', bg: '#DBEAFE' },
                            { icon: Target, label: 'Anggaran', route: '/anggaran', color: '#06B6D4', bg: '#CFFAFE' },
                            { icon: Repeat, label: 'Rutin', route: '/transaksi_berulang', color: '#0EA5E9', bg: '#E0F2FE' },
                            { icon: ShoppingBag, label: 'Belanja', route: '/catatan_belanja', color: '#F97316', bg: '#FED7AA' },
                            { icon: CreditCard, label: 'Hutang', route: '/hutang', color: '#EF4444', bg: '#FEE2E2' },
                            { icon: FileText, label: 'Rekap Data', route: '/rekap', color: '#64748B', bg: '#F1F5F9' },
                            { icon: DollarSign, label: 'Piutang', route: '/piutang', color: '#10B981', bg: '#D1FAE5' },
                            { icon: TrendingUp, label: 'Investasi', route: '/investasi', color: '#8B5CF6', bg: '#EDE9FE' },
                        ].map((item, idx) => {
                            const IconComponent = item.icon;
                            return (
                                <TouchableOpacity
                                    key={idx}
                                    style={styles.menuItem}
                                    onPress={() => {
                                        if (item.route) {
                                            router.push(item.route as any);
                                        } else {
                                            console.log('Route not implemented:', item.label);
                                        }
                                    }}
                                >
                                    <View style={[styles.menuIconContainer, { backgroundColor: item.bg }]}>
                                        <IconComponent size={24} color={item.color} />
                                    </View>
                                    <Text style={styles.menuLabel}>{item.label}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {/* Spending Analysis */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>Analisis</Text>
                        <TouchableOpacity onPress={() => router.push('/grafik')}>
                            <Text style={styles.sectionLink}>Lihat Grafik</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.categoriesContainer}
                    >
                        {categorySpending.length > 0 ? (
                            categorySpending.slice(0, 5).map((cat, idx) => (
                                <View key={idx} style={styles.categoryCard}>
                                    <View style={styles.cardHeader}>
                                        <View style={styles.emojiContainer}>
                                            <Text style={styles.categoryEmoji}>{getEmoji(cat.categoryName)}</Text>
                                        </View>
                                        <Text style={styles.categoryPercent}>
                                            {cat.percentage.toFixed(0)}%
                                        </Text>
                                    </View>
                                    <View style={styles.cardBody}>
                                        <Text style={styles.categoryName} numberOfLines={1}>
                                            {cat.categoryName}
                                        </Text>
                                        <Text style={styles.categoryAmount}>
                                            {formatRupiah(cat.amount)}
                                        </Text>
                                    </View>
                                    <View style={styles.progressBarBg}>
                                        <View style={[styles.progressBarFill, { width: `${cat.percentage}%` }]} />
                                    </View>
                                </View>
                            ))
                        ) : (
                            <View style={styles.emptyCategoryCard}>
                                <Text style={styles.emptyText}>Belum ada pengeluaran</Text>
                            </View>
                        )}
                    </ScrollView>
                </View>

                {/* Transactions List */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <View>
                            <Text style={styles.sectionTitle}>Transaksi</Text>
                            <Text style={styles.transactionCount}>
                                {summary.transactionCount} transaksi
                            </Text>
                        </View>
                        <TouchableOpacity onPress={() => router.push('/transaksi')}>
                            <Text style={styles.sectionLink}>Lihat Semua</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.transactionsList}>
                        {transactions.length > 0 ? (
                            transactions.map((t) => (
                                <TouchableOpacity
                                    key={t.id.toString()}
                                    style={styles.transactionItem}
                                    onPress={() => handleTransactionPress(t)}
                                >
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
                                        <Text style={styles.transactionTitle}>
                                            {t.categoryName}
                                        </Text>
                                        <Text style={styles.transactionMeta}>
                                            {t.date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                                            {t.note ? ` • ${t.note}` : ''}
                                            {t.label ? ` • 🏷️ ${t.label}` : ''}
                                            {t.recurringId != null ? ' • Otomatis' : ''}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.transactionAmount,
                                            { color: t.type === 'income' ? '#3B82F6' : '#1E293B' },
                                        ]}
                                    >
                                        {t.type === 'income' ? '+' : '-'} {formatRupiah(t.amount)}
                                    </Text>
                                </TouchableOpacity>
                            ))
                        ) : (
                            <View style={styles.emptyTransactions}>
                                <Text style={styles.emptyText}>Belum ada transaksi bulan ini</Text>
                                <Text style={styles.emptySubtext}>
                                    Tekan tombol + untuk menambah transaksi
                                </Text>
                            </View>
                        )}
                    </View>
                </View>

                <View style={{ height: 100 }} />
            </ScrollView>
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
        fontSize: 14,
        color: '#64748B',
    },
    header: {
        backgroundColor: '#FFFFFF',
        paddingBottom: 16,
        paddingHorizontal: 24,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    backButton: {
        marginRight: 16,
        padding: 4,
    },
    headerCenter: {
        flex: 1,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
    },
    headerSubtitle: {
        fontSize: 10,
        fontWeight: '600',
        color: '#94A3B8',
        letterSpacing: 1,
        marginTop: 2,
    },
    headerRightButtons: {
        flexDirection: 'row',
        gap: 8,
    },
    headerIconButton: {
        padding: 8,
        borderRadius: 20,
        backgroundColor: '#F8FAFC',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingTop: 24,
    },
    balanceCard: {
        backgroundColor: '#FFFFFF',
        marginHorizontal: 24,
        padding: 24,
        borderRadius: 24,
        marginBottom: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 3,
    },
    balanceCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    balanceInfo: {
        flex: 1,
    },
    cardFab: {
        paddingHorizontal: 20,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 5,
    },
    cardFabText: {
        color: '#4F46E5', // Indigo color matching the card
        fontSize: 14,
        fontWeight: '700',
    },
    balanceLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#94A3B8',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    balanceAmount: {
        fontSize: 28,
        fontWeight: '800',
        marginTop: 4,
        marginBottom: 8,
        color: '#FFFFFF',
    },
    carryOverText: {
        fontSize: 11,
        color: '#64748B',
        marginBottom: 16,
        textAlign: 'center',
    },
    statsRow: {
        flexDirection: 'row',
        gap: 12,
    },
    statBox: {
        flex: 1,
        padding: 16,
        borderRadius: 16,
    },
    statBoxIncome: {
        backgroundColor: '#F0FDF4',
    },
    statBoxExpense: {
        backgroundColor: '#FEF2F2',
    },
    statHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
    },
    statIcon: {
        fontSize: 14,
    },
    statLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748B',
    },
    statAmount: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
    },
    menuSection: {
        paddingHorizontal: 24,
        marginBottom: 24,
    },
    menuSectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
        marginBottom: 16,
    },
    menuGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-start',
        rowGap: 20,
    },
    menuItem: {
        width: '25%',
        alignItems: 'center',
    },
    menuIconContainer: {
        width: 56,
        height: 56,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 4,
    },
    menuLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748B',
        textAlign: 'center',
    },
    insightCard: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: 24,
        marginTop: 16,
        padding: 16,
        backgroundColor: '#F8FAFC',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    insightIcon: {
        fontSize: 20,
        marginRight: 12,
    },
    insightTextContent: {
        flex: 1,
        fontSize: 13,
        fontWeight: '500',
        color: '#475569',
        lineHeight: 18,
    },
    section: {
        marginBottom: 24,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
    },
    sectionLink: {
        fontSize: 13,
        color: '#3B82F6',
        fontWeight: '600',
    },
    transactionCount: {
        fontSize: 13,
        color: '#94A3B8',
        fontWeight: '500',
    },
    categoriesContainer: {
        paddingHorizontal: 24,
        paddingVertical: 12,
        gap: 12,
    },
    categoryCard: {
        backgroundColor: '#FFFFFF',
        padding: 16,
        borderRadius: 20,
        width: 150,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 3,
        justifyContent: 'space-between',
    },
    emptyCategoryCard: {
        backgroundColor: '#FFFFFF',
        padding: 24,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        width: width - 48,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 3,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    emojiContainer: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    categoryEmoji: {
        fontSize: 16,
    },
    categoryPercent: {
        fontSize: 12,
        fontWeight: '700',
        color: '#3B82F6',
        backgroundColor: '#DBEAFE',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        overflow: 'hidden',
    },
    cardBody: {
        marginBottom: 16,
    },
    categoryName: {
        fontSize: 13,
        fontWeight: '600',
        color: '#64748B',
        marginBottom: 4,
    },
    categoryAmount: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
    },
    progressBarBg: {
        height: 6,
        backgroundColor: '#F1F5F9',
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: '#3B82F6',
        borderRadius: 3,
    },
    transactionsList: {
        paddingHorizontal: 24,
    },
    transactionItem: {
        backgroundColor: '#FFFFFF',
        padding: 16,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    transactionIcon: {
        width: 48,
        height: 48,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 16,
    },
    transactionEmoji: {
        fontSize: 20,
    },
    transactionInfo: {
        flex: 1,
    },
    transactionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1E293B',
    },
    transactionMeta: {
        fontSize: 12,
        color: '#94A3B8',
        marginTop: 2,
    },
    transactionAmount: {
        fontSize: 14,
        fontWeight: '700',
    },
    emptyTransactions: {
        backgroundColor: '#FFFFFF',
        padding: 32,
        borderRadius: 16,
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#94A3B8',
    },
    emptySubtext: {
        fontSize: 12,
        color: '#CBD5E1',
        marginTop: 4,
    },
});
