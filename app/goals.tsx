import { useSavings } from '@/database';
import { formatRupiahInput, parseRupiahInput } from '@/utils/currency';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { ArrowLeft, Calendar as CalendarIcon, CheckCircle2, ChevronRight, Plus, Target, TrendingUp, Wallet } from 'lucide-react-native';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Math.abs(val));
};

export default function GoalsScreen() {
    const router = useRouter();
    const { savings, loading, addSavings, deleteSavings, deposit, error: dbError } = useSavings();
    const insets = useSafeAreaInsets();

    const [isAddModalVisible, setAddModalVisible] = useState(false);
    const [isDepositModalVisible, setDepositModalVisible] = useState(false);
    const [selectedGoal, setSelectedGoal] = useState<any>(null);

    // Form States - Add Goal
    const [name, setName] = useState('');
    const [targetAmount, setTargetAmount] = useState('');
    const [targetDate, setTargetDate] = useState<Date>(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);

    // Form States - Deposit
    const [depositAmount, setDepositAmount] = useState('');

    const calculateMonthlyTarget = (target: number, current: number, dateStr: string | null) => {
        if (!dateStr) return 0;
        const targetDateObj = new Date(dateStr);
        const now = new Date();
        const monthsLeft = (targetDateObj.getFullYear() - now.getFullYear()) * 12 + (targetDateObj.getMonth() - now.getMonth());

        if (monthsLeft <= 0) return 0;
        const remaining = target - current;
        return remaining > 0 ? remaining / monthsLeft : 0;
    };



    const handleAddGoal = async () => {
        const parsedTargetAmount = parseRupiahInput(targetAmount);
        if (!name || parsedTargetAmount <= 0) {
            Alert.alert('Error', 'Mohon isi nama dan target dana dengan benar');
            return;
        }

        const success = await addSavings({
            name,
            targetAmount: parsedTargetAmount,
            targetDate: targetDate, // Pass Date object directly
            icon: '🎯',
            color: '#3B82F6',
        });

        if (success) {
            setAddModalVisible(false);
            setName('');
            setTargetAmount('');
            setTargetDate(new Date());
            Alert.alert('Sukses', 'Goal berhasil ditambahkan!');
        } else {
            Alert.alert('Gagal', dbError || 'Terjadi kesalahan saat menyimpan data');
        }
    };

    const handleDeleteGoal = (goal: any) => {
        Alert.alert(
            'Hapus Goal',
            `Apakah Anda yakin ingin menghapus target "${goal.name}"? Data yang dihapus tidak bisa dikembalikan.`,
            [
                { text: 'Batal', style: 'cancel' },
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: async () => {
                        const success = await deleteSavings(goal.id);
                        if (success) Alert.alert('Terhapus', 'Goal berhasil dihapus.');
                        else Alert.alert('Gagal', 'Goal tidak dapat dihapus. Coba lagi.');
                    }
                }
            ]
        );
    };

    const handleDeposit = async () => {
        const parsedDepositAmount = parseRupiahInput(depositAmount);
        if (!selectedGoal || parsedDepositAmount <= 0) return;

        const success = await deposit(selectedGoal.id, parsedDepositAmount, 'Tabungan rutin');
        if (!success) {
            Alert.alert('Gagal', 'Dana tidak dapat ditambahkan. Coba lagi.');
            return;
        }
        setDepositModalVisible(false);
        setDepositAmount('');
        setSelectedGoal(null);
        Alert.alert('Sukses', 'Dana berhasil ditambahkan!');
    };

    const openDepositModal = (goal: any) => {
        setSelectedGoal(goal);
        setDepositModalVisible(true);
    };

    const onDateChange = (event: any, selectedDate?: Date) => {
        if (event.type === 'set') {
            const currentDate = selectedDate || targetDate;
            setTargetDate(currentDate);
        }

        if (Platform.OS === 'android') {
            setShowDatePicker(false);
        }
    };

    if (loading) {
        return (
            <View style={[styles.container, styles.loadingContainer]}>
                <ActivityIndicator size="large" color="#3B82F6" />
                <Text style={styles.loadingText}>Memuat goals...</Text>
            </View>
        );
    }

    const totalGoals = savings.length;
    const totalBalance = savings.reduce((acc, curr) => acc + curr.currentAmount, 0);

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 16 : 0) }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <View>
                    <Text style={styles.headerTitle}>Financial Goals</Text>
                    <Text style={styles.headerSubtitle}>{totalGoals} Target Aktif</Text>
                </View>
                <TouchableOpacity style={styles.headerRight} onPress={() => setAddModalVisible(true)}>
                    <Plus size={24} color="#3B82F6" />
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 + insets.bottom }]} showsVerticalScrollIndicator={false}>
                {/* Summary Card */}
                <View style={styles.summaryCard}>
                    <View>
                        <Text style={styles.summaryLabel}>Total Tabungan Goals</Text>
                        <Text style={styles.summaryAmount}>{formatRupiah(totalBalance)}</Text>
                    </View>
                    <View style={styles.summaryIcon}>
                        <Wallet size={24} color="#FFFFFF" />
                    </View>
                </View>

                {/* Goals List */}
                <Text style={styles.sectionTitle}>Daftar Target</Text>

                {savings.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Target size={48} color="#CBD5E1" />
                        <Text style={styles.emptyTitle}>Belum ada target</Text>
                        <Text style={styles.emptyText}>Mulai wujudkan impianmu dengan membuat target tabungan baru!</Text>
                        <TouchableOpacity style={styles.createButton} onPress={() => setAddModalVisible(true)}>
                            <Text style={styles.createButtonText}>Buat Target Baru</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    savings.map((goal) => {
                        const progress = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
                        const monthlyNeeded = calculateMonthlyTarget(goal.targetAmount, goal.currentAmount, goal.targetDate);

                        return (
                            <TouchableOpacity
                                key={goal.id}
                                style={styles.goalCard}
                                onPress={() => openDepositModal(goal)}
                                onLongPress={() => handleDeleteGoal(goal)}
                                delayLongPress={500}
                            >
                                <View style={styles.goalHeader}>
                                    <View style={[styles.goalIcon, { backgroundColor: goal.color + '20' }]}>
                                        <Text style={{ fontSize: 20 }}>{goal.icon}</Text>
                                    </View>
                                    <View style={styles.goalInfo}>
                                        <Text style={styles.goalName}>{goal.name}</Text>
                                        <Text style={styles.goalTarget}>Target: {formatRupiah(goal.targetAmount)}</Text>
                                    </View>
                                    {goal.isCompleted ? (
                                        <CheckCircle2 size={24} color="#10B981" />
                                    ) : (
                                        <ChevronRight size={20} color="#94A3B8" />
                                    )}
                                </View>

                                <View style={styles.progressSection}>
                                    <View style={styles.progressBarBg}>
                                        <View style={[styles.progressBarFill, { width: `${progress}%`, backgroundColor: goal.isCompleted ? '#10B981' : goal.color }]} />
                                    </View>
                                    <View style={styles.progressLabels}>
                                        <Text style={styles.progressText}>{progress.toFixed(1)}%</Text>
                                        <Text style={styles.currentAmount}>{formatRupiah(goal.currentAmount)}</Text>
                                    </View>
                                </View>

                                {!goal.isCompleted && monthlyNeeded > 0 && (
                                    <View style={styles.recommendationBox}>
                                        <TrendingUp size={14} color="#64748B" />
                                        <Text style={styles.recommendationText}>
                                            Saran: Nabung {formatRupiah(monthlyNeeded)}/bln
                                        </Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        );
                    })
                )}

                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Add Goal Modal */}
            <Modal
                visible={isAddModalVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setAddModalVisible(false)}
            >
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                        <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>Tambah Target Baru</Text>
                                <TouchableOpacity onPress={() => setAddModalVisible(false)}>
                                    <Text style={styles.closeButton}>Batal</Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Nama Target</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Contoh: Beli Mobil, Nikah"
                                    value={name}
                                    onChangeText={setName}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Target Dana</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Rp 0"
                                    keyboardType="numeric"
                                    value={targetAmount}
                                    onChangeText={(text) => setTargetAmount(formatRupiahInput(text))}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Target Tanggal</Text>
                                <TouchableOpacity
                                    style={[styles.input, styles.dateInput]}
                                    onPress={() => setShowDatePicker(!showDatePicker)}
                                >
                                    <Text style={styles.dateText}>
                                        {targetDate.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                                    </Text>
                                    <CalendarIcon size={20} color="#64748B" />
                                </TouchableOpacity>
                                {showDatePicker && (
                                    <DateTimePicker
                                        value={targetDate}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        onChange={onDateChange}
                                        minimumDate={new Date()}
                                        style={Platform.OS === 'ios' ? { marginTop: 16 } : undefined}
                                    />
                                )}
                            </View>

                            <TouchableOpacity style={styles.submitButton} onPress={handleAddGoal}>
                                <Text style={styles.submitButtonText}>Simpan Target</Text>
                            </TouchableOpacity>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>

            {/* Deposit Modal */}
            <Modal
                visible={isDepositModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setDepositModalVisible(false)}
            >
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={() => setDepositModalVisible(false)}>
                        <View style={styles.modalOverlay} />
                    </TouchableWithoutFeedback>
                    <View style={[styles.modalContent, styles.depositModal, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                        <Text style={styles.modalTitle}>Tambah Tabungan</Text>
                        <Text style={styles.modalSubtitle}>untuk {selectedGoal?.name}</Text>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Jumlah Setoran</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Rp 0"
                                keyboardType="numeric"
                                value={depositAmount}
                                onChangeText={(text) => setDepositAmount(formatRupiahInput(text))}
                                autoFocus
                            />
                        </View>

                        <View style={styles.rowButtons}>
                            <TouchableOpacity
                                style={[styles.submitButton, styles.cancelButton]}
                                onPress={() => setDepositModalVisible(false)}
                            >
                                <Text style={[styles.submitButtonText, styles.cancelButtonText]}>Batal</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.submitButton, { flex: 1 }]} onPress={handleDeposit}>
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
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 20,
        paddingHorizontal: 24,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    backButton: {
        padding: 8,
        marginLeft: -8,
        marginRight: 8,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
    },
    headerSubtitle: {
        fontSize: 12,
        color: '#64748B',
    },
    headerRight: {
        padding: 8,
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
    },
    scrollContent: {
        padding: 24,
    },
    summaryCard: {
        backgroundColor: '#3B82F6',
        borderRadius: 24,
        padding: 24,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 32,
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 8,
    },
    summaryLabel: {
        color: '#DBEAFE',
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 8,
    },
    summaryAmount: {
        color: '#FFFFFF',
        fontSize: 28,
        fontWeight: '800',
    },
    summaryIcon: {
        width: 48,
        height: 48,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
        marginBottom: 16,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        borderStyle: 'dashed',
        borderWidth: 2,
        borderColor: '#E2E8F0',
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
        marginTop: 16,
        marginBottom: 8,
    },
    emptyText: {
        fontSize: 14,
        color: '#64748B',
        textAlign: 'center',
        marginBottom: 24,
        lineHeight: 20,
    },
    createButton: {
        backgroundColor: '#3B82F6',
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 12,
    },
    createButtonText: {
        color: '#FFFFFF',
        fontWeight: '600',
    },
    goalCard: {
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
    goalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
    },
    goalIcon: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    goalInfo: {
        flex: 1,
    },
    goalName: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1E293B',
        marginBottom: 4,
    },
    goalTarget: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
    },
    progressSection: {
        marginBottom: 12,
    },
    progressBarBg: {
        height: 8,
        backgroundColor: '#F1F5F9',
        borderRadius: 4,
        overflow: 'hidden',
        marginBottom: 8,
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 4,
    },
    progressLabels: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    progressText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748B',
    },
    currentAmount: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1E293B',
    },
    recommendationBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        padding: 12,
        borderRadius: 12,
        marginTop: 4,
    },
    recommendationText: {
        fontSize: 11,
        color: '#64748B',
        flex: 1,
        lineHeight: 16,
    },
    modalContainer: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    modalOverlay: {
        flex: 1,
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 24,
        minHeight: 450,
    },
    depositModal: {
        minHeight: 250,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#1E293B',
    },
    modalSubtitle: {
        fontSize: 14,
        color: '#64748B',
        marginTop: 4,
        marginBottom: 20,
    },
    closeButton: {
        color: '#EF4444',
        fontSize: 16,
        fontWeight: '600',
    },
    inputGroup: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1E293B',
        marginBottom: 8,
    },
    input: {
        backgroundColor: '#F8FAFC',
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        fontSize: 16,
        color: '#1E293B',
    },
    dateInput: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dateText: {
        color: '#1E293B',
        fontSize: 16,
    },
    submitButton: {
        backgroundColor: '#3B82F6',
        padding: 16,
        borderRadius: 16,
        alignItems: 'center',
        marginTop: 12,
    },
    submitButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    rowButtons: {
        flexDirection: 'row',
        gap: 12,
    },
    cancelButton: {
        backgroundColor: '#F1F5F9',
        flex: 1,
    },
    cancelButtonText: {
        color: '#64748B',
    },
});
