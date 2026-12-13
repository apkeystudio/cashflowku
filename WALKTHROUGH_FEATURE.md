# Cashflowku - Fitur Walkthrough

## Fitur Baru (Desember 2026)

### Label transaksi dan ekspor CSV
- Tambahkan label bebas saat mencatat transaksi; gunakan label untuk menyaring riwayat dan rekap.
- Dari Rekap atau Pengaturan, pilih periode dan jenis transaksi, lalu bagikan CSV. Ekspor dibatasi 50.000 transaksi per file dan melindungi kolom dari formula spreadsheet.

### Tag otomatis kategori
- Saat mengetik catatan/merchant, aplikasi menyarankan kategori (mis. Indomaret/Alfamart/Tokopedia → Belanja, Netflix/CGV → Hiburan, grabfood → Makanan).
- Saran hanya muncul sebagai chip; kategori baru berubah setelah ditekan, jadi pengguna tetap mengonfirmasi.

### Pencarian dan filter transaksi
- Riwayat transaksi mendukung kata kunci, jenis, kategori, label, preset tanggal (bulan ini/30 hari/7 hari), rentang tanggal kustom, nominal minimum/maksimum, dan pengurutan.
- Gunakan **Reset semua filter** untuk kembali ke daftar penuh.

### Insight bulanan
- Cashflow dan Rekap menampilkan ringkasan singkat perbandingan dengan bulan lalu, termasuk kategori pengeluaran terbesar.

### Perbandingan investasi
- Portofolio menampilkan total nilai, estimasi untung/rugi, dan return (%) terhadap modal awal.
- Kartu **Alokasi Aset** menampilkan donut chart proporsi tiap jenis aset (saham, reksadana, emas, dll.) berdasarkan nilai pasar saat ini.
- Setiap aset dapat diubah harga pasarnya, dijual sebagian/seluruhnya, atau dihapus dari portofolio (riwayat transaksi tetap tersimpan).

### Hapus hutang, piutang, dan kategori
- Hutang/piutang yang belum memiliki pembayaran dapat dihapus dari daftar; yang sudah dibayar atau berasal dari split bill harus diselesaikan lewat transaksi terkait.
- Menghapus kategori juga menghapus anggaran kategori tersebut; transaksi lama dan template berulang tetap menyimpan nama kategori sebagai riwayat.

### Peringatan anggaran
- Atur anggaran kategori. Peringatan lokal dikirim ketika pengeluaran kategori menyentuh 80% dan 100%.
- Peringatan dapat diaktifkan/nonaktifkan dari Pengaturan dan memerlukan izin notifikasi perangkat. Status ambang dicatat agar tidak berulang.

### Transaksi berulang
- Buat pemasukan/pengeluaran harian, mingguan, atau bulanan, dengan tanggal mulai/selesai serta jeda/aktifkan template.
- Transaksi yang sudah jatuh tempo dibuat ketika aplikasi dibuka atau kembali aktif. Fitur ini bukan background scheduler; aplikasi harus berjalan untuk memproses jadwal. Baris yang terbentuk diberi tanda **Otomatis**.

### Split bill
- Pada formulir pengeluaran baru, aktifkan Bagi tagihan, masukkan nominal teman (atau gunakan Bagi rata), dan jatuh tempo opsional.
- Setiap bagian teman menjadi piutang. Transaksi split yang piutangnya sudah dibayar tidak dapat dihapus; nominal, tanggal, dan jenisnya tidak dapat diedit saat piutang masih terhubung.

### Perkiraan saldo akhir bulan
- Home dan Rekap menampilkan saldo tercatat ditambah transaksi rutin serta piutang jatuh tempo, dikurangi pengeluaran rutin dan hutang jatuh tempo.
- Ini perkiraan berdasarkan jadwal yang tersimpan, bukan saldo aktual atau data pasar.

### Cara menguji
1. Tambahkan transaksi berlabel lalu cari berdasarkan label dan coba ekspor CSV.
2. Set anggaran kategori, lalu tambahkan pengeluaran hingga melewati 80%/100% (izin notifikasi harus diberikan).
3. Buat template rutin dengan tanggal 31; buka/kembali ke aplikasi dan periksa hanya satu transaksi otomatis tercatat.
4. Tambahkan pengeluaran split, lunasi sebagian piutang, lalu pastikan perlindungan edit/hapus aktif.
5. Buat transaksi rutin dan jatuh tempo hutang/piutang pada bulan berjalan; bandingkan rincian dengan perkiraan di Home/Rekap.
6. Ketik "Indomaret" atau "Netflix" pada catatan transaksi baru dan periksa chip saran kategori.
7. Buka Riwayat Transaksi, coba filter kategori, tanggal, dan nominal; lalu reset filter.
8. Buka Portofolio Investasi dan periksa donut alokasi serta return % terhadap modal.

## Fitur Baru: Onboarding Walkthrough

Aplikasi sekarang memiliki fitur walkthrough yang akan ditampilkan saat pertama kali user menginstall dan membuka aplikasi.

### Alur Navigasi

1. **Entry Point** (`app/index.tsx`)
   - Mengecek status onboarding dari AsyncStorage
   - Redirect ke `/onboarding` jika belum selesai
   - Redirect ke `/home` jika sudah selesai

2. **Onboarding Screen** (`app/onboarding.tsx`)
   - Ditampilkan saat pertama kali membuka aplikasi
   - Terdiri dari 3 slide:
     - 👣 Mulai Jejakmu
     - 🚩 Intip Masa Depan
     - 📍 Pahami Masa Lalu
   - User bisa skip atau melanjutkan ke slide berikutnya
   - Setelah selesai, navigasi ke Home Screen

3. **Home Screen** (`app/home.tsx`)
   - Menampilkan timeline finansial per tahun (2024, 2025, 2026)
   - User bisa memilih tahun untuk melihat daftar bulan
   - Ketika memilih bulan, navigasi ke Cashflow Detail

4. **Cashflow Detail Screen** (`app/cashflow.tsx`)
   - Menampilkan detail cashflow untuk bulan yang dipilih
   - Menampilkan balance card, analisis pengeluaran, dan daftar transaksi
   - Tombol back untuk kembali ke Home Screen

### Cara Kerja

- Menggunakan `AsyncStorage` untuk menyimpan status apakah user sudah menyelesaikan onboarding
- Entry point (`app/index.tsx`) mengecek status onboarding saat aplikasi dibuka
- Jika belum selesai onboarding, user diarahkan ke `/onboarding`
- Jika sudah selesai, user diarahkan ke `/home`

### Penyimpanan Data Offline

- Data kategori, transaksi, anggaran, tabungan, investasi, hutang/piutang, dan daftar belanja disimpan di database SQLite lokal (`cashflowku.db`).
- Aplikasi tidak memerlukan akun, server API, atau koneksi internet untuk membaca dan mencatat data.
- `AsyncStorage` hanya digunakan untuk menyimpan status walkthrough.
- Gunakan menu **Backup Database** dan **Import Database** di Pengaturan untuk memindahkan atau memulihkan data.

### Cara Testing

1. **Pertama kali buka aplikasi:**
   - Akan muncul onboarding screen
   - Swipe atau klik tombol → untuk lanjut
   - Klik "Lewati" untuk skip
   - Setelah selesai, akan masuk ke Home screen

2. **Buka aplikasi kedua kali:**
   - Langsung masuk ke Home screen (skip onboarding)

3. **Reset Onboarding (untuk testing ulang):**
   
   **Opsi 1: Menggunakan komponen helper**
   ```tsx
   import ResetOnboardingButton from '@/components/ResetOnboardingButton';
   
   // Tambahkan di screen manapun untuk testing
   <ResetOnboardingButton />
   ```

   **Opsi 2: Manual via console**
   ```javascript
   import AsyncStorage from '@react-native-async-storage/async-storage';
   
   // Jalankan di console atau buat tombol
   await AsyncStorage.removeItem('hasCompletedOnboarding');
   // Lalu reload app dengan menekan 'r' di Expo terminal
   ```

   **Opsi 3: Clear app data**
   - Android: Settings → Apps → Expo Go → Clear Data
   - iOS: Hapus dan install ulang Expo Go

### Struktur File

```
app/
├── index.tsx              # Entry point - cek onboarding status
├── onboarding.tsx         # Onboarding walkthrough (3 slides)
├── home.tsx              # Home screen - timeline finansial
├── cashflow.tsx          # Cashflow detail screen
├── _layout.tsx           # Root layout
├── (tabs)/               # Tab navigation (existing)
│   ├── index.tsx
│   └── explore.tsx
└── modal.tsx

components/
└── ResetOnboardingButton.tsx  # Helper untuk reset onboarding (dev only)
```

### Dependencies Baru

- `@react-native-async-storage/async-storage` - untuk menyimpan status onboarding

### Troubleshooting

**Q: Aplikasi masih membuka dari (tabs)?**
A: Pastikan sudah restart server dengan `Ctrl+C` lalu `npx expo start` lagi, atau tekan `r` di terminal Expo untuk reload.

**Q: Onboarding tidak muncul lagi setelah selesai?**
A: Ini behavior yang benar! Gunakan reset onboarding helper untuk testing ulang.

**Q: Aplikasi crash atau blank screen?**
A: 
1. Pastikan semua dependencies sudah terinstall: `npm install`
2. Clear cache: `npx expo start -c`
3. Restart bundler

### Design Reference

Design mengikuti file-file di folder `design/`:
- `design/onboarding.tsx` - Design onboarding walkthrough
- `design/home.tsx` - Design home screen
- `design/cashflow.tsx` - Design cashflow detail

