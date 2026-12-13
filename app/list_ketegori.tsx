import { useCategories, useDatabase } from '@/database';
import { useRouter } from 'expo-router';
import {
    ArrowLeft,
    Briefcase,
    Car,
    Coffee,
    DollarSign,
    Gamepad2,
    Gift,
    GraduationCap,
    Heart,
    Home as HomeIcon,
    PieChart,
    Plus,
    Search,
    ShoppingBag,
    Smartphone,
    Trash2,
    TrendingUp,
    Wallet,
    Zap
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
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

const iconOptions = [
    { name: 'Briefcase', Icon: Briefcase },
    { name: 'Gift', Icon: Gift },
    { name: 'TrendingUp', Icon: TrendingUp },
    { name: 'DollarSign', Icon: DollarSign },
    { name: 'PieChart', Icon: PieChart },
    { name: 'ShoppingBag', Icon: ShoppingBag },
    { name: 'Coffee', Icon: Coffee },
    { name: 'Car', Icon: Car },
    { name: 'Home', Icon: HomeIcon },
    { name: 'Zap', Icon: Zap },
    { name: 'Smartphone', Icon: Smartphone },
    { name: 'Heart', Icon: Heart },
    { name: 'Wallet', Icon: Wallet },
];

const colorOptions = [
    '#3B82F6', '#9333EA', '#10B981', '#F97316', '#06B6D4',
    '#F43F5E', '#F59E0B', '#6366F1', '#14B8A6', '#EAB308',
    '#0EA5E9', '#EC4899', '#EF4444', '#84CC16',
];

export default function ListKategoriScreen() {
    const router = useRouter();
    const { isReady } = useDatabase();
    const activeTabState = useState<'income' | 'expense'>('income');
    const [activeTab, setActiveTab] = activeTabState;
    const [searchQuery, setSearchQuery] = useState('');
    const [modalVisible, setModalVisible] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [selectedIcon, setSelectedIcon] = useState('Wallet');
    const [selectedColor, setSelectedColor] = useState('#3B82F6');
    const insets = useSafeAreaInsets();

    const { categories, loading, addCategory, deleteCategory, refetch } = useCategories(activeTab);

    const filteredList = categories.filter(cat =>
        cat.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const getIcon = (iconName: string) => {
        return iconMap[iconName] || Wallet;
    };

    const handleAddCategory = async () => {
        if (!newCategoryName.trim()) {
            Alert.alert('Error', 'Nama kategori tidak boleh kosong');
            return;
        }

        const result = await addCategory(newCategoryName.trim(), activeTab, selectedIcon, selectedColor);
        if (!result.success) {
            Alert.alert('Gagal menambah kategori', result.message);
            return;
        }
        setModalVisible(false);
        setNewCategoryName('');
        setSelectedIcon('Wallet');
        setSelectedColor('#3B82F6');
    };

    const handleDeleteCategory = (id: number, name: string) => {
        Alert.alert(
            'Hapus Kategori',
            `Apakah Anda yakin ingin menghapus kategori "${name}"? Transaksi lama tetap tersimpan, tetapi anggaran kategori ini ikut dihapus.`,
            [
                { text: 'Batal', style: 'cancel' },
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: async () => {
                        const result = await deleteCategory(id);
                        if (!result.success) Alert.alert('Gagal menghapus kategori', result.message);
                    },
                },
            ]
        );
    };

    if (!isReady || loading) {
        return (
            <View style={[styles.container, styles.loadingContainer]}>
                <ActivityIndicator size="large" color="#3B82F6" />
                <Text style={styles.loadingText}>Memuat kategori...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + (Platform.OS === 'android' ? 16 : 0) }]}>
                <View style={styles.headerTop}>
                    <TouchableOpacity style={styles.headerButton} onPress={() => router.back()}>
                        <ArrowLeft size={24} color="#94A3B8" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Kategori</Text>
                    <TouchableOpacity
                        style={styles.headerButton}
                        onPress={() => setModalVisible(true)}
                    >
                        <Plus size={24} color="#94A3B8" />
                    </TouchableOpacity>
                </View>

                {/* Search Bar */}
                <View style={styles.searchContainer}>
                    <Search size={20} color="#94A3B8" style={styles.searchIcon} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Cari kategori..."
                        placeholderTextColor="#94A3B8"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                </View>

                {/* Tabs */}
                <View style={styles.tabsContainer}>
                    <TouchableOpacity
                        style={[
                            styles.tab,
                            activeTab === 'income' && styles.tabActive,
                        ]}
                        onPress={() => setActiveTab('income')}
                    >
                        <Text style={[
                            styles.tabText,
                            activeTab === 'income' && styles.tabTextActiveIncome,
                        ]}>
                            Pemasukan
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[
                            styles.tab,
                            activeTab === 'expense' && styles.tabActive,
                        ]}
                        onPress={() => setActiveTab('expense')}
                    >
                        <Text style={[
                            styles.tabText,
                            activeTab === 'expense' && styles.tabTextActiveExpense,
                        ]}>
                            Pengeluaran
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* List Content */}
            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: 100 + insets.bottom }]}
                showsVerticalScrollIndicator={false}
            >
                {filteredList.length > 0 ? (
                    filteredList.map((cat) => {
                        const IconComponent = getIcon(cat.icon);
                        return (
                            <View key={cat.id.toString()} style={styles.categoryItem}>
                                <View style={[styles.categoryIcon, { backgroundColor: `${cat.color}20` }]}>
                                    <IconComponent size={20} color={cat.color} />
                                </View>
                                <View style={styles.categoryInfo}>
                                    <Text style={styles.categoryName}>{cat.name}</Text>
                                    <Text style={styles.categoryCount}>
                                        {activeTab === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                                    </Text>
                                </View>
                                <TouchableOpacity
                                    style={styles.deleteButton}
                                    onPress={() => handleDeleteCategory(cat.id, cat.name)}
                                >
                                    <Trash2 size={18} color="#F43F5E" />
                                </TouchableOpacity>
                            </View>
                        );
                    })
                ) : (
                    <View style={styles.emptyState}>
                        <Text style={styles.emptyStateText}>Kategori tidak ditemukan</Text>
                    </View>
                )}
            </ScrollView>

            {/* Floating Action Button */}
            <TouchableOpacity
                style={[
                    styles.fab,
                    {
                        backgroundColor: activeTab === 'income' ? '#3B82F6' : '#F43F5E',
                        bottom: 24 + insets.bottom
                    }
                ]}
                onPress={() => setModalVisible(true)}
            >
                <Plus size={24} color="#FFFFFF" strokeWidth={3} />
            </TouchableOpacity>

            {/* Add Category Modal */}
            <Modal
                visible={modalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Tambah Kategori</Text>

                        <TextInput
                            style={styles.modalInput}
                            placeholder="Nama kategori"
                            placeholderTextColor="#94A3B8"
                            value={newCategoryName}
                            onChangeText={setNewCategoryName}
                        />

                        <Text style={styles.modalLabel}>Pilih Icon</Text>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={styles.iconScroll}
                        >
                            {iconOptions.map((item) => (
                                <TouchableOpacity
                                    key={item.name}
                                    style={[
                                        styles.iconOption,
                                        selectedIcon === item.name && { borderColor: selectedColor, borderWidth: 2 }
                                    ]}
                                    onPress={() => setSelectedIcon(item.name)}
                                >
                                    <item.Icon size={24} color={selectedIcon === item.name ? selectedColor : '#64748B'} />
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        <Text style={styles.modalLabel}>Pilih Warna</Text>
                        <View style={styles.colorGrid}>
                            {colorOptions.map((color) => (
                                <TouchableOpacity
                                    key={color}
                                    style={[
                                        styles.colorOption,
                                        { backgroundColor: color },
                                        selectedColor === color && styles.colorOptionSelected,
                                    ]}
                                    onPress={() => setSelectedColor(color)}
                                />
                            ))}
                        </View>

                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={styles.modalCancelButton}
                                onPress={() => setModalVisible(false)}
                            >
                                <Text style={styles.modalCancelText}>Batal</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalSaveButton, { backgroundColor: activeTab === 'income' ? '#3B82F6' : '#F43F5E' }]}
                                onPress={handleAddCategory}
                            >
                                <Text style={styles.modalSaveText}>Simpan</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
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
        paddingHorizontal: 24,
        paddingBottom: 8,
    },
    headerTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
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
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        paddingHorizontal: 16,
        marginBottom: 16,
    },
    searchIcon: {
        marginRight: 12,
    },
    searchInput: {
        flex: 1,
        paddingVertical: 12,
        fontSize: 14,
        fontWeight: '500',
        color: '#1E293B',
    },
    tabsContainer: {
        flexDirection: 'row',
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        padding: 4,
        marginBottom: 8,
    },
    tab: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 8,
        alignItems: 'center',
    },
    tabActive: {
        backgroundColor: '#FFFFFF',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    tabText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#94A3B8',
    },
    tabTextActiveIncome: {
        color: '#3B82F6',
    },
    tabTextActiveExpense: {
        color: '#F43F5E',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 24,
        paddingTop: 8,
    },
    categoryItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F8FAFC',
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    categoryIcon: {
        width: 48,
        height: 48,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    categoryInfo: {
        flex: 1,
    },
    categoryName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155',
    },
    categoryCount: {
        fontSize: 10,
        color: '#94A3B8',
        fontWeight: '500',
        marginTop: 2,
    },
    deleteButton: {
        padding: 8,
    },
    emptyState: {
        paddingVertical: 40,
        alignItems: 'center',
    },
    emptyStateText: {
        fontSize: 14,
        fontWeight: '500',
        color: '#94A3B8',
    },
    fab: {
        position: 'absolute',
        right: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
        elevation: 10,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 24,
        width: '100%',
        maxWidth: 400,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
        marginBottom: 24,
        textAlign: 'center',
    },
    modalInput: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 16,
        fontSize: 14,
        fontWeight: '500',
        color: '#1E293B',
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#F1F5F9',
    },
    modalLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#64748B',
        marginBottom: 12,
    },
    iconScroll: {
        marginBottom: 20,
    },
    iconOption: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    colorGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 24,
    },
    colorOption: {
        width: 36,
        height: 36,
        borderRadius: 18,
    },
    colorOptionSelected: {
        borderWidth: 3,
        borderColor: '#1E293B',
    },
    modalButtons: {
        flexDirection: 'row',
        gap: 12,
    },
    modalCancelButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
    },
    modalCancelText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#64748B',
    },
    modalSaveButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    modalSaveText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#FFFFFF',
    },
});
