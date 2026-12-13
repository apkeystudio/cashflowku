import { useCategories, useInvestments } from '@/database';
import { AllocationChart } from '@/components/AllocationChart';
import { calculateAllocation, summarizePortfolio } from '@/utils/investment';
import { formatRupiahInput, parseRupiahInput } from '@/utils/currency';
import { useRouter } from 'expo-router';
import { ArrowLeft, ArrowUpRight, Edit2, Plus, Trash2, TrendingUp, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Math.abs(val));
};

export default function InvestasiScreen() {
    const router = useRouter();
    const { investments, loading, addInvestment, sellInvestment, updateInvestmentPrice, deleteInvestment } = useInvestments();
    const { categories: expenseCategories } = useCategories('expense');
    const { categories: incomeCategories } = useCategories('income');
    const insets = useSafeAreaInsets();

    // Modals match logic
    const [isAddModalVisible, setAddModalVisible] = useState(false);
    const [isSellModalVisible, setSellModalVisible] = useState(false);
    const [selectedInvestmentId, setSelectedInvestmentId] = useState<number | null>(null);
    const [priceTarget, setPriceTarget] = useState<{ id: number; name: string } | null>(null);
    const [currentPriceInput, setCurrentPriceInput] = useState('');

    // Add Form State
    const [name, setName] = useState('');
    const [type, setType] = useState('Saham'); // Default type
    const [buyPrice, setBuyPrice] = useState('');
    const [quantity, setQuantity] = useState('');
    const [note, setNote] = useState('');
    const [recordBuyToCashflow, setRecordBuyToCashflow] = useState(true);

    // Sell Form State
    const [sellPrice, setSellPrice] = useState('');
    const [sellQuantity, setSellQuantity] = useState('');
    const [recordSellToCashflow, setRecordSellToCashflow] = useState(true);

    const handleAdd = async () => {
        if (!name.trim() || !buyPrice.trim() || !quantity.trim()) {
            Alert.alert('Error', 'Mohon lengkapi nama, harga beli, dan jumlah.');
            return;
        }

        const numericPrice = parseRupiahInput(buyPrice);
        const numericQty = parseFloat(quantity.replace(/,/, '.')) || 0;

        // Fallback category for expense (Investasi)
        const categoryId = expenseCategories.find(c => c.name === 'Investasi')?.id || expenseCategories[0]?.id || 1;

        const success = await addInvestment({
            name,
            type,
            buyPrice: numericPrice,
            quantity: numericQty,
            buyDate: new Date().toISOString(),
            note,
            createTransaction: recordBuyToCashflow,
            categoryId,
            categoryName: 'Investasi'
        });

        if (success) {
            setAddModalVisible(false);
            resetAddForm();
        }
    };

    const handleSell = async () => {
        if (!selectedInvestmentId || !sellPrice.trim() || !sellQuantity.trim()) {
            Alert.alert('Error', 'Mohon lengkapi data penjualan.');
            return;
        }

        const numericPrice = parseRupiahInput(sellPrice);
        const numericQty = parseFloat(sellQuantity.replace(/,/, '.')) || 0;

        // Fallback category for income (Investasi)
        const categoryId = incomeCategories.find(c => c.name === 'Investasi')?.id || incomeCategories[0]?.id || 1;

        const success = await sellInvestment(selectedInvestmentId, {
            sellPrice: numericPrice,
            quantity: numericQty,
            date: new Date().toISOString(),
            createTransaction: recordSellToCashflow,
            categoryId,
            categoryName: 'Investasi'
        });

        if (success) {
            setSellModalVisible(false);
            resetSellForm();
        }
    };

    const handleDeleteInvestment = (item: { id: number; name: string }) => {
        Alert.alert(
            'Hapus Investasi',
            `Hapus "${item.name}" dari portofolio? Riwayat transaksi beli/jual tetap tersimpan di Cashflow.`,
            [
                { text: 'Batal', style: 'cancel' },
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: async () => {
                        const success = await deleteInvestment(item.id);
                        if (!success) Alert.alert('Gagal', 'Investasi tidak dapat dihapus. Coba lagi.');
                    },
                },
            ],
        );
    };

    const handleUpdatePrice = async () => {
        const currentPrice = parseRupiahInput(currentPriceInput);
        if (!priceTarget || currentPrice <= 0) {
            Alert.alert('Error', 'Masukkan harga pasar yang valid.');
            return;
        }
        const success = await updateInvestmentPrice(priceTarget.id, currentPrice);
        if (success) {
            setPriceTarget(null);
            setCurrentPriceInput('');
        } else {
            Alert.alert('Error', 'Gagal memperbarui harga pasar investasi.');
        }
    };

    const resetAddForm = () => {
        setName('');
        setType('Saham');
        setBuyPrice('');
        setQuantity('');
        setNote('');
        setRecordBuyToCashflow(true);
    };

    const resetSellForm = () => {
        setSellPrice('');
        setSellQuantity('');
        setRecordSellToCashflow(true);
        setSelectedInvestmentId(null);
    };

    const openSellModal = (item: any) => {
        setSelectedInvestmentId(item.id);
        setSellQuantity(item.quantity.toString());
        setSellPrice(item.currentPrice.toString()); // Default to current/last known price
        setSellModalVisible(true);
    };

    const portfolio = summarizePortfolio(investments);
    const totalPortfolioValue = portfolio.totalValue;
    const totalPotentialPL = portfolio.totalPL;
    const isProfitable = totalPotentialPL >= 0;
    const allocation = calculateAllocation(investments);

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 16 : 0) }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Portofolio Investasi</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 100 + insets.bottom }]}>
                {/* Summary Card */}
                <View style={[styles.summaryCard, { backgroundColor: isProfitable ? '#10B981' : '#EF4444' }]}>
                    <Text style={styles.summaryLabel}>Total Nilai Portofolio</Text>
                    <Text style={styles.summaryAmount}>{formatRupiah(totalPortfolioValue)}</Text>

                    <View style={styles.plContainer}>
                        <Text style={styles.plLabel}>Estimasi Keuntungan/Kerugian:</Text>
                        <Text style={styles.plValue}>
                            {isProfitable ? '+' : ''}{formatRupiah(totalPotentialPL)}
                        </Text>
                        <Text style={styles.plPercent}>
                            {portfolio.returnPercent >= 0 ? '+' : ''}{portfolio.returnPercent.toLocaleString('id-ID')}% dari modal {formatRupiah(portfolio.totalCost)}
                        </Text>
                    </View>
                </View>

                {allocation.length > 0 && (
                    <View style={styles.allocationCard}>
                        <Text style={styles.allocationTitle}>Alokasi Aset</Text>
                        <AllocationChart slices={allocation} />
                    </View>
                )}

                {loading ? (
                    <ActivityIndicator size="large" color="#8B5CF6" style={{ marginTop: 20 }} />
                ) : (
                    <View style={styles.listContainer}>
                        {investments.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyText}>Belum ada aset investasi.</Text>
                            </View>
                        ) : (
                            investments.filter(i => i.quantity > 0).map((item) => {
                                const marketValue = item.quantity * item.currentPrice;
                                const pl = marketValue - (item.quantity * item.buyPrice);
                                const plPercent = ((item.currentPrice - item.buyPrice) / item.buyPrice) * 100;
                                const isGain = pl >= 0;

                                return (
                                    <View key={item.id} style={styles.card}>
                                        <View style={styles.cardHeader}>
                                            <View style={styles.iconContainer}>
                                                <TrendingUp size={20} color="#8B5CF6" />
                                            </View>
                                            <View style={styles.cardInfo}>
                                                <Text style={styles.cardTitle}>{item.name}</Text>
                                                <Text style={styles.cardSubtitle}>{item.type} • {item.quantity} Unit</Text>
                                            </View>
                                            <View style={[styles.statusBadge, isGain ? styles.statusGain : styles.statusLoss]}>
                                                <Text style={[styles.statusText, isGain ? { color: '#059669' } : { color: '#DC2626' }]}>
                                                    {isGain ? '+' : ''}{plPercent.toFixed(1)}%
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.cardBody}>
                                            <View style={styles.row}>
                                                <Text style={styles.label}>Nilai Sekarang</Text>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                                    <Text style={styles.value}>{formatRupiah(marketValue)}</Text>
                                                    <TouchableOpacity
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`Ubah harga pasar ${item.name}`}
                                                        onPress={() => {
                                                            setPriceTarget({ id: item.id, name: item.name });
                                                            setCurrentPriceInput(formatRupiahInput(item.currentPrice));
                                                        }}
                                                    >
                                                        <Edit2 size={15} color="#8B5CF6" />
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                            <View style={styles.row}>
                                                <Text style={styles.label}>Harga Beli Rata-rata</Text>
                                                <Text style={styles.value}>{formatRupiah(item.buyPrice)}</Text>
                                            </View>
                                            <View style={styles.row}>
                                                <Text style={styles.label}>Gain/Loss</Text>
                                                <Text style={[styles.value, isGain ? { color: '#10B981' } : { color: '#EF4444' }]}>
                                                    {isGain ? '+' : ''}{formatRupiah(pl)}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.cardActions}>
                                            <TouchableOpacity style={styles.sellButton} onPress={() => openSellModal(item)}>
                                                <Text style={styles.sellButtonText}>Jual Aset</Text>
                                                <ArrowUpRight size={14} color="#8B5CF6" />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.deleteButton}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Hapus investasi ${item.name}`}
                                                onPress={() => handleDeleteInvestment(item)}
                                            >
                                                <Trash2 size={16} color="#EF4444" />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </View>
                )}
            </ScrollView>

            <TouchableOpacity style={[styles.fab, { bottom: 24 + insets.bottom }]} onPress={() => setAddModalVisible(true)}>
                <Plus size={24} color="#FFFFFF" />
            </TouchableOpacity>

            {/* ADD ASSET MODAL */}
            <Modal visible={isAddModalVisible} transparent animationType="slide" onRequestClose={() => setAddModalVisible(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                        <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>Beli Aset Baru</Text>
                                <TouchableOpacity onPress={() => setAddModalVisible(false)}>
                                    <X size={24} color="#64748B" />
                                </TouchableOpacity>
                            </View>

                            <ScrollView showsVerticalScrollIndicator={false}>
                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Nama Aset</Text>
                                    <TextInput style={styles.input} placeholder="Contoh: BBCA, Bitcoin, Emas" value={name} onChangeText={setName} />
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Tipe</Text>
                                    <TextInput style={styles.input} placeholder="Saham, Kripto, Reksadana..." value={type} onChangeText={setType} />
                                </View>

                                <View style={styles.rowInput}>
                                    <View style={[styles.inputGroup, { flex: 1, marginRight: 8 }]}>
                                        <Text style={styles.inputLabel}>Harga Beli (Satuan)</Text>
                                        <TextInput style={styles.input} placeholder="0" value={buyPrice} onChangeText={(text) => setBuyPrice(formatRupiahInput(text))} keyboardType="numeric" />
                                    </View>
                                    <View style={[styles.inputGroup, { flex: 1, marginLeft: 8 }]}>
                                        <Text style={styles.inputLabel}>Jumlah (Unit)</Text>
                                        <TextInput style={styles.input} placeholder="0" value={quantity} onChangeText={setQuantity} keyboardType="numeric" />
                                    </View>
                                </View>

                                <View style={styles.switchContainer}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.switchLabel}>Catat ke Cashflow</Text>
                                        <Text style={styles.switchDesc}>Otomatis catat sebagai Pengeluaran (Uang Keluar)</Text>
                                    </View>
                                    <Switch
                                        value={recordBuyToCashflow}
                                        onValueChange={setRecordBuyToCashflow}
                                        trackColor={{ false: '#767577', true: '#8B5CF6' }}
                                    />
                                </View>

                                <TouchableOpacity style={styles.submitButton} onPress={handleAdd}>
                                    <Text style={styles.submitButtonText}>Simpan ke Portofolio</Text>
                                </TouchableOpacity>
                            </ScrollView>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>

            <Modal visible={priceTarget !== null} transparent animationType="fade" onRequestClose={() => setPriceTarget(null)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                        <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>Perbarui Harga Pasar</Text>
                                <TouchableOpacity onPress={() => setPriceTarget(null)}><X size={24} color="#64748B" /></TouchableOpacity>
                            </View>
                            <Text style={styles.inputLabel}>{priceTarget?.name}</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Harga per unit (Rp)"
                                value={currentPriceInput}
                                onChangeText={(value) => setCurrentPriceInput(formatRupiahInput(value))}
                                keyboardType="numeric"
                            />
                            <TouchableOpacity style={styles.submitButton} onPress={handleUpdatePrice}>
                                <Text style={styles.submitButtonText}>Simpan Harga</Text>
                            </TouchableOpacity>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>

            {/* SELL ASSET MODAL */}
            <Modal visible={isSellModalVisible} transparent animationType="slide" onRequestClose={() => setSellModalVisible(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                        <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>Jual Aset</Text>
                                <TouchableOpacity onPress={() => setSellModalVisible(false)}>
                                    <X size={24} color="#64748B" />
                                </TouchableOpacity>
                            </View>

                            <ScrollView showsVerticalScrollIndicator={false}>
                                <View style={styles.rowInput}>
                                    <View style={[styles.inputGroup, { flex: 1, marginRight: 8 }]}>
                                        <Text style={styles.inputLabel}>Harga Jual (Satuan)</Text>
                                        <TextInput style={styles.input} placeholder="0" value={sellPrice} onChangeText={(text) => setSellPrice(formatRupiahInput(text))} keyboardType="numeric" />
                                    </View>
                                    <View style={[styles.inputGroup, { flex: 1, marginLeft: 8 }]}>
                                        <Text style={styles.inputLabel}>Jumlah (Unit)</Text>
                                        <TextInput style={styles.input} placeholder="0" value={sellQuantity} onChangeText={setSellQuantity} keyboardType="numeric" />
                                    </View>
                                </View>

                                <View style={[styles.switchContainer, { backgroundColor: '#ECFDF5' }]}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={[styles.switchLabel, { color: '#10B981' }]}>Catat ke Cashflow</Text>
                                        <Text style={[styles.switchDesc, { color: '#059669' }]}>Otomatis catat sebagai Pemasukan (Uang Masuk)</Text>
                                    </View>
                                    <Switch
                                        value={recordSellToCashflow}
                                        onValueChange={setRecordSellToCashflow}
                                        trackColor={{ false: '#767577', true: '#10B981' }}
                                    />
                                </View>

                                <TouchableOpacity style={[styles.submitButton, { backgroundColor: '#F43F5E' }]} onPress={handleSell}>
                                    <Text style={styles.submitButtonText}>Konfirmasi Penjualan</Text>
                                </TouchableOpacity>
                            </ScrollView>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    backButton: { marginRight: 16 },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    content: { padding: 20 },
    summaryCard: { borderRadius: 24, padding: 24, marginBottom: 24, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
    summaryLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, opacity: 0.9 },
    summaryAmount: { color: '#FFFFFF', fontSize: 32, fontWeight: '800', marginTop: 8, marginBottom: 16 },
    plContainer: { backgroundColor: 'rgba(255,255,255,0.2)', padding: 12, borderRadius: 12, flexDirection: 'row', justifyContent: 'space-between' },
    plLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
    plValue: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    plPercent: { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 4 },
    allocationCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, marginBottom: 16 },
    allocationTitle: { color: '#1E293B', fontSize: 15, fontWeight: '700', marginBottom: 12 },
    listContainer: {},
    card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    iconContainer: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#F3E8FF', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    cardInfo: { flex: 1 },
    cardTitle: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
    cardSubtitle: { fontSize: 13, color: '#64748B' },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
    statusGain: { backgroundColor: '#D1FAE5' },
    statusLoss: { backgroundColor: '#FEE2E2' },
    statusText: { fontSize: 10, fontWeight: '700' },
    cardBody: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 12, gap: 8 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 12, color: '#64748B' },
    value: { fontSize: 12, fontWeight: '600', color: '#334155' },
    sellButton: { marginTop: 16, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, backgroundColor: '#F3E8FF', borderRadius: 12 },
    sellButtonText: { color: '#8B5CF6', fontWeight: '700', fontSize: 12 },
    cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    deleteButton: { marginTop: 16, width: 42, height: 40, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FEF2F2', borderRadius: 12 },
    fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: '#8B5CF6', justifyContent: 'center', alignItems: 'center', elevation: 8, shadowColor: '#8B5CF6', shadowOpacity: 0.3, shadowRadius: 8 },
    emptyState: { alignItems: 'center', padding: 20 },
    emptyText: { color: '#94A3B8' },
    modalContainer: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
    modalContent: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    modalTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    inputGroup: { marginBottom: 16 },
    inputLabel: { fontSize: 14, fontWeight: '600', color: '#1E293B', marginBottom: 8 },
    input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, fontSize: 16, color: '#1E293B' },
    rowInput: { flexDirection: 'row', justifyContent: 'space-between' },
    submitButton: { backgroundColor: '#8B5CF6', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
    submitButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
    switchContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F3E8FF', padding: 12, borderRadius: 12, marginBottom: 16 },
    switchLabel: { fontSize: 14, fontWeight: '700', color: '#8B5CF6' },
    switchDesc: { fontSize: 11, color: '#6D28D9', marginTop: 2 },
});
