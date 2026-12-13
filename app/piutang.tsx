import { useCategories, useFinancing } from '@/database';
import { FinancingPaymentModal } from '@/components/FinancingPaymentModal';
import { fromLocalDateString, toDateInputValue, toLocalDateString } from '@/database/date';
import DateTimePicker from '@react-native-community/datetimepicker';
import { formatRupiahInput, parseRupiahInput } from '@/utils/currency';
import { useRouter } from 'expo-router';
import { ArrowLeft, Clock, Plus, Trash2, User, X } from 'lucide-react-native';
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
import { cancelDueDateReminder, scheduleDueDateReminder } from '@/utils/notifications';

const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Math.abs(val));
};

export default function PiutangScreen() {
    const router = useRouter();
    const { financing, loading, addFinancing, recordPayment, deleteFinancing } = useFinancing('receivable');
    const { categories } = useCategories('expense');
    const { categories: incomeCategories } = useCategories('income');
    const insets = useSafeAreaInsets();

    const [isModalVisible, setModalVisible] = useState(false);
    const [paymentTarget, setPaymentTarget] = useState<(typeof financing)[number] | null>(null);

    // Form State
    const [name, setName] = useState('');
    const [amount, setAmount] = useState('');
    const [person, setPerson] = useState(''); // Creditor/Debtor name
    const [dueDate, setDueDate] = useState('');
    const [showDueDatePicker, setShowDueDatePicker] = useState(false);
    const [note, setNote] = useState('');

    // New Fields
    const [paymentType, setPaymentType] = useState<'one_time' | 'installment'>('one_time');
    const [tenor, setTenor] = useState('1');
    const [recordToCashflow, setRecordToCashflow] = useState(true);

    const handleAdd = async () => {
        if (!name.trim() || !amount.trim() || !person.trim()) {
            Alert.alert('Error', 'Mohon lengkapi nama, jumlah, dan nama peminjam.');
            return;
        }

        const numericAmount = parseRupiahInput(amount);
        const numericTenor = parseInt(tenor.replace(/[^0-9]/g, '')) || 1;
        const finalTenor = paymentType === 'one_time' ? 1 : numericTenor;

        // Find a fallback category
        const categoryId = categories.find(c => c.name === 'Lainnya')?.id || categories[0]?.id || 1;

        const startDate = toLocalDateString(new Date());
        if (dueDate && dueDate < startDate) {
            Alert.alert('Tanggal tidak valid', 'Jatuh tempo tidak boleh sebelum tanggal mulai.');
            return;
        }
        const financingId = await addFinancing({
            name,
            type: 'receivable',
            totalAmount: numericAmount,
            startDate,
            creditor: person,
            note,
            dueDate: dueDate || undefined,
            paymentType,
            tenor: finalTenor,
            monthlyPayment: numericAmount / finalTenor,
            createTransaction: recordToCashflow,
            categoryId,
            categoryName: 'Lainnya'
        });

        if (financingId !== null) {
            if (dueDate) {
                await scheduleDueDateReminder({
                    financingId,
                    title: 'Piutang Jatuh Tempo',
                    body: `Waktunya menagih! Piutang "${name}" sebesar ${formatRupiah(numericAmount)} dari ${person} jatuh tempo {when}.`,
                    dueDate,
                });
            }
            setModalVisible(false);
            resetForm();
        }
    };

    const handleRecordPayment = async (paymentAmount: number, paymentNote: string) => {
        if (!paymentTarget) return false;
        const category = incomeCategories.find((item) => item.name === 'Lainnya') ?? incomeCategories[0];
        if (!category) {
            Alert.alert('Kategori belum tersedia', 'Tambahkan kategori pemasukan sebelum mencatat pembayaran.');
            return false;
        }
        const success = await recordPayment(paymentTarget.id, paymentAmount, toLocalDateString(new Date()), paymentNote, category.id, category.name);
        if (success && paymentAmount >= paymentTarget.remainingAmount) await cancelDueDateReminder(paymentTarget.id);
        if (!success) Alert.alert('Gagal', 'Pembayaran tidak dapat dicatat. Periksa kembali sisa piutang dan coba lagi.');
        return success;
    };

    const handleDelete = (item: { id: number; name: string }) => {
        Alert.alert(
            'Hapus Piutang',
            `Hapus "${item.name}"? Transaksi yang sudah tercatat tetap tersimpan di Cashflow.`,
            [
                { text: 'Batal', style: 'cancel' },
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: async () => {
                        const success = await deleteFinancing(item.id);
                        if (success) {
                            await cancelDueDateReminder(item.id);
                        } else {
                            Alert.alert('Gagal', 'Piutang tidak dapat dihapus. Piutang yang sudah memiliki pembayaran atau berasal dari split bill harus diselesaikan lebih dulu.');
                        }
                    },
                },
            ],
        );
    };

    const resetForm = () => {
        setName('');
        setAmount('');
        setPerson('');
        setDueDate('');
        setNote('');
        setPaymentType('one_time');
        setTenor('1');
        setRecordToCashflow(true);
    };

    const totalReceivable = financing.reduce((sum, item) => sum + item.remainingAmount, 0);

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 16 : 0) }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Piutang</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 100 + insets.bottom }]}>
                {/* Summary Card */}
                <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Total Piutang (Uang Masuk)</Text>
                    <Text style={styles.summaryAmount}>{formatRupiah(totalReceivable)}</Text>
                    <Text style={styles.summaryDesc}>Total uang yang belum dibayar kembali oleh orang lain kepadamu.</Text>
                </View>

                {loading ? (
                    <ActivityIndicator size="large" color="#10B981" style={{ marginTop: 20 }} />
                ) : (
                    <View style={styles.listContainer}>
                        {financing.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyText}>Belum ada data piutang.</Text>
                            </View>
                        ) : (
                            financing.map((item) => (
                                <View key={item.id} style={styles.card}>
                                    <View style={styles.cardHeader}>
                                        <View style={styles.iconContainer}>
                                            <User size={20} color="#10B981" />
                                        </View>
                                        <View style={styles.cardInfo}>
                                            <Text style={styles.cardTitle}>{item.name}</Text>
                                            <Text style={styles.cardSubtitle}>{item.creditor}</Text>
                                        </View>
                                        <View style={[styles.statusBadge, item.remainingAmount <= 0 ? styles.statusPaid : styles.statusActive]}>
                                            <Text style={[styles.statusText, item.remainingAmount <= 0 ? { color: '#059669' } : { color: '#D97706' }]}>
                                                {item.remainingAmount <= 0 ? 'Lunas' : 'Belum Lunas'}
                                            </Text>
                                        </View>
                                        {item.sourceTransactionId != null && (
                                            <View style={[styles.statusBadge, { backgroundColor: '#E0F2FE', marginLeft: 6 }]}>
                                                <Text style={[styles.statusText, { color: '#0369A1' }]}>Split</Text>
                                            </View>
                                        )}
                                    </View>

                                    <View style={styles.cardBody}>
                                        <View style={styles.row}>
                                            <Text style={styles.label}>Jenis Pembayaran</Text>
                                            <Text style={styles.value}>
                                                {item.paymentType === 'installment' ? `Cicilan (${item.tenor}x)` : 'Sekali Bayar'}
                                            </Text>
                                        </View>
                                        <View style={styles.row}>
                                            <Text style={styles.label}>Total Pinjaman</Text>
                                            <Text style={styles.value}>{formatRupiah(item.totalAmount)}</Text>
                                        </View>
                                        <View style={styles.row}>
                                            <Text style={styles.label}>Sisa Tagihan</Text>
                                            <Text style={[styles.value, { color: '#EF4444' }]}>{formatRupiah(item.remainingAmount)}</Text>
                                        </View>
                                        {item.paymentType === 'installment' && (
                                            <View style={styles.row}>
                                                <Text style={styles.label}>Cicilan per Bulan</Text>
                                                <Text style={styles.value}>{formatRupiah(item.monthlyPayment)}</Text>
                                            </View>
                                        )}
                                        {item.dueDate && (
                                            <View style={styles.row}>
                                                <Text style={styles.label}>Jatuh Tempo</Text>
                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                                    <Clock size={12} color="#64748B" />
                                                    <Text style={styles.value}>{new Date(item.dueDate).toLocaleDateString('id-ID')}</Text>
                                                </View>
                                            </View>
                                        )}
                                    </View>

                                    {/* Action Buttons */}
                                    <View style={styles.cardActions}>
                                        {item.remainingAmount > 0 && (
                                            <TouchableOpacity style={styles.actionButton} onPress={() => setPaymentTarget(item)}>
                                                <Text style={styles.actionText}>Catat Pembayaran Masuk</Text>
                                            </TouchableOpacity>
                                        )}
                                        <TouchableOpacity
                                            style={styles.deleteButton}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Hapus piutang ${item.name}`}
                                            onPress={() => handleDelete(item)}
                                        >
                                            <Trash2 size={16} color="#EF4444" />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>
                )}
            </ScrollView>

            {/* FAB */}
            <TouchableOpacity style={[styles.fab, { bottom: 24 + insets.bottom }]} onPress={() => setModalVisible(true)}>
                <Plus size={24} color="#FFFFFF" />
            </TouchableOpacity>

            {/* Add Modal */}
            <Modal visible={isModalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                        <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>Tambah Piutang Baru</Text>
                                <TouchableOpacity onPress={() => setModalVisible(false)}>
                                    <X size={24} color="#64748B" />
                                </TouchableOpacity>
                            </View>

                            <ScrollView showsVerticalScrollIndicator={false}>
                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Judul</Text>
                                    <TextInput style={styles.input} placeholder="Contoh: Pinjaman Teman" value={name} onChangeText={setName} />
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Nama Peminjam</Text>
                                    <TextInput style={styles.input} placeholder="Siapa yang meminjam?" value={person} onChangeText={setPerson} />
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Jumlah (Rp)</Text>
                                    <TextInput style={styles.input} placeholder="0" value={amount} onChangeText={(text) => setAmount(formatRupiahInput(text))} keyboardType="numeric" />
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Jenis Pembayaran</Text>
                                    <View style={styles.typeSelector}>
                                        <TouchableOpacity
                                            style={[styles.typeOption, paymentType === 'one_time' && styles.typeOptionActive]}
                                            onPress={() => setPaymentType('one_time')}
                                        >
                                            <Text style={[styles.typeText, paymentType === 'one_time' && styles.typeTextActive]}>Sekali Bayar</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[styles.typeOption, paymentType === 'installment' && styles.typeOptionActive]}
                                            onPress={() => setPaymentType('installment')}
                                        >
                                            <Text style={[styles.typeText, paymentType === 'installment' && styles.typeTextActive]}>Cicilan</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>

                                {paymentType === 'installment' && (
                                    <View style={styles.inputGroup}>
                                        <Text style={styles.inputLabel}>Tenor (Bulan)</Text>
                                        <TextInput style={styles.input} placeholder="12" value={tenor} onChangeText={setTenor} keyboardType="numeric" />
                                    </View>
                                )}

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Jatuh Tempo (Opsional)</Text>
                                    <TouchableOpacity style={styles.input} onPress={() => setShowDueDatePicker(true)}>
                                        <Text style={{ color: dueDate ? '#1E293B' : '#94A3B8' }}>{dueDate || 'Pilih tanggal'}</Text>
                                    </TouchableOpacity>
                                    {dueDate ? <TouchableOpacity onPress={() => setDueDate('')}><Text style={{ color: '#3B82F6', marginTop: 6 }}>Hapus tanggal</Text></TouchableOpacity> : null}
                                </View>
                                {showDueDatePicker && Platform.OS === 'android' && (
                                    <DateTimePicker
                                        value={dueDate ? fromLocalDateString(dueDate) : new Date()}
                                        mode="date"
                                        display="default"
                                        onChange={(event, date) => {
                                            setShowDueDatePicker(false);
                                            if (date) setDueDate(toDateInputValue(date));
                                        }}
                                    />
                                )}
                                {showDueDatePicker && Platform.OS === 'ios' && (
                                    <Modal transparent animationType="fade" visible onRequestClose={() => setShowDueDatePicker(false)}>
                                        <View style={styles.modalContainer}>
                                            <View style={styles.modalContent}>
                                                <DateTimePicker
                                                    value={dueDate ? fromLocalDateString(dueDate) : new Date()}
                                                    mode="date"
                                                    display="spinner"
                                                    onChange={(_, date) => { if (date) setDueDate(toDateInputValue(date)); }}
                                                />
                                                <TouchableOpacity style={styles.submitButton} onPress={() => setShowDueDatePicker(false)}>
                                                    <Text style={styles.submitButtonText}>Selesai</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    </Modal>
                                )}

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Catatan (Opsional)</Text>
                                    <TextInput style={styles.input} placeholder="Keterangan tambahan..." value={note} onChangeText={setNote} />
                                </View>

                                <View style={styles.switchContainer}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.switchLabel}>Catat ke Cashflow</Text>
                                        <Text style={styles.switchDesc}>Otomatis catat sebagai Pengeluaran (Uang Keluar)</Text>
                                    </View>
                                    <Switch
                                        value={recordToCashflow}
                                        onValueChange={setRecordToCashflow}
                                        trackColor={{ false: '#767577', true: '#10B981' }}
                                    />
                                </View>

                                <TouchableOpacity style={styles.submitButton} onPress={handleAdd}>
                                    <Text style={styles.submitButtonText}>Simpan Piutang</Text>
                                </TouchableOpacity>
                                <View style={{ height: 20 }} />
                            </ScrollView>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>
            <FinancingPaymentModal
                visible={paymentTarget !== null}
                financing={paymentTarget}
                onClose={() => setPaymentTarget(null)}
                onSave={handleRecordPayment}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    backButton: { marginRight: 16 },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    content: { padding: 20 },
    summaryCard: { backgroundColor: '#10B981', borderRadius: 24, padding: 24, marginBottom: 24, shadowColor: '#10B981', shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
    summaryLabel: { color: '#ECFDF5', fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
    summaryAmount: { color: '#FFFFFF', fontSize: 32, fontWeight: '800', marginTop: 8, marginBottom: 8 },
    summaryDesc: { color: '#ECFDF5', fontSize: 12, opacity: 0.9 },
    listContainer: {},
    card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    iconContainer: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#ECFDF5', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    cardInfo: { flex: 1 },
    cardTitle: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
    cardSubtitle: { fontSize: 13, color: '#64748B' },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
    statusActive: { backgroundColor: '#FEF3C7' },
    statusPaid: { backgroundColor: '#D1FAE5' },
    statusText: { fontSize: 10, fontWeight: '700' },
    cardBody: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 12, gap: 8 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 12, color: '#64748B' },
    value: { fontSize: 12, fontWeight: '600', color: '#334155' },
    cardActions: { marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
    actionButton: { flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
    actionText: { color: '#475569', fontSize: 12, fontWeight: '600' },
    deleteButton: { width: 38, height: 34, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FEF2F2', borderRadius: 8 },
    fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: '#10B981', justifyContent: 'center', alignItems: 'center', elevation: 8, shadowColor: '#10B981', shadowOpacity: 0.3, shadowRadius: 8 },
    emptyState: { alignItems: 'center', padding: 20 },
    emptyText: { color: '#94A3B8' },
    modalContainer: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
    modalContent: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    modalTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    inputGroup: { marginBottom: 16 },
    inputLabel: { fontSize: 14, fontWeight: '600', color: '#1E293B', marginBottom: 8 },
    input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, fontSize: 16, color: '#1E293B' },
    submitButton: { backgroundColor: '#10B981', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
    submitButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
    switchContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F0FDF4', padding: 12, borderRadius: 12, marginBottom: 16 },
    switchLabel: { fontSize: 14, fontWeight: '700', color: '#10B981' },
    switchDesc: { fontSize: 11, color: '#059669', marginTop: 2 },
    typeSelector: { flexDirection: 'row', gap: 8 },
    typeOption: { flex: 1, paddingVertical: 10, borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, alignItems: 'center' },
    typeOptionActive: { borderColor: '#10B981', backgroundColor: '#F0FDF4' },
    typeText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
    typeTextActive: { color: '#10B981' },
});
