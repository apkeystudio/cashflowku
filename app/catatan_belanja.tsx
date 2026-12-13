import { Category, useCategories, useShoppingListDetails, useShoppingLists } from '@/database';
import { formatRupiahInput, parseRupiahInput } from '@/utils/currency';
import { useRouter } from 'expo-router';
import { ArrowLeft, Check, CheckCircle2, ChevronRight, Edit2, List as ListIcon, Plus, ShoppingBag, Trash2, X } from 'lucide-react-native';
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
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Math.abs(val));
};

export default function CatatanBelanjaScreen() {
    const router = useRouter();
    const { lists, loading: listsLoading, addList, deleteList, refetch } = useShoppingLists();
    const insets = useSafeAreaInsets();

    // UI State
    const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
    const [selectedListId, setSelectedListId] = useState<number | null>(null);
    const [isCreateModalVisible, setCreateModalVisible] = useState(false);

    // Create List Form
    const [newListName, setNewListName] = useState('');
    const [newListBudget, setNewListBudget] = useState('');

    const handleCreateList = async () => {
        if (!newListName.trim()) {
            Alert.alert('Error', 'Nama daftar belanja tidak boleh kosong');
            return;
        }

        await addList(newListName, parseInt(newListBudget.replace(/[^0-9]/g, '')) || 0);
        setCreateModalVisible(false);
        setNewListName('');
        setNewListBudget('');
    };

    const handleDeleteList = (id: number) => {
        Alert.alert(
            'Hapus Daftar',
            'Apakah Anda yakin ingin menghapus daftar belanja ini?',
            [
                { text: 'Batal', style: 'cancel' },
                { text: 'Hapus', style: 'destructive', onPress: () => deleteList(id) }
            ]
        );
    };

    if (selectedListId) {
        return <ShoppingDetailView listId={selectedListId} onBack={() => setSelectedListId(null)} />;
    }

    const filteredLists = lists.filter(l =>
        activeTab === 'active' ? l.status === 'draft' : l.status === 'completed'
    );

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 16 : 0) }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Catatan Belanja</Text>
                <View style={{ width: 40 }} />
            </View>

            {/* Tabs */}
            <View style={styles.tabContainer}>
                <TouchableOpacity
                    style={[styles.tabButton, activeTab === 'active' && styles.activeTabButton]}
                    onPress={() => setActiveTab('active')}
                >
                    <Text style={[styles.tabText, activeTab === 'active' && styles.activeTabText]}>Belanja Aktif</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabButton, activeTab === 'history' && styles.activeTabButton]}
                    onPress={() => setActiveTab('history')}
                >
                    <Text style={[styles.tabText, activeTab === 'history' && styles.activeTabText]}>Riwayat</Text>
                </TouchableOpacity>
            </View>

            {listsLoading ? (
                <View style={styles.centerLoading}>
                    <ActivityIndicator size="large" color="#3B82F6" />
                </View>
            ) : (
                <ScrollView contentContainerStyle={[styles.listContent, { paddingBottom: 100 + insets.bottom }]}>
                    {filteredLists.length === 0 ? (
                        <View style={styles.emptyState}>
                            <ShoppingBag size={48} color="#CBD5E1" />
                            <Text style={styles.emptyTitle}>
                                {activeTab === 'active' ? 'Belum ada daftar belanja' : 'Belum ada riwayat belanja'}
                            </Text>
                            {activeTab === 'active' && (
                                <Text style={styles.emptyText}>Buat daftar belanjaanmu biar nggak ada yang kelupaan!</Text>
                            )}
                        </View>
                    ) : (
                        filteredLists.map((list) => (
                            <TouchableOpacity
                                key={list.id}
                                style={styles.listCard}
                                onPress={() => setSelectedListId(list.id)}
                            >
                                <View style={styles.listCardContent}>
                                    <View style={styles.listIcon}>
                                        <ListIcon size={24} color="#3B82F6" />
                                    </View>
                                    <View style={styles.listInfo}>
                                        <Text style={styles.listName}>{list.name}</Text>
                                        <Text style={styles.listMeta}>
                                            {list.itemCount} Barang • {list.boughtCount} Dibeli
                                        </Text>
                                        {list.status === 'completed' && (
                                            <Text style={styles.listTotal}>Total: {formatRupiah(list.totalAmount)}</Text>
                                        )}
                                    </View>
                                    <ChevronRight size={20} color="#94A3B8" />
                                </View>
                                {activeTab === 'active' && (
                                    <TouchableOpacity
                                        style={styles.deleteListButton}
                                        onPress={() => handleDeleteList(list.id)}
                                    >
                                        <Trash2 size={16} color="#EF4444" />
                                    </TouchableOpacity>
                                )}
                            </TouchableOpacity>
                        ))
                    )}
                </ScrollView>
            )}

            {activeTab === 'active' && (
                <TouchableOpacity
                    style={[styles.fab, { bottom: 24 + insets.bottom }]}
                    onPress={() => setCreateModalVisible(true)}
                >
                    <Plus size={24} color="#FFFFFF" />
                </TouchableOpacity>
            )}

            {/* Create Modal */}
            <Modal
                visible={isCreateModalVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setCreateModalVisible(false)}
            >
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                        <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>Buat Daftar Belanja</Text>
                                <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                                    <X size={24} color="#64748B" />
                                </TouchableOpacity>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Nama Daftar</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Contoh: Belanja Bulanan, Ke Pasar"
                                    value={newListName}
                                    onChangeText={setNewListName}
                                    autoFocus
                                />
                            </View>

                            <TouchableOpacity style={styles.submitButton} onPress={handleCreateList}>
                                <Text style={styles.submitButtonText}>Buat Daftar</Text>
                            </TouchableOpacity>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

function ShoppingDetailView({ listId, onBack }: { listId: number, onBack: () => void }) {
    const { details, loading, addItem, updateItem, deleteItem, updateItemStatus, finalizeList } = useShoppingListDetails(listId);
    const { categories: expenseCategories } = useCategories('expense');
    const insets = useSafeAreaInsets();

    const [isAddItemVisible, setAddItemVisible] = useState(false);
    const [itemName, setItemName] = useState('');
    const [itemPriority, setItemPriority] = useState<'urgent' | 'necessary' | 'optional'>('necessary');
    const [itemPrice, setItemPrice] = useState('');
    const [itemNote, setItemNote] = useState('');
    const [editingItem, setEditingItem] = useState<any>(null);

    // For price input modal when checking "bought"
    const [checkItem, setCheckItem] = useState<any>(null);
    const [actualPriceInput, setActualPriceInput] = useState('');

    const handleAddItem = async () => {
        if (!itemName.trim()) return;

        const itemData = {
            name: itemName,
            priority: itemPriority,
            estimatedPrice: parseRupiahInput(itemPrice),
            note: itemNote,
        };

        if (editingItem) {
            await updateItem(editingItem.id, itemData);
        } else {
            await addItem(itemData);
        }

        resetItemForm();
    };

    const resetItemForm = () => {
        setAddItemVisible(false);
        setEditingItem(null);
        setItemName('');
        setItemPrice('');
        setItemNote('');
        setItemPriority('necessary');
    };

    const handleEditItem = (item: any) => {
        setEditingItem(item);
        setItemName(item.name);
        setItemPriority(item.priority);
        setItemPrice(item.estimatedPrice ? item.estimatedPrice.toString() : '');
        setItemNote(item.note || '');
        setAddItemVisible(true);
    };

    const handleDeleteItem = (itemId: number) => {
        Alert.alert(
            'Hapus Barang',
            'Apakah Anda yakin ingin menghapus barang ini?',
            [
                { text: 'Batal', style: 'cancel' },
                { text: 'Hapus', style: 'destructive', onPress: () => deleteItem(itemId) }
            ]
        );
    };

    const handleItemAction = (item: any, action: 'bought' | 'skipped' | 'unavailable') => {
        if (action === 'bought') {
            setCheckItem(item);
            setActualPriceInput(item.estimatedPrice ? item.estimatedPrice.toString() : '');
        } else {
            updateItemStatus(item.id, action);
        }
    };

    const handleConfirmBought = async () => {
        if (!checkItem) return;
        await updateItemStatus(checkItem.id, 'bought', parseRupiahInput(actualPriceInput));
        setCheckItem(null);
        setActualPriceInput('');
    };

    const handleFinalize = () => {
        Alert.alert(
            'Selesai Belanja',
            'Simpan belanjaan ini? Total pengeluaran akan dicatat di Cashflow.',
            [
                {
                    text: 'Simpan', onPress: async () => {
                        const belanjaCategory = expenseCategories.find((c: Category) => c.name === 'Belanja') || expenseCategories[0];
                        if (belanjaCategory) {
                            await finalizeList(true, belanjaCategory.id, belanjaCategory.name);
                        } else {
                            // Fallback purely for safety
                            await finalizeList(true, 1, 'Belanja');
                        }
                        onBack();
                    }
                },
                { text: 'Batal', style: 'cancel' }
            ]
        );
    };

    if (loading || !details) {
        return (
            <View style={[styles.container, styles.centerLoading]}>
                <ActivityIndicator size="large" color="#3B82F6" />
            </View>
        );
    }

    const { list, items } = details;
    const pendingItems = items.filter(i => i.status === 'pending');
    const completedItems = items.filter(i => i.status !== 'pending');
    const totalSpent = items.reduce((sum, item) => sum + (item.status === 'bought' ? item.actualPrice * item.quantity : 0), 0);

    return (
        <View style={styles.container}>
            {/* Detail Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 16 : 0) }]}>
                <TouchableOpacity style={styles.backButton} onPress={onBack}>
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                    <Text style={styles.headerTitle}>{list.name}</Text>
                    <Text style={styles.headerSubtitle}>Total: {formatRupiah(totalSpent)}</Text>
                </View>
                {list.status === 'draft' && (
                    <TouchableOpacity style={styles.finalizeButton} onPress={handleFinalize}>
                        <Check size={20} color="#FFFFFF" />
                        <Text style={styles.finalizeText}>Selesai</Text>
                    </TouchableOpacity>
                )}
            </View>

            <ScrollView contentContainerStyle={[styles.detailContent, { paddingBottom: 100 + insets.bottom }]}>
                {/* Pending Items */}
                {pendingItems.map(item => (
                    <View key={item.id} style={styles.itemCard}>
                        <View style={styles.itemMain}>
                            <View style={styles.itemInfo}>
                                <Text style={styles.itemName}>{item.name}</Text>
                                <View style={styles.itemBadges}>
                                    <View style={[styles.priorityBadge,
                                    item.priority === 'urgent' ? { backgroundColor: '#FEE2E2' } :
                                        item.priority === 'optional' ? { backgroundColor: '#F1F5F9' } :
                                            { backgroundColor: '#FEF3C7' }
                                    ]}>
                                        <Text style={[styles.priorityText,
                                        item.priority === 'urgent' ? { color: '#EF4444' } :
                                            item.priority === 'optional' ? { color: '#64748B' } :
                                                { color: '#D97706' }
                                        ]}>
                                            {item.priority === 'urgent' ? 'Penting' : item.priority === 'necessary' ? 'Perlu' : 'Ingin'}
                                        </Text>
                                    </View>
                                    {item.estimatedPrice > 0 && <Text style={styles.estPrice}>Est: {formatRupiah(item.estimatedPrice)}</Text>}
                                </View>
                            </View>
                        </View>
                        {list.status === 'draft' && (
                            <View style={styles.itemActions}>
                                <TouchableOpacity style={styles.actionBtn} onPress={() => handleEditItem(item)}>
                                    <Edit2 size={16} color="#3B82F6" />
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.actionBtn} onPress={() => handleDeleteItem(item.id)}>
                                    <Trash2 size={16} color="#EF4444" />
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.actionBtn, styles.actionSkip]} onPress={() => handleItemAction(item, 'skipped')}>
                                    <X size={16} color="#64748B" />
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.actionBtn, styles.actionBuy]} onPress={() => handleItemAction(item, 'bought')}>
                                    <Check size={16} color="#FFFFFF" />
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                ))}

                {/* Completed Items */}
                {completedItems.length > 0 && (
                    <>
                        <Text style={styles.sectionHeader}>Sudah Diproses</Text>
                        {completedItems.map(item => (
                            <View key={item.id} style={[styles.itemCard, styles.itemCompleted]}>
                                <View style={styles.itemInfo}>
                                    <Text style={[styles.itemName, styles.textStrikethrough]}>{item.name}</Text>
                                    <Text style={styles.finalPrice}>
                                        {item.status === 'bought' ? formatRupiah(item.actualPrice) :
                                            item.status === 'skipped' ? 'Tidak jadi beli' : 'Habis/Tidak ada'}
                                    </Text>
                                </View>
                                <View style={styles.itemActions}>
                                    {list.status === 'draft' && (
                                        <>
                                            <TouchableOpacity style={styles.actionBtn} onPress={() => handleEditItem(item)}>
                                                <Edit2 size={16} color="#3B82F6" />
                                            </TouchableOpacity>
                                            <TouchableOpacity style={styles.actionBtn} onPress={() => handleDeleteItem(item.id)}>
                                                <Trash2 size={16} color="#EF4444" />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.actionBtn, styles.actionSkip]}
                                                onPress={() => updateItemStatus(item.id, 'pending')}
                                            >
                                                <ArrowLeft size={16} color="#64748B" />
                                            </TouchableOpacity>
                                        </>
                                    )}
                                    <View style={styles.statusIcon}>
                                        {item.status === 'bought' && <CheckCircle2 size={20} color="#10B981" />}
                                        {item.status === 'skipped' && <X size={20} color="#94A3B8" />}
                                        {item.status === 'unavailable' && <X size={20} color="#EF4444" />}
                                    </View>
                                </View>
                            </View>
                        ))}
                    </>
                )}

                <View style={{ height: 100 }} />
            </ScrollView>

            {list.status === 'draft' && (
                <TouchableOpacity style={[styles.fab, { bottom: 24 + insets.bottom }]} onPress={() => setAddItemVisible(true)}>
                    <Plus size={24} color="#FFFFFF" />
                </TouchableOpacity>
            )}

            {/* Add/Edit Item Modal */}
            <Modal visible={isAddItemVisible} transparent animationType="slide" onRequestClose={resetItemForm}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                        <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>{editingItem ? 'Edit Barang' : 'Tambah Barang'}</Text>
                                <TouchableOpacity onPress={resetItemForm}><X size={24} color="#64748B" /></TouchableOpacity>
                            </View>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Nama Barang</Text>
                                <TextInput style={styles.input} value={itemName} onChangeText={setItemName} placeholder="Misal: Beras, Sabun..." autoFocus />
                            </View>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Catatan (Opsional)</Text>
                                <TextInput style={styles.input} value={itemNote} onChangeText={setItemNote} placeholder="Merk, ukuran, dll..." />
                            </View>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Estimasi Harga (Opsional)</Text>
                                <TextInput style={styles.input} value={itemPrice} onChangeText={(text) => setItemPrice(formatRupiahInput(text))} keyboardType="numeric" placeholder="Rp 0" />
                            </View>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Prioritas</Text>
                                <View style={styles.prioritySelector}>
                                    {(['urgent', 'necessary', 'optional'] as const).map(p => (
                                        <TouchableOpacity
                                            key={p}
                                            style={[styles.priorityOption, itemPriority === p && styles.priorityOptionActive]}
                                            onPress={() => setItemPriority(p)}
                                        >
                                            <Text style={[styles.priorityOptionText, itemPriority === p && styles.priorityOptionTextActive]}>
                                                {p === 'urgent' ? 'Penting' : p === 'necessary' ? 'Perlu' : 'Ingin'}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>
                            <TouchableOpacity style={styles.submitButton} onPress={handleAddItem}>
                                <Text style={styles.submitButtonText}>{editingItem ? 'Simpan Perubahan' : 'Tambah'}</Text>
                            </TouchableOpacity>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>

            {/* Price Check Modal */}
            <Modal visible={!!checkItem} transparent animationType="fade" onRequestClose={() => setCheckItem(null)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContainer}>
                    <View style={[styles.modalContent, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                        <Text style={styles.modalTitle}>Harga Beli: {checkItem?.name}</Text>
                        <TextInput style={styles.input} value={actualPriceInput} onChangeText={(text) => setActualPriceInput(formatRupiahInput(text))} keyboardType="numeric" placeholder="Masukkan harga beli" autoFocus />
                        <View style={styles.rowButtons}>
                            <TouchableOpacity style={[styles.submitButton, styles.cancelButton]} onPress={() => setCheckItem(null)}><Text style={styles.cancelButtonText}>Batal</Text></TouchableOpacity>
                            <TouchableOpacity style={[styles.submitButton, { flex: 1 }]} onPress={handleConfirmBought}><Text style={styles.submitButtonText}>Simpan</Text></TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8FAFC' },
    centerLoading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    backButton: { marginRight: 16 },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    headerSubtitle: { fontSize: 12, color: '#64748B' },
    tabContainer: { flexDirection: 'row', backgroundColor: '#FFFFFF', paddingHorizontal: 20, paddingBottom: 0 },
    tabButton: { flex: 1, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: 'transparent', alignItems: 'center' },
    activeTabButton: { borderBottomColor: '#3B82F6' },
    tabText: { fontSize: 14, fontWeight: '600', color: '#64748B' },
    activeTabText: { color: '#3B82F6' },
    listContent: { padding: 20 },
    listCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', padding: 16, borderRadius: 16, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
    listCardContent: { flex: 1, flexDirection: 'row', alignItems: 'center' },
    listIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    listInfo: { flex: 1 },
    listName: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
    listMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
    listTotal: { fontSize: 12, fontWeight: '600', color: '#10B981', marginTop: 2 },
    deleteListButton: { padding: 8, marginLeft: 8 },
    emptyState: { alignItems: 'center', padding: 40 },
    emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 16, color: '#1E293B' },
    emptyText: { fontSize: 14, color: '#64748B', textAlign: 'center', marginTop: 8 },
    fab: { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: '#3B82F6', justifyContent: 'center', alignItems: 'center', elevation: 8, shadowColor: '#3B82F6', shadowOpacity: 0.3, shadowRadius: 8 },
    modalContainer: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
    modalContent: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    modalTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
    inputGroup: { marginBottom: 16 },
    label: { fontSize: 14, fontWeight: '600', color: '#1E293B', marginBottom: 8 },
    input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, fontSize: 16, color: '#1E293B' },
    submitButton: { backgroundColor: '#3B82F6', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
    submitButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
    detailContent: { padding: 20 },
    itemCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
    itemMain: { flex: 1 },
    itemName: { fontSize: 16, fontWeight: '600', color: '#1E293B', marginBottom: 4 },
    itemInfo: { flex: 1 },
    itemBadges: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    priorityBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
    priorityText: { fontSize: 10, fontWeight: '700' },
    estPrice: { fontSize: 12, color: '#64748B' },
    itemActions: { flexDirection: 'row', gap: 8 },
    actionBtn: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
    actionSkip: { backgroundColor: '#F1F5F9' },
    actionBuy: { backgroundColor: '#10B981' },
    sectionHeader: { fontSize: 14, fontWeight: '700', color: '#64748B', marginTop: 16, marginBottom: 12 },
    itemCompleted: { opacity: 0.7, backgroundColor: '#F8FAFC' },
    textStrikethrough: { textDecorationLine: 'line-through', color: '#94A3B8' },
    finalPrice: { fontSize: 14, fontWeight: '600', color: '#1E293B' },
    statusIcon: { marginLeft: 12 },
    prioritySelector: { flexDirection: 'row', gap: 8 },
    priorityOption: { flex: 1, paddingVertical: 10, borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, alignItems: 'center' },
    priorityOptionActive: { borderColor: '#3B82F6', backgroundColor: '#EFF6FF' },
    priorityOptionText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
    priorityOptionTextActive: { color: '#3B82F6' },
    rowButtons: { flexDirection: 'row', gap: 12, marginTop: 16 },
    cancelButton: { backgroundColor: '#F1F5F9', flex: 1 },
    cancelButtonText: { color: '#64748B', fontWeight: '600' },
    finalizeButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#3B82F6', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, gap: 4 },
    finalizeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
