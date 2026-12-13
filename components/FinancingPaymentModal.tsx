import type { Financing } from '@/database';
import { formatRupiahInput, parseRupiahInput } from '@/utils/currency';
import React, { useEffect, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
    visible: boolean;
    financing: Financing | null;
    onClose: () => void;
    onSave: (amount: number, note: string) => Promise<boolean>;
};

const formatCurrency = (amount: number) => new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
}).format(amount);

export function FinancingPaymentModal({ visible, financing, onClose, onSave }: Props) {
    const insets = useSafeAreaInsets();
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (visible && financing) {
            setAmount(formatRupiahInput(financing.remainingAmount));
            setNote('');
        }
    }, [visible, financing]);

    const handleSave = async () => {
        const numericAmount = parseRupiahInput(amount);
        if (!financing || numericAmount <= 0 || numericAmount > financing.remainingAmount) {
            Alert.alert('Nominal tidak valid', 'Masukkan pembayaran lebih dari nol dan tidak melebihi sisa tagihan.');
            return;
        }
        setSaving(true);
        try {
            if (await onSave(numericAmount, note.trim())) onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
                <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                    <View style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom + 24) }]}>
                        <ScrollView keyboardShouldPersistTaps="handled">
                            <Text style={styles.title}>Catat Pembayaran</Text>
                            <Text style={styles.subtitle}>{financing?.name} · sisa {formatCurrency(financing?.remainingAmount ?? 0)}</Text>
                            <Text style={styles.label}>Jumlah (Rp)</Text>
                            <TextInput style={styles.input} value={amount} onChangeText={(value) => setAmount(formatRupiahInput(value))} keyboardType="numeric" placeholder="0" />
                            <Text style={styles.label}>Catatan (opsional)</Text>
                            <TextInput style={styles.input} value={note} onChangeText={setNote} placeholder="Contoh: cicilan bulan ini" />
                            <View style={styles.actions}>
                                <TouchableOpacity style={[styles.button, styles.cancel]} onPress={onClose} disabled={saving}>
                                    <Text style={styles.cancelText}>Batal</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.button, styles.save]} onPress={handleSave} disabled={saving}>
                                    <Text style={styles.saveText}>{saving ? 'Menyimpan…' : 'Simpan pembayaran'}</Text>
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.45)' },
    sheet: { maxHeight: '85%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
    title: { fontSize: 20, fontWeight: '700', color: '#1E293B' },
    subtitle: { marginTop: 6, marginBottom: 20, color: '#64748B' },
    label: { marginBottom: 8, marginTop: 14, color: '#334155', fontWeight: '600' },
    input: { minHeight: 48, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 14, color: '#1E293B' },
    actions: { flexDirection: 'row', gap: 12, marginTop: 24 },
    button: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
    cancel: { backgroundColor: '#F1F5F9' },
    save: { backgroundColor: '#2563EB' },
    cancelText: { color: '#475569', fontWeight: '700' },
    saveText: { color: '#FFFFFF', fontWeight: '700' },
});
