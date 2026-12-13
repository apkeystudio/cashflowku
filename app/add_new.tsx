import { useCategories, useDatabase, useTransactions } from '@/database';
import { formatRupiahInput, parseRupiahInput } from '@/utils/currency';
import { fromLocalDateString, toDateInputValue, toLocalDateString } from '@/database/date';
import { inferCategoryName } from '@/utils/autoTag';
import { db } from '@/database/service';
import { SplitShareInput, MAX_SPLIT_PARTICIPANTS, normalizePersonName, splitEqually, validateSplitShares } from '@/utils/split';
import { cancelDueDateReminder, scheduleDueDateReminder } from '@/utils/notifications';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
    ArrowLeft,
    Briefcase,
    Calendar,
    Camera,
    Car,
    Check,
    ChevronDown,
    Coffee,
    DollarSign,
    FileText,
    Gamepad2,
    Gift,
    GraduationCap,
    Heart,
    Home as HomeIcon,
    Image as ImageIcon,
    PieChart,
    Plus,
    ShoppingBag,
    Smartphone,
    TrendingUp,
    Wallet,
    X,
    Zap,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    Dimensions,
    Image,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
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
    Gamepad2,
    GraduationCap,
    Wallet,
};

export default function AddNewScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const insets = useSafeAreaInsets();

    // Check if we're in edit mode
    const isEditMode = !!params.editId;
    const editId = params.editId as string | undefined;
    const transactionType = (params.editType as 'income' | 'expense') || (params.type as 'income' | 'expense') || 'income';

    const { isReady } = useDatabase();
    const { categories, loading: categoriesLoading } = useCategories(transactionType);
    const { addTransaction, addTransactionWithSplits, getSplitReceivables, cancelSplitReceivables, updateTransaction } = useTransactions();

    // Pre-populate with edit data if available
    const [amount, setAmount] = useState(params.editAmount ? formatRupiahInput(params.editAmount as string) : '');
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(params.editCategoryId as string || null);
    const [date, setDate] = useState(
        params.editDate
            ? toDateInputValue(params.editDate as string)
            : toLocalDateString(new Date())
    );
    const [note, setNote] = useState(params.editNote as string || '');
    const [label, setLabel] = useState(params.editLabel as string || '');
    const [labels, setLabels] = useState<{ label: string; count: number; total: number }[]>([]);
    const [labelFocused, setLabelFocused] = useState(false);
    const [isCategoryOpen, setIsCategoryOpen] = useState(false);
    const [selectedImage, setSelectedImage] = useState<string | null>((params.editImageUri as string) || null);
    const [saving, setSaving] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [splitEnabled, setSplitEnabled] = useState(false);
    const [participants, setParticipants] = useState<{ name: string; amount: string }[]>([{ name: '', amount: '' }]);
    const [splitDueDate, setSplitDueDate] = useState('');
    const [existingSplits, setExistingSplits] = useState<any[]>([]);
    const [splitsLoading, setSplitsLoading] = useState(false);

    useEffect(() => {
        if (!isEditMode || !editId) return;
        setSplitsLoading(true);
        getSplitReceivables(Number(editId))
            .then(setExistingSplits)
            .catch(() => setExistingSplits([]))
            .finally(() => setSplitsLoading(false));
    }, [isEditMode, editId, getSplitReceivables]);

    // Set default category when categories are loaded (only if not in edit mode)
    const [autoTagMessage, setAutoTagMessage] = useState<string | null>(null);
    const [suggestedCategoryId, setSuggestedCategoryId] = useState<string | null>(null);

    useEffect(() => {
        if (categories.length > 0 && (!selectedCategoryId || !categories.some((category) => category.id.toString() === selectedCategoryId)) && !isEditMode) {
            setSelectedCategoryId(categories[0].id.toString());
        }
    }, [categories, selectedCategoryId, isEditMode]);

    useEffect(() => {
        db.getTransactionLabels().then(setLabels).catch(() => setLabels([]));
    }, []);

    const handleNoteChange = (text: string) => {
        setNote(text);
        if (isEditMode) return; // Don't auto-tag when editing
        setSuggestedCategoryId(null);
        setAutoTagMessage(null);
        const matchedCategory = inferCategoryName(text, transactionType);
        if (matchedCategory) {
            const targetCat = categories.find(c => c.name.toLowerCase() === matchedCategory.toLowerCase());
            if (targetCat && targetCat.id.toString() !== selectedCategoryId) {
                if (targetCat.type === transactionType) {
                    setSuggestedCategoryId(targetCat.id.toString());
                    setAutoTagMessage(`Kategori yang disarankan: ${targetCat.name}`);
                }
            }
        }
    };

    const activeCategory = categories.find(c => c.id.toString() === selectedCategoryId);

    const handleAmountChange = (text: string) => {
        const value = text.replace(/[^0-9]/g, '');
        setAmount(value);
    };

    const formatRupiahDisplay = (val: string) => {
        if (!val) return '0';
        return new Intl.NumberFormat('id-ID').format(parseInt(val));
    };

    const onDateChange = (event: any, selectedDate?: Date) => {
        if (selectedDate) {
            setDate(toLocalDateString(selectedDate));
        }
        if (Platform.OS === 'android') {
            setShowDatePicker(false);
        }
    };

    const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [4, 3],
            quality: 1,
        });

        if (!result.canceled) {
            setSelectedImage(result.assets[0].uri);
        }
    };

    const removeImage = () => {
        setSelectedImage(null);
    };

    const handleSave = async () => {
        if (!amount || parseInt(amount) <= 0) {
            Alert.alert('Error', 'Masukkan jumlah yang valid');
            return;
        }

        if (!activeCategory) {
            Alert.alert('Error', 'Pilih kategori terlebih dahulu');
            return;
        }

        setSaving(true);
        try {
            let success = false;
            const transactionData = {
                type: transactionType,
                amount: parseRupiahInput(amount),
                categoryId: activeCategory.id,
                categoryName: activeCategory.name,
                date: fromLocalDateString(date),
                note,
                label,
                imageUri: selectedImage || undefined,
            };

            if (isEditMode && editId) {
                // Update existing transaction
                success = await updateTransaction(parseInt(editId), transactionData);
                if (success) {
                    Alert.alert(
                        'Berhasil',
                        `Transaksi berhasil diperbarui`,
                        [{ text: 'OK', onPress: () => router.back() }]
                    );
                }
            } else {
                // Add new transaction
                if (transactionType === 'expense' && splitEnabled) {
                    const parsedSplits: SplitShareInput[] = participants.map((person) => ({
                        name: normalizePersonName(person.name),
                        amount: parseRupiahInput(person.amount),
                    }));
                    const validation = validateSplitShares(transactionData.amount, parsedSplits);
                    if (validation) {
                        Alert.alert('Data split tidak valid', validation);
                        return;
                    }
                    if (splitDueDate && splitDueDate < date) {
                        Alert.alert('Tanggal tidak valid', 'Jatuh tempo tidak boleh sebelum tanggal transaksi.');
                        return;
                    }
                    const result = await addTransactionWithSplits(
                        { ...transactionData, type: 'expense' },
                        parsedSplits,
                        splitDueDate || undefined,
                    );
                    if (!result) {
                        Alert.alert('Gagal', 'Gagal menyimpan split bill. Periksa data lalu coba lagi.');
                        return;
                    }
                    if (splitDueDate) {
                        for (const financingId of result.financingIds) {
                            await scheduleDueDateReminder({
                                financingId,
                                title: 'Piutang Jatuh Tempo',
                                body: `Piutang split dari ${note || activeCategory.name} jatuh tempo {when}.`,
                                dueDate: splitDueDate,
                            });
                        }
                    }
                    Alert.alert('Berhasil', `Transaksi tersimpan dengan ${result.financingIds.length} piutang split.`, [
                        { text: 'OK', onPress: () => router.back() },
                    ]);
                    return;
                }
                success = await addTransaction(transactionData);
                if (success) {
                    Alert.alert(
                        'Berhasil',
                        `${transactionType === 'income' ? 'Pemasukan' : 'Pengeluaran'} berhasil disimpan`,
                        [{ text: 'OK', onPress: () => router.back() }]
                    );
                }
            }
        } catch (error) {
            Alert.alert('Error', isEditMode ? 'Gagal mengupdate transaksi' : 'Gagal menyimpan transaksi');
        } finally {
            setSaving(false);
        }
    };

    const getIcon = (iconName: string) => {
        return iconMap[iconName] || Wallet;
    };

    const ActiveIcon = activeCategory ? getIcon(activeCategory.icon) : Wallet;

    if (!isReady || categoriesLoading) {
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
            <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
                <TouchableOpacity style={styles.headerButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color="#94A3B8" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>
                    {isEditMode
                        ? `Edit ${transactionType === 'income' ? 'Pemasukan' : 'Pengeluaran'}`
                        : transactionType === 'income' ? 'Pemasukan Baru' : 'Pengeluaran Baru'}
                </Text>
                <TouchableOpacity
                    style={styles.headerButton}
                    onPress={() => router.push('/list_ketegori')}
                >
                    <Plus size={24} color="#94A3B8" />
                </TouchableOpacity>
            </View>

            {/* Type Toggle */}
            <View style={styles.typeToggleContainer}>
                <TouchableOpacity
                    style={[
                        styles.typeToggle,
                        transactionType === 'income' && styles.typeToggleActiveIncome,
                    ]}
                    onPress={() => router.setParams({ type: 'income' })}
                >
                    <Text style={[
                        styles.typeToggleText,
                        transactionType === 'income' && styles.typeToggleTextActiveIncome,
                    ]}>
                        Pemasukan
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[
                        styles.typeToggle,
                        transactionType === 'expense' && styles.typeToggleActiveExpense,
                    ]}
                    onPress={() => router.setParams({ type: 'expense' })}
                >
                    <Text style={[
                        styles.typeToggleText,
                        transactionType === 'expense' && styles.typeToggleTextActiveExpense,
                    ]}>
                        Pengeluaran
                    </Text>
                </TouchableOpacity>
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardView}
            >
                <ScrollView
                    style={styles.scrollView}
                    contentContainerStyle={[
                        styles.scrollContent,
                        { paddingBottom: 100 + insets.bottom } // Add extra padding for bottom button
                    ]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* 1. Input Nominal */}
                    <View style={[
                        styles.inputCard,
                        { borderColor: transactionType === 'income' ? '#DBEAFE' : '#FEE2E2' }
                    ]}>
                        <View style={styles.inputRow}>
                            <View style={[
                                styles.inputIconContainer,
                                { backgroundColor: transactionType === 'income' ? '#DBEAFE' : '#FEE2E2' }
                            ]}>
                                <Text style={[
                                    styles.rupiahText,
                                    { color: transactionType === 'income' ? '#3B82F6' : '#EF4444' }
                                ]}>Rp</Text>
                            </View>
                            <View style={styles.inputContent}>
                                <Text style={styles.inputLabel}>Input Jumlah Uang</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={amount}
                                    onChangeText={(text) => setAmount(formatRupiahInput(text))}
                                    placeholder="0"
                                    placeholderTextColor="#CBD5E1"
                                    keyboardType="numeric"
                                    maxLength={15}
                                    editable={existingSplits.length === 0}
                                />
                            </View>
                        </View>
                    </View>

                    {/* 2. Kategori Sumber */}
                    <View style={styles.categorySection}>
                        <Text style={styles.sectionLabel}>Kategori</Text>

                        <TouchableOpacity
                            style={styles.categoryButton}
                            onPress={() => setIsCategoryOpen(!isCategoryOpen)}
                        >
                            <View style={styles.categoryButtonContent}>
                                <View style={[
                                    styles.categoryIconContainer,
                                    { backgroundColor: activeCategory?.color ? `${activeCategory.color}20` : '#DBEAFE' }
                                ]}>
                                    <ActiveIcon size={20} color={activeCategory?.color || '#3B82F6'} />
                                </View>
                                <Text style={styles.categoryButtonText}>
                                    {activeCategory?.name || 'Pilih Kategori'}
                                </Text>
                            </View>
                            <ChevronDown
                                size={20}
                                color="#94A3B8"
                                style={isCategoryOpen ? { transform: [{ rotate: '180deg' }] } : {}}
                            />
                        </TouchableOpacity>

                        {/* Dropdown */}
                        {isCategoryOpen && (
                            <View style={styles.dropdown}>
                                {categories.map((cat) => {
                                    const CatIcon = getIcon(cat.icon);
                                    const isSelected = selectedCategoryId === cat.id.toString();
                                    return (
                                        <TouchableOpacity
                                            key={cat.id.toString()}
                                            style={[
                                                styles.dropdownItem,
                                                isSelected && styles.dropdownItemSelected,
                                            ]}
                                            onPress={() => {
                                                setSelectedCategoryId(cat.id.toString());
                                                setSuggestedCategoryId(null);
                                                setAutoTagMessage(null);
                                                setIsCategoryOpen(false);
                                            }}
                                        >
                                            <View style={[
                                                styles.dropdownIconContainer,
                                                { backgroundColor: isSelected ? `${cat.color}20` : '#F8FAFC' }
                                            ]}>
                                                <CatIcon size={16} color={cat.color} />
                                            </View>
                                            <Text style={[
                                                styles.dropdownItemText,
                                                isSelected && { color: cat.color, fontWeight: '700' },
                                            ]}>
                                                {cat.name}
                                            </Text>
                                            {isSelected && <Check size={16} color={cat.color} />}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}
                    </View>

                    {/* 3. Tanggal */}
                    <View style={styles.inputCard}>
                        <View style={styles.inputRow}>
                            <View style={styles.inputIconContainerSmall}>
                                <Calendar size={20} color="#3B82F6" />
                            </View>
                            <View style={styles.inputContent}>
                                <Text style={styles.inputLabel}>Tanggal</Text>
                                <TouchableOpacity onPress={() => existingSplits.length === 0 && setShowDatePicker(true)}>
                                    <Text style={[styles.dateInput, { paddingVertical: 8 }]}>{date}</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>

                    {/* Date Picker Handling */}
                    {showDatePicker && Platform.OS === 'ios' && (
                        <Modal transparent animationType="fade" visible={showDatePicker} onRequestClose={() => setShowDatePicker(false)}>
                            <View style={styles.iosModalOverlay}>
                                <View style={styles.iosModalContent}>
                                    <DateTimePicker
                                        value={fromLocalDateString(date)}
                                        mode="date"
                                        display="inline"
                                        onChange={onDateChange}
                                        style={styles.iosDatePicker}
                                        themeVariant="light"
                                    />
                                    <TouchableOpacity style={styles.iosModalButton} onPress={() => setShowDatePicker(false)}>
                                        <Text style={styles.iosModalButtonText}>Selesai</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </Modal>
                    )}

                    {showDatePicker && Platform.OS === 'android' && (
                        <DateTimePicker
                            value={new Date(date)}
                            mode="date"
                            display="default"
                            onChange={onDateChange}
                        />
                    )}

                    {/* 4. Memo Note */}
                    <View style={styles.inputCard}>
                        <View style={[styles.inputRow, { alignItems: 'flex-start' }]}>
                            <View style={[styles.inputIconContainerSmall, { marginTop: 4 }]}>
                                <FileText size={20} color="#3B82F6" />
                            </View>
                            <View style={styles.inputContent}>
                                <Text style={styles.inputLabel}>Memo / Catatan</Text>
                                <TextInput
                                    style={styles.memoInput}
                                    value={note}
                                    onChangeText={handleNoteChange}
                                    placeholder="Tulis detail transaksi di sini..."
                                    placeholderTextColor="#CBD5E1"
                                    multiline
                                    numberOfLines={3}
                                    textAlignVertical="top"
                                />
                                {autoTagMessage && suggestedCategoryId && (
                                    <TouchableOpacity
                                        onPress={() => {
                                            setSelectedCategoryId(suggestedCategoryId);
                                            setSuggestedCategoryId(null);
                                            setAutoTagMessage(null);
                                        }}
                                        accessibilityRole="button"
                                    >
                                        <Animated.Text style={styles.autoTagMessage}>
                                            ✨ {autoTagMessage} · ketuk untuk pakai
                                        </Animated.Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    </View>

                    {/* 5. Upload Gambar */}
                    {!isEditMode && transactionType === 'expense' && (
                        <View style={styles.inputCard}>
                            <View style={styles.splitHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>Bagi tagihan</Text>
                                    <Text style={styles.helperText}>Bagian teman otomatis dicatat sebagai piutang.</Text>
                                </View>
                                <Switch value={splitEnabled} onValueChange={setSplitEnabled} />
                            </View>
                            {splitEnabled && (
                                <View style={{ marginTop: 12 }}>
                                    {participants.map((person, index) => (
                                        <View key={index} style={styles.splitPersonRow}>
                                            <TextInput
                                                style={[styles.splitInput, { flex: 1 }]}
                                                value={person.name}
                                                onChangeText={(name) => setParticipants((current) => current.map((item, i) => i === index ? { ...item, name } : item))}
                                                placeholder={`Nama teman ${index + 1}`}
                                                maxLength={50}
                                            />
                                            <TextInput
                                                style={[styles.splitInput, { width: 110 }]}
                                                value={person.amount}
                                                onChangeText={(value) => setParticipants((current) => current.map((item, i) => i === index ? { ...item, amount: formatRupiahInput(value) } : item))}
                                                placeholder="Nominal"
                                                keyboardType="numeric"
                                            />
                                            <TouchableOpacity onPress={() => setParticipants((current) => current.filter((_, i) => i !== index))}>
                                                <X size={18} color="#EF4444" />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                    <View style={styles.splitActions}>
                                        <TouchableOpacity onPress={() => setParticipants((current) => current.length < MAX_SPLIT_PARTICIPANTS ? [...current, { name: '', amount: '' }] : current)}>
                                            <Text style={styles.splitActionText}>+ Tambah teman</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity onPress={() => {
                                            const total = parseRupiahInput(amount);
                                            if (!Number.isInteger(total) || total <= 0 || participants.length === 0) {
                                                Alert.alert('Nominal diperlukan', 'Isi nominal transaksi dan minimal satu teman.'); return;
                                            }
                                            const shares = splitEqually(total, participants.length + 1);
                                            setParticipants((current) => current.map((person, index) => ({ ...person, amount: String(shares[index + 1]) })));
                                        }}>
                                            <Text style={styles.splitActionText}>Bagi rata</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <Text style={styles.helperText}>Nominal transaksi: Rp{parseRupiahInput(amount).toLocaleString('id-ID')}</Text>
                                    <Text style={styles.helperText}>Ditagih ke teman: Rp{participants.reduce((sum, item) => sum + parseRupiahInput(item.amount), 0).toLocaleString('id-ID')}</Text>
                                    <Text style={styles.helperText}>Bagian kamu: Rp{Math.max(0, parseRupiahInput(amount) - participants.reduce((sum, item) => sum + parseRupiahInput(item.amount), 0)).toLocaleString('id-ID')}</Text>
                                    <Text style={styles.inputLabel}>Jatuh tempo (opsional, YYYY-MM-DD)</Text>
                                    <TextInput style={styles.splitInput} value={splitDueDate} onChangeText={setSplitDueDate} placeholder="2026-12-31" />
                                    {splitDueDate && splitDueDate < date ? <Text style={styles.splitError}>Jatuh tempo tidak boleh sebelum tanggal transaksi.</Text> : null}
                                </View>
                            )}
                        </View>
                    )}
                    {isEditMode && existingSplits.length > 0 && (
                        <View style={styles.inputCard}>
                            <Text style={styles.inputLabel}>Piutang Split</Text>
                            {splitsLoading ? <ActivityIndicator /> : existingSplits.map((item) => (
                                <Text key={item.id} style={styles.helperText}>{item.creditor} · Rp{Number(item.remainingAmount).toLocaleString('id-ID')} tersisa</Text>
                            ))}
                            <TouchableOpacity onPress={() => Alert.alert('Batalkan pembagian?', 'Piutang terkait akan dihapus jika belum ada pembayaran.', [
                                { text: 'Batal', style: 'cancel' },
                                { text: 'Batalkan', style: 'destructive', onPress: async () => {
                                    try {
                                        await cancelSplitReceivables(Number(editId));
                                        for (const item of existingSplits) await cancelDueDateReminder(item.id);
                                        setExistingSplits([]);
                                    } catch (error) {
                                        Alert.alert('Tidak dapat membatalkan', error instanceof Error ? error.message : 'Piutang sudah memiliki pembayaran.');
                                    }
                                } },
                            ])}><Text style={styles.splitActionText}>Batalkan pembagian</Text></TouchableOpacity>
                        </View>
                    )}

                    {/* 5. Upload Gambar */}
                    <View style={styles.inputCard}>
                        <View style={styles.inputContent}>
                            <Text style={styles.inputLabel}>Label (Opsional)</Text>
                            <TextInput
                                style={styles.memoInput}
                                value={label}
                                onChangeText={setLabel}
                                onFocus={() => setLabelFocused(true)}
                                onBlur={() => setLabelFocused(false)}
                                placeholder="Contoh: Trip Bali"
                                maxLength={40}
                            />
                            <Text style={styles.helperText}>{label.length}/40 · Label untuk menandai tujuan transaksi</Text>
                            {labelFocused && !label.trim() && labels.slice(0, 5).map((item) => (
                                <TouchableOpacity key={item.label} onPress={() => setLabel(item.label)} style={styles.suggestionChip}>
                                    <Text style={styles.suggestionText}>🏷️ {item.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    {/* 5. Upload Gambar */}
                    {!selectedImage ? (
                        <TouchableOpacity style={styles.uploadButton} onPress={pickImage}>
                            <View style={styles.uploadIconContainer}>
                                <Camera size={20} color="#94A3B8" />
                            </View>
                            <Text style={styles.uploadButtonText}>Upload Bukti / Foto</Text>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.imagePreviewContainer}>
                            <Image source={{ uri: selectedImage }} style={styles.imagePreview} />
                            <TouchableOpacity style={styles.removeImageButton} onPress={removeImage}>
                                <X size={20} color="#FFFFFF" />
                            </TouchableOpacity>
                            <View style={styles.imageBadge}>
                                <ImageIcon size={10} color="#FFFFFF" />
                                <Text style={styles.imageBadgeText}>Bukti Terlampir</Text>
                            </View>
                        </View>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>

            {/* Bottom Action Button */}
            <View style={[
                styles.bottomAction,
                { paddingBottom: Platform.OS === 'ios' ? 24 : 24 + insets.bottom } // Fix for Android navigation bar
            ]}>
                <TouchableOpacity
                    style={[
                        styles.saveButton,
                        { backgroundColor: transactionType === 'income' ? '#3B82F6' : '#EF4444' },
                        saving && styles.saveButtonDisabled,
                    ]}
                    onPress={handleSave}
                    disabled={saving}
                >
                    {saving ? (
                        <ActivityIndicator color="#FFFFFF" />
                    ) : (
                        <>
                            <Check size={20} color="#FFFFFF" strokeWidth={3} />
                            <Text style={styles.saveButtonText}>
                                {isEditMode
                                    ? 'Perbarui Transaksi'
                                    : `Simpan ${transactionType === 'income' ? 'Pemasukan' : 'Pengeluaran'}`}
                            </Text>
                        </>
                    )}
                </TouchableOpacity>
            </View>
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
    typeToggleContainer: {
        flexDirection: 'row',
        marginHorizontal: 24,
        marginTop: 16,
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 4,
    },
    typeToggle: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 8,
        alignItems: 'center',
    },
    typeToggleActiveIncome: {
        backgroundColor: '#FFFFFF',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    typeToggleActiveExpense: {
        backgroundColor: '#FFFFFF',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    typeToggleText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#94A3B8',
    },
    typeToggleTextActiveIncome: {
        color: '#3B82F6',
        fontWeight: '700',
    },
    typeToggleTextActiveExpense: {
        color: '#EF4444',
        fontWeight: '700',
    },
    keyboardView: {
        flex: 1,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 24,
        paddingTop: 24,
    },
    inputCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    inputIconContainer: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    inputIconContainerSmall: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    rupiahText: {
        fontSize: 18,
        fontWeight: '900',
        color: '#3B82F6',
    },
    inputContent: {
        flex: 1,
    },
    inputLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#94A3B8',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    amountInput: {
        fontSize: 24,
        fontWeight: '700',
        color: '#1E293B',
        marginTop: 4,
        padding: 0,
    },
    dateInput: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155',
        marginTop: 4,
        padding: 0,
    },
    memoInput: {
        fontSize: 14,
        fontWeight: '500',
        color: '#334155',
        marginTop: 4,
        padding: 0,
        minHeight: 60,
    },
    splitHeader: { flexDirection: 'row', alignItems: 'center' },
    splitPersonRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    splitInput: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, marginBottom: 8, color: '#1E293B' },
    splitActions: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 8 },
    splitActionText: { color: '#2563EB', fontWeight: '700', paddingVertical: 6 },
    splitError: { color: '#DC2626', fontSize: 12, marginTop: 4 },
    helperText: { fontSize: 11, color: '#94A3B8', marginTop: 4 },
    suggestionChip: { alignSelf: 'flex-start', backgroundColor: '#EFF6FF', paddingVertical: 7, paddingHorizontal: 10, borderRadius: 14, marginTop: 6 },
    suggestionText: { color: '#2563EB', fontSize: 12, fontWeight: '600' },
    categorySection: {
        marginBottom: 16,
    },
    sectionLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#94A3B8',
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 8,
        marginLeft: 4,
    },
    categoryButton: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    categoryButtonContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    categoryIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    categoryButtonText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155',
    },
    dropdown: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        marginTop: 8,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 16,
        elevation: 8,
    },
    dropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#F8FAFC',
    },
    dropdownItemSelected: {
        backgroundColor: 'rgba(59, 130, 246, 0.05)',
    },
    dropdownIconContainer: {
        width: 32,
        height: 32,
        borderRadius: 8,
        backgroundColor: '#F8FAFC',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    dropdownItemText: {
        flex: 1,
        fontSize: 14,
        fontWeight: '500',
        color: '#64748B',
    },
    uploadButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        borderRadius: 16,
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: '#E2E8F0',
        gap: 12,
    },
    uploadIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    uploadButtonText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#94A3B8',
    },
    imagePreviewContainer: {
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    imagePreview: {
        width: '100%',
        height: 192,
        resizeMode: 'cover',
    },
    removeImageButton: {
        position: 'absolute',
        top: 12,
        right: 12,
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    imageBadge: {
        position: 'absolute',
        bottom: 8,
        left: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    imageBadgeText: {
        fontSize: 10,
        color: '#FFFFFF',
    },
    bottomAction: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: 24,
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#F8FAFC',
    },
    saveButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#3B82F6',
        paddingVertical: 16,
        borderRadius: 16,
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
        elevation: 10,
    },
    saveButtonDisabled: {
        opacity: 0.7,
    },
    saveButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    iosModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    iosModalContent: {
        backgroundColor: 'white',
        borderRadius: 16,
        padding: 16,
        width: '100%',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 5,
    },
    iosDatePicker: {
        width: '100%',
        height: 320,
    },
    iosModalButton: {
        marginTop: 16,
        backgroundColor: '#3B82F6',
        paddingVertical: 12,
        paddingHorizontal: 32,
        borderRadius: 12,
        width: '100%',
        alignItems: 'center',
    },
    iosModalButtonText: {
        color: 'white',
        fontWeight: '700',
        fontSize: 16,
    },
    autoTagMessage: {
        fontSize: 12,
        color: '#10B981', // Emerald green
        fontWeight: '600',
        marginTop: 8,
    },
});
