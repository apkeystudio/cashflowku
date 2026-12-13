import { db } from '@/database/service';
import { exportTransactionsCsv, MAX_EXPORT_ROWS } from '@/utils/csvExport';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

type Props = {
  visible: boolean;
  onClose: () => void;
  defaultMonth: number;
  defaultYear: number;
  defaultPeriod?: 'month' | 'all';
};

export function ExportCsvModal({ visible, onClose, defaultMonth, defaultYear, defaultPeriod = 'month' }: Props) {
  const [period, setPeriod] = useState<'month' | 'year' | 'all'>('month');
  const [type, setType] = useState<'all' | 'income' | 'expense'>('all');
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const filters = useMemo(() => {
    const base = type === 'all' ? {} : { type };
    if (period === 'all') return base;
    if (period === 'year') return { ...base, startDate: `${defaultYear}-01-01`, endDate: `${defaultYear}-12-31` };
    const lastDay = new Date(defaultYear, defaultMonth, 0).getDate();
    return { ...base, startDate: `${defaultYear}-${String(defaultMonth).padStart(2, '0')}-01`, endDate: `${defaultYear}-${String(defaultMonth).padStart(2, '0')}-${lastDay}` };
  }, [period, type, defaultMonth, defaultYear]);

  useEffect(() => {
    if (!visible) return;
    setPeriod(defaultPeriod);
    setLoading(true);
    db.getTransactionCount(filters)
      .then(setCount)
      .catch(() => setCount(0))
      .finally(() => setLoading(false));
  }, [visible, filters, defaultPeriod]);

  const doExport = async () => {
    setExporting(true);
    try {
      const result = await exportTransactionsCsv(filters);
      Alert.alert('Berhasil', `${result.count} transaksi siap dibagikan.`);
      onClose();
    } catch (error) {
      Alert.alert('Export gagal', error instanceof Error ? error.message : 'Gagal mengekspor transaksi.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Export Transaksi (CSV)</Text>
          <Text style={styles.label}>Periode</Text>
          <View style={styles.row}>
            {(['month', 'year', 'all'] as const).map((value) => (
              <Choice key={value} active={period === value} onPress={() => setPeriod(value)}>
                {value === 'month' ? 'Bulan ini' : value === 'year' ? 'Tahun ini' : 'Semua data'}
              </Choice>
            ))}
          </View>
          <Text style={styles.label}>Jenis transaksi</Text>
          <View style={styles.row}>
            {(['all', 'income', 'expense'] as const).map((value) => (
              <Choice key={value} active={type === value} onPress={() => setType(value)}>
                {value === 'all' ? 'Semua' : value === 'income' ? 'Pemasukan' : 'Pengeluaran'}
              </Choice>
            ))}
          </View>
          <Text style={styles.count}>{loading ? 'Menghitung…' : `${count.toLocaleString('id-ID')} transaksi`}</Text>
          {count > MAX_EXPORT_ROWS && <Text style={styles.error}>Maksimal {MAX_EXPORT_ROWS.toLocaleString('id-ID')} transaksi per ekspor.</Text>}
          <View style={styles.row}>
            <TouchableOpacity onPress={onClose} style={styles.cancel}><Text style={styles.cancelText}>Batal</Text></TouchableOpacity>
            <TouchableOpacity disabled={loading || exporting || count === 0 || count > MAX_EXPORT_ROWS} onPress={doExport} style={styles.submit}>
              {exporting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>Bagikan CSV</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Choice({ active, onPress, children }: { active: boolean; onPress: () => void; children: React.ReactNode }) {
  return <TouchableOpacity onPress={onPress} style={[styles.choice, active && styles.choiceActive]}><Text style={[styles.choiceText, active && styles.choiceTextActive]}>{children}</Text></TouchableOpacity>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' },
  card: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 36 },
  title: { color: '#1E293B', fontSize: 19, fontWeight: '700', marginBottom: 18 },
  label: { color: '#64748B', fontSize: 13, fontWeight: '600', marginTop: 8, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  choice: { borderRadius: 18, backgroundColor: '#F1F5F9', paddingHorizontal: 12, paddingVertical: 9 },
  choiceActive: { backgroundColor: '#3B82F6' },
  choiceText: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  choiceTextActive: { color: '#FFFFFF' },
  count: { color: '#334155', marginVertical: 12 },
  error: { color: '#DC2626', marginBottom: 12 },
  cancel: { flex: 1, alignItems: 'center', padding: 13, backgroundColor: '#F1F5F9', borderRadius: 12 },
  cancelText: { color: '#475569', fontWeight: '700' },
  submit: { flex: 1, alignItems: 'center', padding: 13, backgroundColor: '#3B82F6', borderRadius: 12 },
  submitText: { color: '#FFFFFF', fontWeight: '700' },
});
