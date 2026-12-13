import * as DocumentPicker from 'expo-document-picker';
// Using legacy API to avoid deprecation warnings for getInfoAsync
// @ts-ignore
import * as FileSystem from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import {
    ArrowLeft,
    Bell,
    ChevronRight,
    Database,
    Download,
    FileDown,
    FileText,
    Info,
    Repeat,
    Shield,
    X,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
    Alert,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../database/service';
import { ExportCsvModal } from '@/components/ExportCsvModal';
import { cancelNotificationsByKind, scheduleDailyReminder } from '@/utils/notifications';
import { isBudgetAlertsEnabled, setBudgetAlertsEnabled } from '@/utils/budgetAlerts';

// Configure Notifications Handler (gracefully handle Expo Go limitations)
try {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowAlert: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
            shouldShowBanner: true,
            shouldShowList: true,
            priority: Notifications.AndroidNotificationPriority.HIGH,
        }),
    });
} catch (error) {
    console.log('Notifications setup skipped (Expo Go limitation for push notifications)');
}

const PRIVACY_CONTENT = `
Kebijakan Privasi Cashflowku

1. Pengumpulan & Penyimpanan Data
Data keuangan disimpan secara lokal pada perangkat Anda menggunakan database SQLite. Aplikasi tidak mengirimkan data transaksi ke server.

2. Penggunaan Data
Data digunakan untuk menyediakan fitur aplikasi seperti statistik, riwayat keuangan, dan anggaran.

3. Keamanan Informasi
Keamanan data lokal bergantung pada keamanan perangkat Anda. Gunakan pengunci perangkat dan simpan file backup dengan aman.

4. Penghapusan Data
Anda dapat menghapus data dengan menghapus aplikasi. Mengimpor backup akan mengganti database lokal yang sedang digunakan.

5. Perubahan Kebijakan
Kebijakan ini dapat diperbarui seiring pengembangan fitur. Penggunaan berkelanjutan berarti Anda menyetujui perubahan tersebut.
`;

const TERMS_CONTENT = `
Syarat & Ketentuan (S&K) Cashflowku

1. Ketentuan Penggunaan
Aplikasi disediakan "sebagaimana adanya". Pengguna bertanggung jawab penuh atas keakuratan penginputan data. Aplikasi ini adalah alat bantu pencatatan, bukan penasihat keuangan profesional.

2. Penyimpanan dan Backup
Data disimpan di perangkat. Pengguna bertanggung jawab membuat dan menyimpan backup secara berkala. Import database akan mengganti data lokal saat ini.

3. Hak Kekayaan Intelektual
Seluruh sistem, desain, dan ikon di dalam aplikasi adalah hak milik intelektual pengembang. Dilarang mendistribusikan ulang atau melakukan rekayasa balik (reverse engineering) tanpa izin.
`;

export default function PengaturanScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();

    // State
    const [isReminderEnabled, setIsReminderEnabled] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [modalContent, setModalContent] = useState({ title: '', content: '' });
    const [exportVisible, setExportVisible] = useState(false);
    const [budgetAlertsEnabled, setBudgetAlertsEnabledState] = useState(true);

    // Check notification status on load
    useEffect(() => {
        checkNotificationStatus();
        isBudgetAlertsEnabled().then(setBudgetAlertsEnabledState);
    }, []);

    const toggleBudgetAlerts = async (value: boolean) => {
        setBudgetAlertsEnabledState(value);
        await setBudgetAlertsEnabled(value);
    };

    const checkNotificationStatus = async () => {
        try {
            const settings = await Notifications.getPermissionsAsync();
            setIsReminderEnabled(settings.granted && settings.status === 'granted');
        } catch (error) {
            console.log('Notification check skipped:', error);
            setIsReminderEnabled(false);
        }
    };

    const toggleReminder = async (value: boolean) => {
        try {
            if (value) {
                const { status } = await Notifications.requestPermissionsAsync();
                if (status === 'granted') {
                    setIsReminderEnabled(true);
                    await scheduleDailyReminder();
                    Alert.alert("Sukses", "Pengingat harian aktif setiap jam 20:00");
                } else {
                    Alert.alert("Izin Ditolak", "Mohon aktifkan izin notifikasi di pengaturan HP Anda.");
                    setIsReminderEnabled(false);
                }
            } else {
                await cancelNotificationsByKind('daily-reminder');
                setIsReminderEnabled(false);
            }
        } catch (error) {
            console.log('Notification toggle error:', error);
            Alert.alert(
                "Fitur Tidak Tersedia",
                "Pengingat tidak tersedia di Expo Go. Gunakan development build untuk fitur lengkap."
            );
            setIsReminderEnabled(false);
        }
    };

    const handleBackup = async () => {
        try {
            const dbUri = (FileSystem as any).documentDirectory + 'SQLite/cashflowku.db';
            const fileInfo = await FileSystem.getInfoAsync(dbUri);

            if (!fileInfo.exists) {
                Alert.alert("Error", "Database belum tersedia untuk dibackup.");
                return;
            }

            if (await Sharing.isAvailableAsync()) {
                await Sharing.shareAsync(dbUri, {
                    mimeType: 'application/x-sqlite3',
                    dialogTitle: 'Backup Database Cashflowku',
                    UTI: 'public.database'
                });
            } else {
                Alert.alert("Error", "Fitur sharing tidak tersedia di perangkat ini.");
            }
        } catch (error) {
            Alert.alert("Error", "Gagal melakukan backup: " + (error as any).message);
        }
    };

    const handleImport = async () => {
        try {
            Alert.alert(
                "Peringatan Import",
                "Import database akan menimpa seluruh data Anda saat ini. Lanjutkan?",
                [
                    { text: "Batal", style: "cancel" },
                    {
                        text: "Lanjutkan",
                        style: "destructive",
                        onPress: async () => {
                            try {
                                const result = await DocumentPicker.getDocumentAsync({
                                    copyToCacheDirectory: true,
                                    type: '*/*'
                                });

                                if (!result.canceled && result.assets && result.assets.length > 0) {
                                    const sourceUri = result.assets[0].uri;
                                    const directoryUri = (FileSystem as any).documentDirectory + 'SQLite';
                                    const targetUri = directoryUri + '/cashflowku.db';
                                    const suffix = Date.now();
                                    const stagedUri = `${targetUri}.${suffix}.import`;
                                    const backupUri = `${targetUri}.${suffix}.backup`;

                                    const dirInfo = await FileSystem.getInfoAsync(directoryUri);
                                    if (!dirInfo.exists) {
                                        await FileSystem.makeDirectoryAsync(directoryUri);
                                    }

                                    await FileSystem.copyAsync({ from: sourceUri, to: stagedUri });
                                    let originalMoved = false;
                                    try {
                                        await db.close();
                                        const targetInfo = await FileSystem.getInfoAsync(targetUri);
                                        if (targetInfo.exists) {
                                            await FileSystem.moveAsync({ from: targetUri, to: backupUri });
                                            originalMoved = true;
                                        }
                                        await FileSystem.moveAsync({ from: stagedUri, to: targetUri });
                                        await db.open();
                                    } catch (error) {
                                        if (originalMoved) {
                                            await db.close();
                                            const currentTarget = await FileSystem.getInfoAsync(targetUri);
                                            if (currentTarget.exists) {
                                                await FileSystem.deleteAsync(targetUri);
                                            }
                                            await FileSystem.moveAsync({ from: backupUri, to: targetUri });
                                        }
                                        await db.open();
                                        throw error;
                                    } finally {
                                        const stagedInfo = await FileSystem.getInfoAsync(stagedUri);
                                        if (stagedInfo.exists) {
                                            await FileSystem.deleteAsync(stagedUri);
                                        }
                                    }

                                    let cleanupWarning = '';
                                    if (originalMoved) {
                                        try {
                                            await FileSystem.deleteAsync(backupUri);
                                        } catch (error) {
                                            cleanupWarning = `Database berhasil diimport, tetapi backup sementara belum dapat dihapus: ${error instanceof Error ? error.message : String(error)}`;
                                        }
                                    }
                                    Alert.alert(
                                        "Sukses",
                                        cleanupWarning || "Database berhasil diimport. Silakan restart aplikasi untuk melihat perubahan.",
                                    );
                                }
                            } catch (error) {
                                Alert.alert("Error", "Gagal mengimport database: " + (error instanceof Error ? error.message : String(error)));
                            }
                        }
                    }
                ]
            );
        } catch (error) {
            Alert.alert("Error", "Gagal mengimport database: " + (error as any).message);
        }
    };

    const openModal = (title: string, content: string) => {
        setModalContent({ title, content });
        setModalVisible(true);
    };

    const SettingItem = ({
        icon: Icon,
        label,
        value,
        onPress,
        hasToggle = false,
        isToggled = false,
        onToggle,
        showChevron = true
    }: {
        icon: any;
        label: string;
        value?: string;
        onPress?: () => void;
        hasToggle?: boolean;
        isToggled?: boolean;
        onToggle?: (val: boolean) => void;
        showChevron?: boolean;
    }) => (
        <TouchableOpacity
            style={styles.settingItem}
            onPress={hasToggle ? () => onToggle && onToggle(!isToggled) : onPress}
            activeOpacity={hasToggle ? 1 : 0.7}
            disabled={!onPress && !hasToggle}
        >
            <View style={styles.settingLeft}>
                <View style={[styles.iconContainer, { backgroundColor: hasToggle && isToggled ? '#DBEAFE' : '#F1F5F9' }]}>
                    <Icon size={20} color={hasToggle && isToggled ? '#3B82F6' : '#64748B'} />
                </View>
                <Text style={styles.settingLabel}>{label}</Text>
            </View>

            <View style={styles.settingRight}>
                {value && <Text style={styles.settingValue}>{value}</Text>}

                {hasToggle ? (
                    <Switch
                        trackColor={{ false: '#E2E8F0', true: '#BFDBFE' }}
                        thumbColor={isToggled ? '#3B82F6' : '#94A3B8'}
                        ios_backgroundColor="#E2E8F0"
                        onValueChange={onToggle}
                        value={isToggled}
                    />
                ) : (
                    showChevron && <ChevronRight size={20} color="#CBD5E1" />
                )}
            </View>
        </TouchableOpacity>
    );

    const SectionHeader = ({ title }: { title: string }) => (
        <Text style={styles.sectionHeader}>{title}</Text>
    );

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={styles.backButton}
                >
                    <ArrowLeft size={24} color="#1E293B" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Pengaturan</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView
                style={styles.content}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <SectionHeader title="Umum" />
                <View style={styles.sectionCard}>
                    <SettingItem
                        icon={Bell}
                        label="Reminder Harian"
                        hasToggle
                        isToggled={isReminderEnabled}
                        onToggle={toggleReminder}
                    />
                    <View style={styles.divider} />
                    <SettingItem
                        icon={Bell}
                        label="Peringatan Anggaran"
                        hasToggle
                        isToggled={budgetAlertsEnabled}
                        onToggle={toggleBudgetAlerts}
                    />
                    <View style={styles.divider} />
                    <SettingItem
                        icon={Repeat}
                        label="Transaksi Berulang"
                        onPress={() => router.push('/transaksi_berulang')}
                    />
                </View>
                <Text style={styles.sectionDescription}>
                    Notifikasi akan muncul setiap pukul 20:00 untuk mengingatkan Anda mencatat transaksi.
                </Text>
                <Text style={styles.sectionDescription}>
                    Peringatan dikirim saat pengeluaran mencapai 80% dan 100% dari anggaran kategori.
                </Text>

                {/* Section: Data */}
                <SectionHeader title="Data & Keamanan" />
                <View style={styles.sectionCard}>
                    <SettingItem
                        icon={Database}
                        label="Backup Database"
                        onPress={handleBackup}
                    />
                    <View style={styles.divider} />
                    <SettingItem
                        icon={Download}
                        label="Import Database"
                        onPress={handleImport}
                    />
                    <View style={styles.divider} />
                    <SettingItem
                        icon={FileDown}
                        label="Export Transaksi (CSV)"
                        onPress={() => setExportVisible(true)}
                    />
                </View>

                {/* Section: Tentang */}
                <SectionHeader title="Tentang Aplikasi" />
                <View style={styles.sectionCard}>
                    <SettingItem
                        icon={Shield}
                        label="Kebijakan Privasi"
                        onPress={() => openModal("Kebijakan Privasi", PRIVACY_CONTENT)}
                    />
                    <View style={styles.divider} />
                    <SettingItem
                        icon={FileText}
                        label="Syarat & Ketentuan"
                        onPress={() => openModal("Syarat & Ketentuan", TERMS_CONTENT)}
                    />
                    <View style={styles.divider} />
                    <SettingItem
                        icon={Info}
                        label="Versi Aplikasi"
                        value="1.0.0"
                        showChevron={false}
                        onPress={() => { }}
                    />
                </View>

                <View style={{ height: 40 }} />
                <Text style={styles.footerText}>
                    Cashflowku v1.0.0
                </Text>
                <Text style={styles.footerSubText}>
                    Dibuat dengan ❤️ untuk pengelolaan keuangan yang lebih baik.
                </Text>

                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Info Modal */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{modalContent.title}</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)}>
                                <X size={24} color="#64748B" />
                            </TouchableOpacity>
                        </View>
                        <ScrollView style={styles.modalBody}>
                            <Text style={styles.modalText}>{modalContent.content}</Text>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
            <ExportCsvModal
                visible={exportVisible}
                onClose={() => setExportVisible(false)}
                defaultMonth={new Date().getMonth() + 1}
                defaultYear={new Date().getFullYear()}
                defaultPeriod="all"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingBottom: 20,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    backButton: {
        padding: 8,
        marginLeft: -8,
        borderRadius: 20,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
    },
    content: {
        flex: 1,
    },
    scrollContent: {
        padding: 24,
    },
    sectionHeader: {
        fontSize: 12,
        fontWeight: '700',
        color: '#94A3B8',
        marginBottom: 8,
        marginTop: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    sectionCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        paddingVertical: 4,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: 8,
        ...Platform.select({
            ios: {
                shadowColor: '#64748B',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.05,
                shadowRadius: 8,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    sectionDescription: {
        fontSize: 12,
        color: '#94A3B8',
        marginBottom: 24,
        marginLeft: 4,
        lineHeight: 18,
    },
    settingItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
    },
    settingLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    iconContainer: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    settingLabel: {
        fontSize: 15,
        fontWeight: '500',
        color: '#1E293B',
    },
    settingRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    settingValue: {
        fontSize: 14,
        color: '#94A3B8',
    },
    divider: {
        height: 1,
        backgroundColor: '#F1F5F9',
        marginLeft: 52, // Align with text start
    },
    footerText: {
        textAlign: 'center',
        fontSize: 14,
        fontWeight: '600',
        color: '#CBD5E1',
        marginBottom: 4,
    },
    footerSubText: {
        textAlign: 'center',
        fontSize: 12,
        color: '#E2E8F0',
    },
    infoBox: {
        flexDirection: 'row',
        backgroundColor: '#EFF6FF',
        padding: 12,
        borderRadius: 12,
        marginTop: 8,
        marginBottom: 24,
        marginHorizontal: 4,
        gap: 10,
    },
    infoText: {
        flex: 1,
        fontSize: 12,
        color: '#3B82F6',
        lineHeight: 18,
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        height: '80%',
        padding: 24,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
    },
    modalBody: {
        maxHeight: 400,
    },
    modalText: {
        fontSize: 14,
        color: '#475569',
        lineHeight: 22,
    },
});
