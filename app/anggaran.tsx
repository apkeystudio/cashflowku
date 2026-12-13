import { useCategories } from '@/database';
import { useBudgets } from '@/database/hooks';
import { Budget } from '@/database/service';
import { formatRupiahInput, parseRupiahInput } from '@/utils/currency';
import { useRouter } from 'expo-router';
import { ArrowLeft, Calendar, ChevronDown, Edit2, Plus, Target, Trash2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const categoryEmojiMap: Record<string, string> = {
    'Gaji': '💼', 'Bonus': '🎁', 'Investasi': '📈', 'Lainnya': '📌',
    'Makanan': '🍔', 'Transportasi': '🚗', 'Belanja': '🛍️', 'Tagihan': '⚡',
    'Hiburan': '🎮', 'Kesehatan': '❤️', 'Pendidikan': '🎓', 'Donasi': '💝',
};

export default function AnggaranScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;

    const [selectedYear, setSelectedYear] = useState(currentYear);
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
    const [showYearPicker, setShowYearPicker] = useState(false);
    const availableYears = [currentYear - 1, currentYear, currentYear + 1];

    const { budgets, loading, saveBudget, deleteBudget } = useBudgets(selectedMonth, selectedYear);
    const { categories: expenseCategories } = useCategories('expense');

    // Add/Edit Modal State
    const [isModalVisible, setModalVisible] = useState(false);
    const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<string>('');
    const [amountInput, setAmountInput] = useState('');

    const getEmoji = (name: string) => categoryEmojiMap[name] || '📌';

    const formatRupiah = (val: number) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
        }).format(val);
    };

    const handleSaveBudget = async () => {
        const parsedAmount = parseRupiahInput(amountInput);
        if (!selectedCategory || parsedAmount <= 0) {
            Alert.alert('Error', 'Silakan pilih kategori dan masukkan nominal anggaran yang valid.');
            return;
        }

        const success = await saveBudget(selectedCategory, parsedAmount);
        if (success) {
            setModalVisible(false);
            setEditingBudget(null);
            setSelectedCategory('');
            setAmountInput('');
        } else {
            Alert.alert('Gagal menyimpan anggaran', 'Periksa kategori dan nominal lalu coba lagi.');
        }
    };

    const handleDeleteBudget = (id: number, category: string) => {
        Alert.alert(
            'Hapus Anggaran',
            `Apakah Anda yakin ingin menghapus anggaran untuk ${category}?`,
            [
                { text: 'Batal', style: 'cancel' },
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: async () => {
                        const success = await deleteBudget(id);
                        if (!success) Alert.alert('Gagal menghapus anggaran', 'Coba lagi beberapa saat.');
                    }
                }
            ]
        );
    };

    const openAddModal = () => {
        setEditingBudget(null);
        if (expenseCategories.length > 0) {
            setSelectedCategory(expenseCategories[0].name);
        }
        setAmountInput('');
        setModalVisible(true);
    };

    const openEditModal = (budget: Budget) => {
        setEditingBudget(budget);
        setSelectedCategory(budget.category_name);
        setAmountInput(budget.amount.toString());
        setModalVisible(true);
    };

    // Calculate Summary
    const totalBudget = useMemo(() => budgets.reduce((sum, b) => sum + b.amount, 0), [budgets]);
    const totalSpent = useMemo(() => budgets.reduce((sum, b) => sum + b.spent, 0), [budgets]);
    const overallProgress = totalBudget > 0 ? Math.min((totalSpent / totalBudget) * 100, 100) : 0;

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 24 : 0) }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Anggaran Bulanan</Text>
                <View style={{ width: 24 }} />
            </View>

            {/* Filters */}
            <View style={styles.filterSection}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthScroll} contentContainerStyle={{ paddingRight: 48 }}>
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
                                    <Text style={[styles.yearOptionText, year === selectedYear && styles.yearOptionTextActive]}>
                                        {year}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Summary Card */}
                <View style={styles.summaryCard}>
                    <View style={styles.summaryHeader}>
                        <Target size={24} color="#3B82F6" />
                        <Text style={styles.summaryTitle}>Total Anggaran {MONTH_NAMES[selectedMonth - 1]}</Text>
                    </View>
                    <View style={styles.summaryValues}>
                        <View>
                            <Text style={styles.summaryLabel}>Terpakai</Text>
                            <Text style={styles.summarySpent}>{formatRupiah(totalSpent)}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                            <Text style={styles.summaryLabel}>Total Anggaran</Text>
                            <Text style={styles.summaryLimit}>{formatRupiah(totalBudget)}</Text>
                        </View>
                    </View>
                    <View style={styles.summaryProgressBg}>
                        <View style={[styles.summaryProgressFill, { width: `${overallProgress}%`, backgroundColor: overallProgress >= 90 ? '#EF4444' : overallProgress >= 75 ? '#F59E0B' : '#3B82F6' }]} />
                    </View>
                </View>

                {/* Budget List */}
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Anggaran Kategori</Text>
                    <TouchableOpacity style={styles.addButton} onPress={openAddModal}>
                        <Plus size={16} color="#FFFFFF" />
                        <Text style={styles.addButtonText}>Tambah</Text>
                    </TouchableOpacity>
                </View>

                {loading ? (
                    <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 40 }} />
                ) : budgets.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Target size={48} color="#CBD5E1" />
                        <Text style={styles.emptyTitle}>Belum Ada Anggaran</Text>
                        <Text style={styles.emptyText}>Atur batas pengeluaran untuk setiap kategori agar keuangan Anda lebih terkontrol.</Text>
                    </View>
                ) : (
                    budgets.map((budget) => {
                        const progress = budget.amount > 0 ? (budget.spent / budget.amount) * 100 : 0;
                        const cappedProgress = Math.min(progress, 100);
                        const isOver = progress > 100;
                        const progressColor = isOver ? '#EF4444' : progress >= 80 ? '#F59E0B' : '#10B981';

                        return (
                            <View key={budget.id} style={styles.budgetCard}>
                                <View style={styles.budgetHeader}>
                                    <View style={styles.categoryInfo}>
                                        <Text style={styles.categoryEmoji}>{getEmoji(budget.category_name)}</Text>
                                        <Text style={styles.categoryName}>{budget.category_name}</Text>
                                    </View>
                                    <View style={styles.budgetActions}>
                                        <TouchableOpacity style={styles.actionBtn} onPress={() => openEditModal(budget)}>
                                            <Edit2 size={16} color="#64748B" />
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.actionBtn} onPress={() => handleDeleteBudget(budget.id, budget.category_name)}>
                                            <Trash2 size={16} color="#EF4444" />
                                        </TouchableOpacity>
                                    </View>
                                </View>

                                <View style={styles.budgetStats}>
                                    <Text style={[styles.spentAmount, { color: isOver ? '#EF4444' : '#1E293B' }]}>
                                        {formatRupiah(budget.spent)}
                                    </Text>
                                    <Text style={styles.limitAmount}>dari {formatRupiah(budget.amount)}</Text>
                                </View>

                                <View style={styles.progressBarBg}>
                                    <View style={[styles.progressBarFill, { width: `${cappedProgress}%`, backgroundColor: progressColor }]} />
                                </View>
                                
                                {isOver && (
                                    <Text style={styles.overbudgetText}>Melebihi anggaran sebesar {formatRupiah(budget.spent - budget.amount)}</Text>
                                )}
                            </View>
                        );
                    })
                )}
                {budgets.length > 0 && (
                    <Text style={{ color: '#94A3B8', fontSize: 12, marginTop: 4 }}>
                        Notifikasi otomatis dikirim saat pemakaian mencapai 80% dan 100%.
                    </Text>
                )}
                
                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Add/Edit Modal */}
            <Modal visible={isModalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={() => setModalVisible(false)}>
                        <View style={styles.modalOverlay} />
                    </TouchableWithoutFeedback>
                    <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                        <Text style={styles.modalTitle}>{editingBudget ? 'Edit Anggaran' : 'Tambah Anggaran Baru'}</Text>
                        
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Kategori Pengeluaran</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
                                {expenseCategories.map(cat => (
                                    <TouchableOpacity
                                        key={cat.id}
                                        style={[styles.categoryOption, selectedCategory === cat.name && styles.categoryOptionActive]}
                                        onPress={() => setSelectedCategory(cat.name)}
                                    >
                                        <Text style={styles.categoryOptionEmoji}>{cat.icon}</Text>
                                        <Text style={[styles.categoryOptionText, selectedCategory === cat.name && styles.categoryOptionTextActive]}>
                                            {cat.name}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Limit Anggaran (Bulan ini)</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Rp 0"
                                keyboardType="numeric"
                                value={amountInput}
                                onChangeText={(text) => setAmountInput(formatRupiahInput(text))}
                            />
                        </View>

                        <View style={styles.rowButtons}>
                            <TouchableOpacity style={[styles.submitButton, styles.cancelButton]} onPress={() => setModalVisible(false)}>
                                <Text style={styles.cancelButtonText}>Batal</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.submitButton, { flex: 1 }]} onPress={handleSaveBudget}>
                                <Text style={styles.submitButtonText}>Simpan</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    backButton: { padding: 8, marginLeft: -8, borderRadius: 20 },
    headerTitle: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
    filterSection: { backgroundColor: '#FFFFFF', paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    monthScroll: { paddingHorizontal: 24, marginVertical: 12 },
    monthChip: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#F1F5F9', borderRadius: 20, marginRight: 8 },
    monthChipActive: { backgroundColor: '#3B82F6' },
    monthChipText: { fontSize: 13, fontWeight: '500', color: '#64748B' },
    monthChipTextActive: { color: '#FFFFFF' },
    yearRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, position: 'relative' },
    yearSelector: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#F1F5F9', borderRadius: 12 },
    yearText: { fontSize: 13, fontWeight: '600', color: '#1E293B' },
    yearDropdown: { position: 'absolute', top: 44, left: 24, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 5, zIndex: 100 },
    yearOption: { paddingHorizontal: 20, paddingVertical: 12 },
    yearOptionText: { fontSize: 14, color: '#64748B' },
    yearOptionTextActive: { color: '#3B82F6', fontWeight: '700' },
    scrollContent: { padding: 24 },
    summaryCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, marginBottom: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
    summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
    summaryTitle: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
    summaryValues: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
    summaryLabel: { fontSize: 12, color: '#64748B', marginBottom: 4 },
    summarySpent: { fontSize: 24, fontWeight: '800', color: '#1E293B' },
    summaryLimit: { fontSize: 16, fontWeight: '600', color: '#94A3B8', marginTop: 8 },
    summaryProgressBg: { height: 8, backgroundColor: '#F1F5F9', borderRadius: 4, overflow: 'hidden' },
    summaryProgressFill: { height: '100%', borderRadius: 4 },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    sectionTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    addButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#3B82F6', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, gap: 4 },
    addButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
    budgetCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
    budgetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    categoryInfo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    categoryEmoji: { fontSize: 20 },
    categoryName: { fontSize: 15, fontWeight: '600', color: '#1E293B' },
    budgetActions: { flexDirection: 'row', gap: 8 },
    actionBtn: { padding: 4 },
    budgetStats: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginBottom: 12 },
    spentAmount: { fontSize: 18, fontWeight: '700' },
    limitAmount: { fontSize: 13, color: '#64748B' },
    progressBarBg: { height: 6, backgroundColor: '#F1F5F9', borderRadius: 3, overflow: 'hidden' },
    progressBarFill: { height: '100%', borderRadius: 3 },
    overbudgetText: { fontSize: 11, color: '#EF4444', marginTop: 8, fontWeight: '500' },
    emptyState: { alignItems: 'center', paddingVertical: 48 },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: '#94A3B8', marginTop: 16 },
    emptyText: { fontSize: 13, color: '#CBD5E1', textAlign: 'center', marginTop: 8, paddingHorizontal: 24 },
    modalContainer: { flex: 1, justifyContent: 'flex-end' },
    modalOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15, 23, 42, 0.4)' },
    modalContent: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 20 },
    modalTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B', marginBottom: 24 },
    inputGroup: { marginBottom: 20 },
    label: { fontSize: 13, fontWeight: '600', color: '#64748B', marginBottom: 8 },
    input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: '#1E293B' },
    categoryScroll: { flexDirection: 'row' },
    categoryOption: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, marginRight: 8, gap: 6 },
    categoryOptionActive: { backgroundColor: '#EFF6FF', borderColor: '#3B82F6' },
    categoryOptionEmoji: { fontSize: 16 },
    categoryOptionText: { fontSize: 13, color: '#64748B', fontWeight: '500' },
    categoryOptionTextActive: { color: '#3B82F6', fontWeight: '600' },
    rowButtons: { flexDirection: 'row', gap: 12, marginTop: 12 },
    submitButton: { backgroundColor: '#3B82F6', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
    submitButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
    cancelButton: { backgroundColor: '#F1F5F9', flex: 1 },
    cancelButtonText: { color: '#64748B', fontSize: 15, fontWeight: '600' },
});
