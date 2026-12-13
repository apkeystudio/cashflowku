import { useCategories, useRecurringTransactions } from '@/database';
import { RecurrenceFrequency, monthlyEquivalent } from '@/utils/recurrence';
import { formatRupiahInput, parseRupiahInput } from '@/utils/currency';
import { fromLocalDateString, toDateInputValue, toLocalDateString } from '@/database/date';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { ArrowLeft, Plus, Repeat, Trash2, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Modal, Platform, ScrollView, StyleSheet, Switch,
  Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);

export default function TransaksiBerulangScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { recurring, loading, error, addRecurring, updateRecurring, setActive, removeRecurring } = useRecurringTransactions();
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const { categories } = useCategories(type);
  const [visible, setVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [label, setLabel] = useState('');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [startDate, setStartDate] = useState(toLocalDateString(new Date()));
  const [endDate, setEndDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [datePicker, setDatePicker] = useState<'start' | 'end' | null>(null);
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => recurring.filter((item) => item.isActive).reduce((result, item) => {
    const estimate = monthlyEquivalent(item.amount, item.frequency);
    if (item.type === 'income') result.income += estimate;
    else result.expense += estimate;
    return result;
  }, { income: 0, expense: 0 }), [recurring]);

  const resetForm = () => {
    setEditingId(null); setType('expense'); setAmount(''); setCategoryId(null); setNote('');
    setLabel(''); setFrequency('monthly'); setStartDate(toLocalDateString(new Date()));
    setEndDate(''); setIsActive(true);
  };

  const openNew = () => { resetForm(); setVisible(true); };
  const openEdit = (item: (typeof recurring)[number]) => {
    setEditingId(item.id); setType(item.type); setAmount(String(item.amount)); setCategoryId(item.categoryId);
    setNote(item.note); setLabel(item.label); setFrequency(item.frequency); setStartDate(item.startDate);
    setEndDate(item.endDate ?? ''); setIsActive(item.isActive); setVisible(true);
  };

  const save = async () => {
    const numericAmount = parseRupiahInput(amount);
    const category = categories.find((item) => item.id === categoryId);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return Alert.alert('Nominal tidak valid', 'Masukkan nominal lebih dari nol.');
    if (!category) return Alert.alert('Kategori wajib dipilih', 'Pilih kategori yang sesuai dengan jenis transaksi.');
    if (endDate && endDate < startDate) return Alert.alert('Tanggal tidak valid', 'Tanggal selesai tidak boleh sebelum tanggal mulai.');
    setSaving(true);
    const payload = {
      type, amount: numericAmount, categoryId: category.id, categoryName: category.name,
      note: note.trim(), label: label.trim(), frequency, startDate, endDate: endDate || null, isActive,
    };
    try {
      const success = editingId === null ? await addRecurring(payload) : await updateRecurring(editingId, payload);
      if (!success) Alert.alert('Gagal menyimpan', error ?? 'Periksa data lalu coba kembali.');
      else setVisible(false);
    } finally {
      setSaving(false);
    }
  };

  const chooseDate = (field: 'start' | 'end', date: Date) => {
    if (field === 'start') setStartDate(toDateInputValue(date));
    else setEndDate(toDateInputValue(date));
  };

  const renderPicker = (field: 'start' | 'end') => datePicker === field && (
    Platform.OS === 'android' ? (
      <DateTimePicker
        value={fromLocalDateString(field === 'start' ? startDate : endDate || startDate)}
        mode="date"
        onChange={(_, selected) => { setDatePicker(null); if (selected) chooseDate(field, selected); }}
      />
    ) : (
      <Modal transparent visible animationType="fade" onRequestClose={() => setDatePicker(null)}>
        <View style={styles.pickerOverlay}><View style={styles.pickerCard}>
          <DateTimePicker
            value={fromLocalDateString(field === 'start' ? startDate : endDate || startDate)}
            mode="date" display="spinner"
            onChange={(_, selected) => { if (selected) chooseDate(field, selected); }}
          />
          <TouchableOpacity style={styles.primaryButton} onPress={() => setDatePicker(null)}><Text style={styles.primaryText}>Selesai</Text></TouchableOpacity>
        </View></View>
      </Modal>
    )
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}><ArrowLeft color="#1E293B" size={23} /></TouchableOpacity>
        <Text style={styles.title}>Transaksi Berulang</Text>
        <TouchableOpacity onPress={openNew} style={styles.iconButton}><Plus color="#3B82F6" size={24} /></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 30 }}>
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>{recurring.filter((item) => item.isActive).length} template aktif</Text>
          <Text style={styles.summaryText}>Pemasukan rutin · estimasi {money(totals.income)}/bulan</Text>
          <Text style={styles.summaryText}>Pengeluaran rutin · estimasi {money(totals.expense)}/bulan</Text>
        </View>
        {loading ? <ActivityIndicator color="#3B82F6" style={{ marginTop: 30 }} /> : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : recurring.length === 0 ? (
          <View style={styles.empty}><Repeat size={36} color="#CBD5E1" /><Text style={styles.emptyTitle}>Belum ada transaksi berulang.</Text><Text style={styles.muted}>Buat template untuk gaji, cicilan, atau langganan.</Text></View>
        ) : recurring.map((item) => (
          <TouchableOpacity key={item.id} style={styles.item} onPress={() => openEdit(item)}>
            <View style={styles.itemTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.note || item.categoryName}</Text>
                <Text style={[styles.itemAmount, { color: item.type === 'income' ? '#10B981' : '#EF4444' }]}>
                  {item.type === 'income' ? '+' : '−'}{money(item.amount)}
                </Text>
                <Text style={styles.muted}>
                  {item.frequency === 'daily' ? 'Setiap hari' : item.frequency === 'weekly' ? 'Setiap minggu' : `Setiap bulan • tgl ${item.anchorDay}`}
                </Text>
                <Text style={styles.muted}>Berikutnya: {fromLocalDateString(item.nextDueDate).toLocaleDateString('id-ID')}</Text>
                {item.label ? <Text style={styles.muted}>🏷️ {item.label}</Text> : null}
              </View>
              <TouchableOpacity onPress={() => Alert.alert('Hapus template?', 'Transaksi yang sudah tercatat tetap disimpan.', [
                { text: 'Batal', style: 'cancel' },
                { text: 'Hapus', style: 'destructive', onPress: () => { void removeRecurring(item.id); } },
              ])} style={styles.smallIcon}><Trash2 size={17} color="#EF4444" /></TouchableOpacity>
            </View>
            <View style={styles.statusRow}>
              <Text style={[styles.badge, item.isActive ? styles.activeBadge : styles.pausedBadge]}>{item.isActive ? 'Aktif' : 'Jeda'}</Text>
              <Switch value={item.isActive} onValueChange={(value) => { void setActive(item.id, value); }} />
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
        <View style={styles.modalOverlay}><View style={[styles.modalCard, { paddingBottom: Math.max(20, insets.bottom + 12) }]}>
          <View style={styles.modalHeader}><Text style={styles.modalTitle}>{editingId === null ? 'Buat Template' : 'Edit Template'}</Text><TouchableOpacity onPress={() => setVisible(false)}><X size={22} color="#64748B" /></TouchableOpacity></View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <View style={styles.row}>
              {(['income', 'expense'] as const).map((value) => <TouchableOpacity key={value} onPress={() => { setType(value); setCategoryId(null); }} style={[styles.choice, type === value && styles.choiceActive]}><Text style={[styles.choiceText, type === value && styles.choiceTextActive]}>{value === 'income' ? 'Pemasukan' : 'Pengeluaran'}</Text></TouchableOpacity>)}
            </View>
            <Text style={styles.fieldLabel}>Nominal</Text>
            <TextInput style={styles.input} value={amount} onChangeText={(value) => setAmount(formatRupiahInput(value))} keyboardType="numeric" placeholder="0" />
            <Text style={styles.fieldLabel}>Kategori</Text>
            <View style={styles.row}>{categories.map((category) => <TouchableOpacity key={category.id} onPress={() => setCategoryId(category.id)} style={[styles.choice, categoryId === category.id && styles.choiceActive]}><Text style={[styles.choiceText, categoryId === category.id && styles.choiceTextActive]}>{category.icon} {category.name}</Text></TouchableOpacity>)}</View>
            <Text style={styles.fieldLabel}>Catatan</Text>
            <TextInput style={styles.input} value={note} onChangeText={setNote} placeholder="Contoh: Gaji bulanan" />
            <Text style={styles.fieldLabel}>Label (opsional)</Text>
            <TextInput style={styles.input} value={label} onChangeText={setLabel} maxLength={40} placeholder="Contoh: kebutuhan rumah" />
            <Text style={styles.fieldLabel}>Frekuensi</Text>
            <View style={styles.row}>{(['daily', 'weekly', 'monthly'] as const).map((value) => <TouchableOpacity key={value} onPress={() => setFrequency(value)} style={[styles.choice, frequency === value && styles.choiceActive]}><Text style={[styles.choiceText, frequency === value && styles.choiceTextActive]}>{value === 'daily' ? 'Harian' : value === 'weekly' ? 'Mingguan' : 'Bulanan'}</Text></TouchableOpacity>)}</View>
            <Text style={styles.fieldLabel}>Tanggal mulai</Text>
            <TouchableOpacity style={styles.input} onPress={() => setDatePicker('start')}><Text style={styles.inputText}>{startDate}</Text></TouchableOpacity>
            {renderPicker('start')}
            <Text style={styles.fieldLabel}>Tanggal selesai (opsional)</Text>
            <View style={styles.dateRow}>
              <TouchableOpacity style={[styles.input, { flex: 1 }]} onPress={() => setDatePicker('end')}><Text style={styles.inputText}>{endDate || 'Tanpa batas'}</Text></TouchableOpacity>
              {endDate ? <TouchableOpacity onPress={() => setEndDate('')}><Text style={styles.clearText}>Hapus</Text></TouchableOpacity> : null}
            </View>
            {renderPicker('end')}
            <View style={styles.statusRow}><Text style={styles.inputText}>Aktif</Text><Switch value={isActive} onValueChange={setIsActive} /></View>
            <Text style={styles.muted}>Transaksi otomatis dibuat saat aplikasi dibuka atau kembali aktif.</Text>
            <TouchableOpacity disabled={saving} style={styles.primaryButton} onPress={() => { void save(); }}>
              {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Simpan</Text>}
            </TouchableOpacity>
          </ScrollView>
        </View></View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { backgroundColor: '#FFFFFF', paddingHorizontal: 18, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  title: { fontSize: 18, fontWeight: '700', color: '#1E293B' },
  iconButton: { padding: 6 },
  summary: { padding: 18, backgroundColor: '#FFFFFF', borderRadius: 16, marginBottom: 16 },
  summaryTitle: { fontSize: 18, color: '#1E293B', fontWeight: '700', marginBottom: 8 },
  summaryText: { color: '#64748B', fontSize: 13, marginTop: 4 },
  item: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 12 },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start' },
  itemName: { color: '#1E293B', fontSize: 15, fontWeight: '700' },
  itemAmount: { fontSize: 18, fontWeight: '800', marginVertical: 5 },
  muted: { color: '#64748B', fontSize: 12, marginTop: 4 },
  smallIcon: { padding: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  badge: { fontSize: 11, fontWeight: '700', borderRadius: 12, paddingVertical: 5, paddingHorizontal: 9, overflow: 'hidden' },
  activeBadge: { color: '#047857', backgroundColor: '#D1FAE5' },
  pausedBadge: { color: '#64748B', backgroundColor: '#E2E8F0' },
  empty: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 28, marginTop: 8 },
  emptyTitle: { color: '#1E293B', fontWeight: '700', marginTop: 12 },
  error: { color: '#DC2626', marginTop: 10 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' },
  modalCard: { maxHeight: '92%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { color: '#1E293B', fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  choice: { backgroundColor: '#F1F5F9', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 },
  choiceActive: { backgroundColor: '#3B82F6' },
  choiceText: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  choiceTextActive: { color: '#FFFFFF' },
  fieldLabel: { color: '#64748B', fontSize: 12, fontWeight: '700', marginTop: 8, marginBottom: 6 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11, marginBottom: 5 },
  inputText: { color: '#334155', fontSize: 14 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clearText: { color: '#3B82F6', fontWeight: '600' },
  primaryButton: { backgroundColor: '#3B82F6', alignItems: 'center', padding: 14, borderRadius: 12, marginTop: 16, marginBottom: 10 },
  primaryText: { color: '#FFFFFF', fontWeight: '700' },
  pickerOverlay: { flex: 1, justifyContent: 'center', backgroundColor: '#0006', padding: 24 },
  pickerCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16 },
});
