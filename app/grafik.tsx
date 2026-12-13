import { useAnalytics, useDatabase, useTransactions } from '@/database';
import { useRouter } from 'expo-router';
import { ArrowLeft, Filter, PieChart as PieChartIcon, TrendingUp, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { BarChart, PieChart } from 'react-native-gifted-charts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

const CHART_WIDTH = width - 48;

const formatRupiah = (val: number) => {
    // Short format for charts (e.g. 1.2jt)
    if (Math.abs(val) >= 1000000000) {
        return (val / 1000000000).toFixed(1) + 'M';
    }
    if (Math.abs(val) >= 1000000) {
        return (val / 1000000).toFixed(1) + 'jt';
    }
    if (Math.abs(val) >= 1000) {
        return (val / 1000).toFixed(0) + 'rb';
    }
    return val.toString();
};

const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Math.abs(val));
};

export default function GrafikScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { isReady } = useDatabase();
    const { getYearlySummary, getCategorySpending, getAvailableYears } = useAnalytics();

    const [activeTab, setActiveTab] = useState<'yearly' | 'monthly'>('yearly');
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);

    const [yearlyData, setYearlyData] = useState<any[]>([]);
    const [categoryData, setCategoryData] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showPeriodPicker, setShowPeriodPicker] = useState(false);
    const [availableYears, setAvailableYears] = useState<number[]>([]);

    // Fetch transactions for daily trend (Monthly view)
    const startDate = new Date(selectedYear, selectedMonth - 1, 1);
    const endDate = new Date(selectedYear, selectedMonth, 0); // Last day of month

    const { transactions, loading: transLoading } = useTransactions({
        startDate,
        endDate
    });

    useEffect(() => {
        const fetchData = async () => {
            if (!isReady) return;
            setLoading(true);
            try {
                // Yearly Summary
                const yearly = await getYearlySummary(selectedYear);
                setYearlyData(yearly);
                const years = await getAvailableYears();
                const currentYear = new Date().getFullYear();
                setAvailableYears([...new Set([...years, ...Array.from({ length: 11 }, (_, index) => currentYear - 10 + index)])].sort((a, b) => b - a));

                // Category Spending (for selected month if monthly, or year aggregation?)
                // Let's stick to selected month for category spending to be specific, 
                // or we could aggregate for year. Let's do month for now as getting yearly category spending isn't in hooks yet.
                // Wait, users commonly want to see category budget for the month.
                const categories = await getCategorySpending(selectedMonth, selectedYear);
                setCategoryData(categories);

            } catch (e) {
                console.error(e);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [isReady, selectedYear, selectedMonth, getAvailableYears, getCategorySpending, getYearlySummary]);

    // PREPARE CHART DATA

    // 1. Yearly Bar Chart (Income vs Expense)
    const barData = useMemo(() => {
        const data: any[] = [];
        yearlyData.forEach(m => {
            // Add Income bar
            data.push({
                value: m.income,
                label: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][m.month - 1],
                spacing: 2,
                labelWidth: 30,
                labelTextStyle: { color: '#64748B', fontSize: 10 },
                frontColor: '#10B981',
            });
            // Add Expense bar
            data.push({
                value: m.expense,
                frontColor: '#EF4444',
            });
        });
        return data;
    }, [yearlyData]);

    // 2. Daily Trend (Line/Bar Chart) - Aggregated from transactions
    const dailyData = useMemo(() => {
        if (activeTab !== 'monthly') return [];

        const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
        const dailyMap = new Array(daysInMonth).fill(0).map(() => ({ income: 0, expense: 0 }));

        transactions.forEach(t => {
            const day = t.date.getDate() - 1; // 0-indexed
            if (t.type === 'income') dailyMap[day].income += t.amount;
            else dailyMap[day].expense += t.amount;
        });

        // Convert to bar chart format (stacked or side-by-side)
        // Side by side for now
        const data: any[] = [];
        dailyMap.forEach((d, index) => {
            data.push({
                value: d.income,
                label: (index + 1).toString(),
                spacing: 2,
                labelWidth: 14,
                labelTextStyle: { color: '#64748B', fontSize: 8 },
                frontColor: '#10B981',
            });
            data.push({
                value: d.expense,
                frontColor: '#EF4444',
            });
        });
        return data;
    }, [transactions, activeTab, selectedMonth, selectedYear]);

    // 3. Pie Chart Data
    const pieChartData = useMemo(() => {
        // Colors palette
        const colors = ['#3B82F6', '#F97316', '#10B981', '#F43F5E', '#8B5CF6', '#0EA5E9', '#F59E0B', '#64748B'];
        return categoryData.map((c, idx) => ({
            value: c.amount,
            color: colors[idx % colors.length],
            text: c.percentage > 5 ? `${c.percentage.toFixed(0)}%` : '', // Only show if > 5%
            categoryName: c.categoryName, // Custom prop for legend
            amount: c.amount
        }));
    }, [categoryData]);

    // 4. Income Pie Chart Data (group by category)
    const incomePieData = useMemo(() => {
        const incomeByCategory = new Map<string, number>();
        transactions.filter(t => t.type === 'income').forEach(t => {
            const current = incomeByCategory.get(t.categoryName) || 0;
            incomeByCategory.set(t.categoryName, current + t.amount);
        });

        const colors = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#06B6D4', '#EC4899', '#14B8A6', '#F97316'];
        const data: any[] = [];
        let idx = 0;
        incomeByCategory.forEach((amount, categoryName) => {
            data.push({
                value: amount,
                color: colors[idx % colors.length],
                categoryName,
                amount
            });
            idx++;
        });
        return data;
    }, [transactions]);

    const totalIncome = activeTab === 'yearly'
        ? yearlyData.reduce((acc, curr) => acc + curr.income, 0)
        : transactions.filter(t => t.type === 'income').reduce((acc, curr) => acc + curr.amount, 0);

    const totalExpense = activeTab === 'yearly'
        ? yearlyData.reduce((acc, curr) => acc + curr.expense, 0)
        : transactions.filter(t => t.type === 'expense').reduce((acc, curr) => acc + curr.amount, 0);

    // Calculate savings rate (percentage of income saved)
    const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : 0;

    // Calculate financial health score (0-100)
    const healthScore = useMemo(() => {
        if (totalIncome === 0) return 50; // Neutral if no income

        const expenseRatio = totalExpense / totalIncome;

        if (expenseRatio <= 0.5) return 100; // Excellent - spending less than 50%
        if (expenseRatio <= 0.7) return 85;  // Very good
        if (expenseRatio <= 0.8) return 70;  // Good  
        if (expenseRatio <= 0.9) return 55;  // Fair
        if (expenseRatio <= 1.0) return 40;  // Warning
        return 20; // Critical - spending more than income
    }, [totalIncome, totalExpense]);

    if (loading && !yearlyData.length) {
        return (
            <View style={[styles.container, styles.loadingContainer]}>
                <ActivityIndicator size="large" color="#3B82F6" />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 16 : 0) }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle}>Analisis Keuangan</Text>
                    <Text style={styles.headerSubtitle}>{activeTab === 'yearly' ? `Tahun ${selectedYear}` : `${['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][selectedMonth - 1]} ${selectedYear}`}</Text>
                </View>
                <TouchableOpacity style={styles.filterButton} onPress={() => setShowPeriodPicker(true)} accessibilityRole="button" accessibilityLabel="Pilih periode grafik">
                    <Filter size={20} color="#1E293B" />
                </TouchableOpacity>
            </View>

            {/* Toggle Switch */}
            <View style={styles.toggleContainer}>
                <TouchableOpacity
                    style={[styles.toggleButton, activeTab === 'yearly' && styles.toggleButtonActive]}
                    onPress={() => setActiveTab('yearly')}
                >
                    <Text style={[styles.toggleText, activeTab === 'yearly' && styles.toggleTextActive]}>Tahunan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.toggleButton, activeTab === 'monthly' && styles.toggleButtonActive]}
                    onPress={() => setActiveTab('monthly')}
                >
                    <Text style={[styles.toggleText, activeTab === 'monthly' && styles.toggleTextActive]}>Bulanan</Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 + insets.bottom }]}
                showsVerticalScrollIndicator={false}
            >
                {/* Summary Cards */}
                <View style={styles.summaryRow}>
                    <View style={[styles.summaryCard, { backgroundColor: '#F0FDF4' }]}>
                        <TrendingUp size={20} color="#10B981" />
                        <Text style={styles.summaryLabel}>Pemasukan</Text>
                        <Text style={[styles.summaryValue, { color: '#059669' }]}>{formatRupiah(totalIncome)}</Text>
                    </View>
                    <View style={[styles.summaryCard, { backgroundColor: '#FEF2F2' }]}>
                        <TrendingUp size={20} color="#EF4444" style={{ transform: [{ rotate: '180deg' }] }} />
                        <Text style={styles.summaryLabel}>Pengeluaran</Text>
                        <Text style={[styles.summaryValue, { color: '#DC2626' }]}>{formatRupiah(totalExpense)}</Text>
                    </View>
                </View>

                {/* Main Bar Chart */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>
                            {activeTab === 'yearly' ? 'Tren Tahunan' : 'Tren Harian'}
                        </Text>
                        <View style={styles.legend}>
                            <View style={styles.legendItem}>
                                <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
                                <Text style={styles.legendText}>Masuk</Text>
                            </View>
                            <View style={styles.legendItem}>
                                <View style={[styles.dot, { backgroundColor: '#EF4444' }]} />
                                <Text style={styles.legendText}>Keluar</Text>
                            </View>
                        </View>
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <View style={{ padding: 10, alignItems: 'center' }}>
                            <BarChart
                                data={activeTab === 'yearly' ? barData : dailyData}
                                barWidth={activeTab === 'yearly' ? 12 : 8}
                                spacing={14}
                                roundedTop
                                roundedBottom
                                hideRules
                                xAxisThickness={0}
                                yAxisThickness={0}
                                yAxisTextStyle={{ color: '#94A3B8', fontSize: 10 }}
                                noOfSections={4}
                                maxValue={Math.max(
                                    ...(activeTab === 'yearly' ? barData : dailyData).map(d => d.value) || [1000]
                                ) * 1.2}
                                height={200}
                                width={activeTab === 'yearly' ? width - 80 : (dailyData.length * 24)}
                                isAnimated
                            />
                        </View>
                    </ScrollView>
                </View>

                {/* Pie Chart - Expense Allocation */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>Alokasi Pengeluaran</Text>
                        <Text style={styles.chartSubtitle}>{['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][selectedMonth - 1]}</Text>
                    </View>

                    {pieChartData.length > 0 ? (
                        <View style={styles.pieContainer}>
                            <PieChart
                                data={pieChartData}
                                donut
                                showGradient
                                sectionAutoFocus
                                radius={90}
                                innerRadius={60}
                                innerCircleColor={'#FFFFFF'}
                                centerLabelComponent={() => {
                                    return (
                                        <View style={{ justifyContent: 'center', alignItems: 'center' }}>
                                            <Text style={styles.pieTotalLabel}>Total</Text>
                                            <Text style={styles.pieTotalValue}>{formatRupiah(pieChartData.reduce((acc, c) => acc + c.value, 0))}</Text>
                                        </View>
                                    );
                                }}
                            />

                            {/* Custom Legend */}
                            <View style={styles.pieLegend}>
                                {pieChartData.map((item, index) => (
                                    <View key={index} style={styles.pieLegendItem}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                            <View style={[styles.dot, { backgroundColor: item.color, width: 12, height: 12 }]} />
                                            <Text style={styles.pieLegendText} numberOfLines={1}>{item.categoryName}</Text>
                                        </View>
                                        <Text style={styles.pieLegendValue}>{formatRupiah(item.amount)}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    ) : (
                        <View style={styles.emptyState}>
                            <PieChartIcon size={48} color="#E2E8F0" />
                            <Text style={styles.emptyText}>Belum ada data pengeluaran</Text>
                        </View>
                    )}
                </View>

                {/* Pie Chart - Income Allocation */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>Sumber Pemasukan</Text>
                        <Text style={styles.chartSubtitle}>{['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][selectedMonth - 1]}</Text>
                    </View>

                    {incomePieData.length > 0 ? (
                        <View style={styles.pieContainer}>
                            <PieChart
                                data={incomePieData}
                                donut
                                showGradient
                                sectionAutoFocus
                                radius={90}
                                innerRadius={60}
                                innerCircleColor={'#FFFFFF'}
                                centerLabelComponent={() => {
                                    return (
                                        <View style={{ justifyContent: 'center', alignItems: 'center' }}>
                                            <Text style={styles.pieTotalLabel}>Total</Text>
                                            <Text style={[styles.pieTotalValue, { color: '#10B981' }]}>{formatRupiah(totalIncome)}</Text>
                                        </View>
                                    );
                                }}
                            />
                            <View style={styles.pieLegend}>
                                {incomePieData.map((item, index) => (
                                    <View key={index} style={styles.pieLegendItem}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                            <View style={[styles.dot, { backgroundColor: item.color, width: 12, height: 12 }]} />
                                            <Text style={styles.pieLegendText} numberOfLines={1}>{item.categoryName}</Text>
                                        </View>
                                        <Text style={[styles.pieLegendValue, { color: '#10B981' }]}>{formatRupiah(item.amount)}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    ) : (
                        <View style={styles.emptyState}>
                            <TrendingUp size={48} color="#E2E8F0" />
                            <Text style={styles.emptyText}>Belum ada data pemasukan</Text>
                        </View>
                    )}
                </View>

                {/* Financial Health Score */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>🎯 Skor Kesehatan Keuangan</Text>
                    </View>

                    <View style={styles.healthScoreContainer}>
                        <View style={[
                            styles.healthScoreCircle,
                            { backgroundColor: healthScore >= 80 ? '#DCFCE7' : healthScore >= 50 ? '#FEF9C3' : '#FEE2E2' }
                        ]}>
                            <Text style={[
                                styles.healthScoreValue,
                                { color: healthScore >= 80 ? '#16A34A' : healthScore >= 50 ? '#CA8A04' : '#DC2626' }
                            ]}>
                                {healthScore}
                            </Text>
                            <Text style={styles.healthScoreLabel}>dari 100</Text>
                        </View>

                        <View style={styles.healthDetails}>
                            <Text style={[
                                styles.healthStatus,
                                { color: healthScore >= 80 ? '#16A34A' : healthScore >= 50 ? '#CA8A04' : '#DC2626' }
                            ]}>
                                {healthScore >= 80 ? '✨ Sangat Baik!' : healthScore >= 60 ? '👍 Baik' : healthScore >= 40 ? '⚠️ Perlu Perhatian' : '🚨 Kritis'}
                            </Text>
                            <Text style={styles.healthDescription}>
                                {healthScore >= 80
                                    ? 'Keuangan Anda sangat sehat. Terus pertahankan!'
                                    : healthScore >= 60
                                        ? 'Keuangan Anda cukup baik, masih ada ruang untuk perbaikan.'
                                        : healthScore >= 40
                                            ? 'Pengeluaran mendekati pemasukan. Waktunya evaluasi.'
                                            : 'Pengeluaran melebihi pemasukan. Perlu tindakan segera!'}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Savings Rate */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>💰 Rasio Menabung</Text>
                        <Text style={styles.chartSubtitle}>Idealnya 20%+</Text>
                    </View>

                    <View style={styles.savingsContainer}>
                        <View style={styles.savingsBarBg}>
                            <View style={[
                                styles.savingsBarFill,
                                {
                                    width: `${Math.min(Math.max(savingsRate, 0), 100)}%`,
                                    backgroundColor: savingsRate >= 20 ? '#10B981' : savingsRate >= 10 ? '#F59E0B' : '#EF4444'
                                }
                            ]} />
                        </View>
                        <View style={styles.savingsInfo}>
                            <Text style={[
                                styles.savingsPercent,
                                { color: savingsRate >= 20 ? '#10B981' : savingsRate >= 10 ? '#F59E0B' : '#EF4444' }
                            ]}>
                                {savingsRate.toFixed(1)}%
                            </Text>
                            <Text style={styles.savingsAmount}>
                                {formatCurrency(totalIncome - totalExpense)} tersisa
                            </Text>
                        </View>
                        <Text style={styles.savingsTip}>
                            {savingsRate >= 20
                                ? '🎉 Luar biasa! Anda sudah menabung lebih dari 20% pendapatan.'
                                : savingsRate >= 10
                                    ? '💪 Bagus! Tingkatkan sedikit lagi untuk mencapai target 20%.'
                                    : savingsRate > 0
                                        ? '🎯 Usahakan menabung minimal 10-20% dari pendapatan Anda.'
                                        : '⚠️ Anda belum menabung bulan ini. Mulai dengan menyisihkan 10% di awal bulan.'}
                        </Text>
                    </View>
                </View>

                {/* Spending Insights */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>📊 Insight Pengeluaran</Text>
                    </View>

                    {categoryData.length > 0 ? (
                        <View style={styles.insightsContainer}>
                            {/* Top Spending Category */}
                            <View style={styles.insightItem}>
                                <View style={[styles.insightIcon, { backgroundColor: '#FEE2E2' }]}>
                                    <Text style={styles.insightEmoji}>🔥</Text>
                                </View>
                                <View style={styles.insightContent}>
                                    <Text style={styles.insightTitle}>Pengeluaran Terbesar</Text>
                                    <Text style={styles.insightValue}>{categoryData[0]?.categoryName || '-'}</Text>
                                    <Text style={styles.insightDetail}>
                                        {formatCurrency(categoryData[0]?.amount || 0)} ({(categoryData[0]?.percentage || 0).toFixed(0)}% dari total)
                                    </Text>
                                </View>
                            </View>

                            {/* Daily Average */}
                            <View style={styles.insightItem}>
                                <View style={[styles.insightIcon, { backgroundColor: '#DBEAFE' }]}>
                                    <Text style={styles.insightEmoji}>📅</Text>
                                </View>
                                <View style={styles.insightContent}>
                                    <Text style={styles.insightTitle}>Rata-rata Harian</Text>
                                    <Text style={styles.insightValue}>{formatCurrency(totalExpense / new Date(selectedYear, selectedMonth, 0).getDate())}</Text>
                                    <Text style={styles.insightDetail}>Pengeluaran per hari di bulan ini</Text>
                                </View>
                            </View>

                            {/* Transaction Count */}
                            <View style={styles.insightItem}>
                                <View style={[styles.insightIcon, { backgroundColor: '#F3E8FF' }]}>
                                    <Text style={styles.insightEmoji}>📝</Text>
                                </View>
                                <View style={styles.insightContent}>
                                    <Text style={styles.insightTitle}>Total Transaksi</Text>
                                    <Text style={styles.insightValue}>{transactions.length} transaksi</Text>
                                    <Text style={styles.insightDetail}>
                                        {transactions.filter(t => t.type === 'income').length} pemasukan, {transactions.filter(t => t.type === 'expense').length} pengeluaran
                                    </Text>
                                </View>
                            </View>
                        </View>
                    ) : (
                        <Text style={styles.emptyText}>Belum ada data untuk dianalisis</Text>
                    )}
                </View>

                {/* Financial Tips */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>💡 Tips Keuangan</Text>
                    </View>

                    <View style={styles.tipsContainer}>
                        <View style={styles.tipItem}>
                            <Text style={styles.tipNumber}>1</Text>
                            <View style={styles.tipContent}>
                                <Text style={styles.tipTitle}>Aturan 50/30/20</Text>
                                <Text style={styles.tipText}>Alokasikan 50% untuk kebutuhan, 30% untuk keinginan, dan 20% untuk tabungan.</Text>
                            </View>
                        </View>

                        <View style={styles.tipItem}>
                            <Text style={styles.tipNumber}>2</Text>
                            <View style={styles.tipContent}>
                                <Text style={styles.tipTitle}>Dana Darurat</Text>
                                <Text style={styles.tipText}>Sisihkan dana darurat minimal 3-6 bulan pengeluaran bulanan.</Text>
                            </View>
                        </View>

                        <View style={styles.tipItem}>
                            <Text style={styles.tipNumber}>3</Text>
                            <View style={styles.tipContent}>
                                <Text style={styles.tipTitle}>Catat Semua Pengeluaran</Text>
                                <Text style={styles.tipText}>Pengeluaran kecil yang sering bisa jadi besar. Catat semuanya!</Text>
                            </View>
                        </View>

                        <View style={styles.tipItem}>
                            <Text style={styles.tipNumber}>4</Text>
                            <View style={styles.tipContent}>
                                <Text style={styles.tipTitle}>Tabung di Awal</Text>
                                <Text style={styles.tipText}>Sisihkan tabungan di awal bulan, bukan sisa di akhir bulan.</Text>
                            </View>
                        </View>
                    </View>
                </View>

            </ScrollView>
            <Modal visible={showPeriodPicker} transparent animationType="fade" onRequestClose={() => setShowPeriodPicker(false)}>
                <View style={styles.periodOverlay}>
                    <View style={styles.periodCard}>
                        <View style={styles.periodHeader}>
                            <Text style={styles.periodTitle}>Pilih Periode</Text>
                            <TouchableOpacity onPress={() => setShowPeriodPicker(false)} accessibilityLabel="Tutup pemilih periode">
                                <X size={22} color="#64748B" />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.periodLabel}>Tahun</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.periodOptions}>
                            {availableYears.map((year) => (
                                <TouchableOpacity key={year} onPress={() => setSelectedYear(year)} style={[styles.periodChip, selectedYear === year && styles.periodChipActive]}>
                                    <Text style={[styles.periodChipText, selectedYear === year && styles.periodChipTextActive]}>{year}</Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                        <Text style={styles.periodLabel}>Bulan</Text>
                        <View style={styles.monthOptions}>
                            {['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'].map((month, index) => (
                                <TouchableOpacity key={month} onPress={() => setSelectedMonth(index + 1)} style={[styles.monthChip, selectedMonth === index + 1 && styles.periodChipActive]}>
                                    <Text style={[styles.periodChipText, selectedMonth === index + 1 && styles.periodChipTextActive]}>{month}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TouchableOpacity style={styles.periodDone} onPress={() => setShowPeriodPicker(false)}>
                            <Text style={styles.periodDoneText}>Terapkan</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingBottom: 20,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    backButton: {
        padding: 8,
        marginLeft: -8,
    },
    headerTitleContainer: {
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
    },
    headerSubtitle: {
        fontSize: 12,
        color: '#64748B',
        marginTop: 2,
    },
    filterButton: {
        padding: 8,
        marginRight: -8,
    },
    periodOverlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(15, 23, 42, 0.45)' },
    periodCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20 },
    periodHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    periodTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    periodLabel: { marginTop: 8, marginBottom: 8, fontSize: 13, fontWeight: '600', color: '#64748B' },
    periodOptions: { gap: 8, paddingVertical: 4 },
    monthOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    periodChip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, backgroundColor: '#F1F5F9' },
    monthChip: { width: '22%', alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: '#F1F5F9' },
    periodChipActive: { backgroundColor: '#2563EB' },
    periodChipText: { color: '#475569', fontWeight: '600' },
    periodChipTextActive: { color: '#FFFFFF' },
    periodDone: { alignItems: 'center', justifyContent: 'center', minHeight: 46, marginTop: 20, borderRadius: 12, backgroundColor: '#2563EB' },
    periodDoneText: { color: '#FFFFFF', fontWeight: '700' },
    toggleContainer: {
        flexDirection: 'row',
        margin: 24,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 4,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    toggleButton: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: 12,
    },
    toggleButtonActive: {
        backgroundColor: '#3B82F6',
    },
    toggleText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#64748B',
    },
    toggleTextActive: {
        color: '#FFFFFF',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 24,
        paddingBottom: 40,
    },
    summaryRow: {
        flexDirection: 'row',
        gap: 16,
        marginBottom: 24,
    },
    summaryCard: {
        flex: 1,
        padding: 16,
        borderRadius: 20,
        alignItems: 'flex-start',
    },
    summaryLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748B',
        marginTop: 8,
    },
    summaryValue: {
        fontSize: 16,
        fontWeight: '700',
        marginTop: 4,
    },
    chartCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 20,
        marginBottom: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 3,
    },
    chartHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
    },
    chartTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
    },
    chartSubtitle: {
        fontSize: 12,
        color: '#64748B',
    },
    legend: {
        flexDirection: 'row',
        gap: 12,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    legendText: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
    },
    pieContainer: {
        alignItems: 'center',
    },
    pieTotalLabel: {
        fontSize: 10,
        color: '#64748B',
    },
    pieTotalValue: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1E293B',
    },
    pieLegend: {
        marginTop: 24,
        width: '100%',
        gap: 12,
    },
    pieLegendItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    pieLegendText: {
        fontSize: 13,
        color: '#334155',
        marginLeft: 8,
    },
    pieLegendValue: {
        fontSize: 13,
        fontWeight: '600',
        color: '#1E293B',
    },
    emptyState: {
        alignItems: 'center',
        padding: 32,
    },
    emptyText: {
        marginTop: 12,
        color: '#94A3B8',
        fontSize: 14,
    },
    // Health Score Styles
    healthScoreContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20,
    },
    healthScoreCircle: {
        width: 100,
        height: 100,
        borderRadius: 50,
        justifyContent: 'center',
        alignItems: 'center',
    },
    healthScoreValue: {
        fontSize: 32,
        fontWeight: '800',
    },
    healthScoreLabel: {
        fontSize: 10,
        color: '#64748B',
    },
    healthDetails: {
        flex: 1,
    },
    healthStatus: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 4,
    },
    healthDescription: {
        fontSize: 13,
        color: '#64748B',
        lineHeight: 18,
    },
    // Savings Styles
    savingsContainer: {
        gap: 12,
    },
    savingsBarBg: {
        height: 16,
        backgroundColor: '#F1F5F9',
        borderRadius: 8,
        overflow: 'hidden',
    },
    savingsBarFill: {
        height: '100%',
        borderRadius: 8,
    },
    savingsInfo: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    savingsPercent: {
        fontSize: 24,
        fontWeight: '800',
    },
    savingsAmount: {
        fontSize: 14,
        color: '#64748B',
    },
    savingsTip: {
        fontSize: 13,
        color: '#64748B',
        lineHeight: 18,
        backgroundColor: '#F8FAFC',
        padding: 12,
        borderRadius: 12,
    },
    // Insights Styles
    insightsContainer: {
        gap: 16,
    },
    insightItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    insightIcon: {
        width: 44,
        height: 44,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    insightEmoji: {
        fontSize: 20,
    },
    insightContent: {
        flex: 1,
    },
    insightTitle: {
        fontSize: 11,
        fontWeight: '600',
        color: '#94A3B8',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    insightValue: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
        marginTop: 2,
    },
    insightDetail: {
        fontSize: 12,
        color: '#64748B',
        marginTop: 2,
    },
    // Tips Styles
    tipsContainer: {
        gap: 16,
    },
    tipItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    tipNumber: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#EEF2FF',
        color: '#6366F1',
        fontSize: 14,
        fontWeight: '700',
        textAlign: 'center',
        textAlignVertical: 'center',
        lineHeight: 28,
    },
    tipContent: {
        flex: 1,
    },
    tipTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1E293B',
    },
    tipText: {
        fontSize: 13,
        color: '#64748B',
        marginTop: 2,
        lineHeight: 18,
    },
});
