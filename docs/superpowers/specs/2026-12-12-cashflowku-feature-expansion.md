# Spesifikasi 6 Fitur Baru Cashflowku

**Tanggal:** 12 Desember 2026
**Status:** Siap direview sebelum implementasi
**Ruang lingkup:** label transaksi, export CSV, peringatan anggaran, transaksi berulang, split bill, proyeksi saldo akhir bulan.

---

## 1. Tujuan

Menambah enam fitur yang membuat pencatatan keuangan lebih cepat dan lebih sadar konteks, tanpa mengubah arsitektur lokal-only yang sudah ada:

1. **Label transaksi** — tracking pengeluaran per event/proyek di luar kategori.
2. **Export CSV** — data bisa dibuka di Excel/Google Sheets dan dijadikan backup ringan.
3. **Peringatan anggaran** — notifikasi saat pemakaian kategori mencapai 80% dan 100%.
4. **Transaksi berulang** — gaji, cicilan, langganan tercatat otomatis.
5. **Split bill** — tagihan bersama otomatis menjadi piutang per teman.
6. **Proyeksi saldo akhir bulan** — estimasi berbasis data yang sudah ada.

## 2. Non-goals

- Tidak menambah login, cloud sync, API, atau layanan pihak ketiga.
- Tidak menambah background service/job scheduler native. Transaksi berulang diproses saat aplikasi dibuka atau kembali ke foreground.
- Tidak mengubah alur backup/import database yang sudah ada.
- Tidak mengubah desain besar Home, Cashflow, atau Rekap; semua penambahan bersifat aditif.
- Tidak menghapus data lama, kategori, atau transaksi yang sudah tercatat.

## 3. Prinsip Keamanan (WAJIB untuk semua fitur)

| Prinsip | Aturan |
|---|---|
| **Additive schema** | Migrasi hanya `ALTER TABLE ... ADD COLUMN` dan `CREATE TABLE/INDEX`. Dilarang `DROP TABLE`, `DROP COLUMN`, `DELETE` massal, atau menulis ulang tabel lama. |
| **Atomic** | Operasi yang menyentuh lebih dari satu tabel dibungkus `withTransactionAsync`. Gagal di tengah = rollback penuh. |
| **Idempotent** | Migrasi dicek dengan `PRAGMA table_info` dan `PRAGMA user_version`. Generate transaksi berulang dilindungi unique index. Peringatan anggaran dilindungi unique constraint. |
| **Backup dulu** | Sebelum database v1 dibuka untuk migrasi v2, file database disalin sekali ke `cashflowku.pre-v2.db`. Kegagalan backup tidak boleh menghalangi aplikasi, tetapi dicatat. |
| **Parameterized SQL** | Semua nilai dari user masuk lewat `?`; tidak ada string interpolation SQL. Nama tabel/kolom hanya konstanta internal. |
| **Validasi input** | Nominal harus finite, > 0, dan ≤ 1.000.000.000.000. Teks dibatasi panjangnya. Tanggal harus `YYYY-MM-DD` valid. |
| **Notifikasi terisolasi** | Dilarang memakai `cancelAllScheduledNotificationsAsync()` untuk toggle fitur. Pembatalan hanya berdasarkan `content.data.kind` dan/atau `entityId`. |
| **Side effect tidak memblokir** | Gagal mengirim notifikasi tidak boleh membatalkan penyimpanan transaksi/anggaran. |
| **Tanpa kebocoran data** | Tidak mencatat nominal, nama orang, atau isi catatan ke console/log. File CSV hanya dibuat setelah user menekan tombol export. |
| **Konfirmasi destruktif** | Hapus template berulang, batalkan split, dan hapus transaksi split selalu lewat konfirmasi. Operasi ditolak jika sudah ada pembayaran. |

## 4. Fondasi Bersama

### 4.1 Migrasi Database v1 → v2

`database/service.ts` saat ini selalu menulis `PRAGMA user_version = 1` setiap kali database dibuka. Ini harus diperbaiki: baca versi terlebih dahulu, jalankan migrasi, lalu tulis versi baru hanya jika seluruh migrasi sukses.

**Versi baru:** `SCHEMA_VERSION = 2`.

**Perubahan schema v2:**

| Tabel | Perubahan | Catatan |
|---|---|---|
| `transactions` | `label TEXT NOT NULL DEFAULT ''` | Label bebas, maksimal 40 karakter. Baris lama otomatis `''`. |
| `transactions` | `recurringId INTEGER` | NULL untuk transaksi manual. Tanpa FK agar riwayat tetap ada saat template dihapus. |
| `transactions` | `periodKey TEXT` | Tanggal occurrence `YYYY-MM-DD`; dipakai unique index. |
| `transactions` | unique index `(recurringId, periodKey) WHERE recurringId IS NOT NULL` | Mencegah duplikat generate. |
| `financing` | `sourceTransactionId INTEGER` | Menandai piutang hasil split bill. Tanpa FK; integritas dijaga service. |
| `recurring_transactions` | tabel baru | Lihat definisi di bawah. |
| `budget_alerts` | tabel baru | Dedupe notifikasi 80/100. Unique `(categoryId, month, year, threshold)`. |

**Definisi `recurring_transactions`:**

```sql
CREATE TABLE IF NOT EXISTS recurring_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
    amount REAL NOT NULL CHECK(amount > 0),
    categoryId INTEGER NOT NULL,
    categoryName TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    label TEXT NOT NULL DEFAULT '',
    frequency TEXT NOT NULL CHECK(frequency IN ('daily', 'weekly', 'monthly')),
    startDate TEXT NOT NULL,
    endDate TEXT,
    nextDueDate TEXT NOT NULL,
    anchorDay INTEGER NOT NULL,
    lastGeneratedDate TEXT,
    isActive INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE RESTRICT
);
```

**Definisi `budget_alerts`:**

```sql
CREATE TABLE IF NOT EXISTS budget_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    categoryId INTEGER NOT NULL,
    categoryName TEXT NOT NULL,
    month INTEGER NOT NULL,
    year INTEGER NOT NULL,
    threshold INTEGER NOT NULL CHECK(threshold IN (80, 100)),
    notifiedAt TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(categoryId, month, year, threshold)
);
```

**Urutan migrasi:**

1. Baca `PRAGMA user_version`.
2. Jika `< 2`, mulai `withTransactionAsync`.
3. Untuk setiap kolom baru, cek `PRAGMA table_info(<tabel>)`; hanya jalankan `ALTER TABLE` jika kolom belum ada.
4. `CREATE TABLE IF NOT EXISTS` dan `CREATE UNIQUE INDEX IF NOT EXISTS`.
5. Set `PRAGMA user_version = 2` di dalam transaksi yang sama.
6. Jika ada error, transaksi rollback; versi tetap 1; provider menampilkan layar blokir `Database tidak dapat dibuka` dengan tombol `Coba lagi` dan instruksi restart. **Jangan** menyediakan tombol reset/hapus database. File backup `cashflowku.pre-v2.db` tetap ada untuk pemulihan manual.

**Fresh install:** `user_version` awal 0 → migrasi v2 berjalan → semua tabel baru tersedia.
**Upgrade:** `user_version` 1 → migrasi v2 berjalan → data lama tidak berubah.
**Sudah v2:** migrasi dilewati.

### 4.2 Backup Otomatis Sebelum Migrasi

- File: `database/backup.ts` → `backupDatabaseBeforeV2Migration(): Promise<void>`.
- Dipanggil di dalam `DatabaseService.getDatabase()` **sebelum** `databaseFactory()` membuka koneksi, sehingga tidak ada proses lain yang sudah membuka database.
- Lokasi sumber: `FileSystem.documentDirectory + 'SQLite/cashflowku.db'` (sama dengan backup manual yang sudah ada).
- Lokasi salinan: `FileSystem.documentDirectory + 'SQLite/cashflowku.pre-v2.db'`.
- Flag idempotensi di AsyncStorage: `cashflowku.db.preMigrationBackup.v2`.
- Jika file sumber belum ada (fresh install), cukup set flag.
- **Jangan pernah menimpa `cashflowku.pre-v2.db` yang sudah ada.** Jika file tujuan sudah ada, set flag dan selesai. Ini mencegah backup v1 yang baik tertimpa database v2 pada peluncuran berikutnya.
- Salin file utama ke `cashflowku.pre-v2.db.tmp`, lalu rename/move ke `cashflowku.pre-v2.db`; set flag segera setelah move berhasil. Dengan begitu, copy yang gagal di tengah tidak meninggalkan file final parsial.
- Salin juga `cashflowku.db-wal` dan `cashflowku.db-shm` ke nama `cashflowku.pre-v2.db-wal`/`-shm` **jika ada**, agar backup tetap lengkap bila SQLite memakai WAL. Copy sidecar bersifat best-effort: jika gagal, log dan tetap pertahankan flag (file utama sudah aman dan tidak boleh ditimpa).
- Jika copy utama gagal, jangan set flag, hapus `.tmp`, log pesan umum, dan lanjut membuka database. Jangan pernah crash hanya karena backup gagal.
- File backup tidak dihapus otomatis.

### 4.3 Keamanan Notifikasi

Masalah saat ini: `scheduleDailyReminder()` di `app/pengaturan.tsx` memanggil `cancelAllScheduledNotificationsAsync()`, sehingga reminder hutang/piutang ikut terhapus.

**Solusi:** setiap notifikasi membawa `content.data`:

| Jenis | `data` | Kapan dibatalkan |
|---|---|---|
| Reminder harian | `{ kind: 'daily-reminder' }` | Saat toggle dimatikan |
| Jatuh tempo | `{ kind: 'due-date', financingId, daysBefore }` | Saat hutang/piutang lunas, atau saat due date dijadwalkan ulang |
| Anggaran | `{ kind: 'budget-alert', categoryId, threshold }` | Tidak perlu; one-shot |

**API baru di `utils/notifications.ts`:**

```ts
export type NotificationKind = 'daily-reminder' | 'due-date' | 'budget-alert';

export function selectNotificationIds(
  scheduled: Array<{
    identifier: string;
    content?: { data?: Record<string, unknown> | null } | null;
  }>,
  kind: NotificationKind,
  entityId?: number,
): string[];

export function scheduleDailyReminder(): Promise<string | null>;
export function cancelNotificationsByKind(kind: NotificationKind): Promise<void>;
export function scheduleDueDateReminder(args: {
  financingId: number;
  title: string;
  body: string; // boleh memakai placeholder {when}
  dueDate: string | Date;
  daysBefore?: number[]; // default [3, 1]
}): Promise<string[]>;
export function cancelDueDateReminder(financingId: number): Promise<void>;
export function notifyBudgetAlert(plan: BudgetAlertPlan): Promise<void>;
```

**Input jatuh tempo wajib tersedia:** form tambah hutang dan piutang harus punya field `Jatuh Tempo (Opsional)` dengan `DateTimePicker` (pola `app/add_new.tsx`). Saat ini `dueDate` hanya ada di state tanpa input, sehingga reminder H-3/H-1 tidak pernah bisa dijadwalkan untuk hutang/piutang manual. Simpan sebagai `YYYY-MM-DD` lokal dan validasi `dueDate >= startDate` jika diisi.

Aturan:
- `scheduleDueDateReminder` menjadwalkan H-3 dan H-1 pukul 09:00 lokal. Jadwal yang sudah lewat dilewati.
- Placeholder `{when}` diganti `besok` untuk H-1 dan `<N> hari lagi` untuk H-3, sehingga teks tidak salah menyebut "besok" pada H-3.
- Sebelum menjadwalkan ulang, panggil `cancelDueDateReminder(financingId)` agar tidak ada duplikat.
- `scheduleDailyReminder` membatalkan hanya `kind: 'daily-reminder'`, lalu menjadwalkan ulang.
- **Kompatibilitas notifikasi lama:** reminder harian yang dijadwalkan versi sebelumnya tidak punya `content.data.kind`. Saat membatalkan atau menjadwalkan ulang reminder harian, batalkan juga notifikasi tanpa `kind` yang trigger-nya bertipe `daily`. Tanpa ini, notifikasi harian lama akan terus berulang meskipun toggle sudah dimatikan. Notifikasi due-date lama tidak perlu ditangani khusus karena field input jatuh tempo sebelumnya tidak ada, sehingga reminder itu tidak pernah terjadwal.
- Semua fungsi menangkap error dan tidak melempar ke UI (kecuali user meminta izin).
- Notifikasi lokal tidak dijamin tampil di Expo Go; verifikasi di development build/physical device.

### 4.4 Batas Input

| Field | Aturan |
|---|---|
| Nominal | Integer rupiah (hasil `parseRupiahInput`), > 0, ≤ 1.000.000.000.000, finite. |
| Label | Trim, collapse spasi, buang karakter kontrol, maksimal 40 karakter. Kosong diperbolehkan. |
| Catatan | Maksimal 500 karakter (berlaku untuk fitur baru; data lama tidak dipotong). |
| Nama teman (split) | Trim, collapse spasi, maksimal 50 karakter, tidak boleh kosong, unik case-insensitive dalam satu split. |
| Jumlah peserta split | 1–20 teman. |
| Tanggal | Format `YYYY-MM-DD`, valid menurut kalender. |
| Frekuensi berulang | `daily`, `weekly`, `monthly`. |
| Jumlah catch-up berulang | Maksimal 100 occurrence per template per proses; sisa diproses pada proses berikutnya. |

### 4.5 Kompatibilitas

- Semua method lama di `DatabaseService` dan hooks tetap ada dengan signature yang sama, kecuali penambahan parameter opsional.
- `addTransaction`, `addInvestment`, `sellInvestment`, `recordFinancingPayment`, `finalizeShoppingList`, dan `addFinancing` yang tidak mengirim `label`/`recurringId` tetap valid karena kolom baru punya DEFAULT/NULL.
- Import database v1 setelah aplikasi memakai v2 tetap aman: migrasi berjalan saat database dibuka berikutnya.
- Import database v2 ke aplikasi lama tidak didukung (user tidak diarahkan downgrade).

---

## 5. Fitur 1 — Label Transaksi

### 5.1 UI

**`app/add_new.tsx`**
- Tambah field `Label (opsional)` di bawah field Catatan.
- Placeholder: `cth: trip Bali, acara nikahan`.
- Helper text: `Dipakai untuk tracking pengeluaran per event. Maksimal 40 karakter.`
- Counter karakter `0/40` di kanan bawah field.
- Saran label: jika sudah ada label sebelumnya, tampilkan maksimal 5 chip label di bawah input; tap = isi field.
- Saat edit, label terisi dari `editLabel`.

**`app/transaksi.tsx`**
- Di setiap baris transaksi, tampilkan chip kecil `🏷️ <label>` di bawah kategori jika label tidak kosong.
- Di panel filter, tambah bagian `Label` berisi chip horizontal: `Semua label` + maksimal 10 label yang pernah dipakai (berdasarkan jumlah transaksi).
- Tap chip memfilter daftar. Filter label bersifat exact, case-insensitive.
- Kotak pencarian juga mencari label (placeholder diperbarui: `Cari transaksi, catatan, label, kategori...`).

**`app/cashflow.tsx`**
- Tampilkan chip label kecil pada baris transaksi (opsional, hanya jika tidak mengganggu layout).

**`app/rekap.tsx`**
- Tambah card `🏷️ Pengeluaran per Label` untuk bulan terpilih.
- Tampilkan maksimal 10 label pengeluaran, nominal, dan persentase dari total pengeluaran berlabel.
- Jika tidak ada label, card tidak ditampilkan.

### 5.2 Alur Data

1. User mengisi label → `normalizeLabel()` saat save.
2. `addTransaction`/`updateTransaction` menyimpan `label`. Pada `updateTransaction`, `label === undefined` berarti **pertahankan label lama**; string kosong berarti hapus label. Ini menjaga kompatibilitas pemanggil lama.
3. `getTransactions` mengembalikan `label`; pencarian menambahkan `OR label LIKE ?`.
4. Filter label memakai `LOWER(label) = LOWER(?)`.
5. `getTransactionLabels()` mengembalikan `{ label, count, total }` untuk saran/filter.
6. `getLabelSpending(month, year)` mengembalikan total pengeluaran per label untuk Rekap.
7. Edit transaksi membawa `editLabel` lewat `buildTransactionEditParams`.

### 5.3 Validasi & Edge Cases

- Label kosong diperbolehkan; tidak menampilkan chip.
- Label hanya spasi → dianggap kosong.
- Label > 40 karakter → dipotong, bukan error.
- Label dengan huruf besar/kecil berbeda digabung saat filter dan rekap (`LOWER`).
- Baris lama (NULL/''): aman, tidak crash.
- Label tidak boleh dipakai untuk menyimpan data sensitif; tetap lokal.

### 5.4 Kriteria Penerimaan

- Buat transaksi dengan label → label muncul di daftar dan bisa difilter setelah restart.
- Edit transaksi mengubah label dengan benar.
- Rekap menampilkan total per label.
- Pencarian menemukan transaksi berdasarkan label.
- Export CSV memuat kolom Label.

---

## 6. Fitur 2 — Export CSV

### 6.1 UI

**`app/rekap.tsx`**
- Tombol share di header membuka `components/ExportCsvModal.tsx`.
- Modal berisi:
  - Periode: `Bulan yang dipilih`, `Tahun <selectedYear>`, `Semua data`.
  - Jenis: `Semua`, `Pemasukan`, `Pengeluaran`.
  - Ringkasan jumlah transaksi yang akan diexport (dihitung saat modal dibuka/pilihan berubah).
  - Tombol `Export CSV` dengan loading state.
- Setelah sukses: alert `Berhasil`, `N transaksi diexport. Pilih aplikasi untuk membuka/menyimpan file.` — share sheet sudah terbuka.

**`app/pengaturan.tsx`**
- Tambah item `Export Transaksi (CSV)` di section `Data & Keamanan`.
- Konfirmasi: `Export semua transaksi ke file CSV? File akan dibagikan lewat aplikasi pilihan Anda.`
- Setelah sukses, alert jumlah transaksi.

### 6.2 Alur Data

1. Query memakai `db.getTransactions({ startDate, endDate, type, sortBy: 'date_asc' })` dengan rentang **inklusif**. Untuk periode bulan, `startDate = YYYY-MM-01` dan `endDate = YYYY-MM-<hari terakhir bulan itu>`; untuk periode tahun, `startDate = YYYY-01-01`, `endDate = YYYY-12-31`; untuk `Semua data`, kedua filter dihilangkan.
   - Ubah filter `endDate` di `getTransactions` menjadi `date < addDaysToDateString(endDate, 1)`. Ini mempertahankan arti inklusif tetapi tetap memasukkan baris lama yang tanggalnya berupa ISO timestamp pada hari terakhir (mis. transaksi buatan `addFinancing`). Jangan memakai `date <= endDate` untuk data lama itu.
   - Saat menulis CSV, normalisasi `date` menjadi 10 karakter pertama (`YYYY-MM-DD`).
2. `utils/csv.ts` → `transactionsToCsv(rows)`:
   - Header: `Tanggal,Jenis,Kategori,Label,Catatan,Nominal,ID`
   - `Jenis`: `Pemasukan` / `Pengeluaran`
   - `Nominal`: angka mentah tanpa pemisah ribuan (agar Excel membaca sebagai angka).
   - Escape: field yang mengandung `,`, `"`, `\n`, `\r` dibungkus kutip ganda; kutip internal digandakan.
   - Formula guard: field yang diawali `=`, `+`, `-`, `@`, tab, atau CR (setelah spasi awal) diberi prefix `'`.
3. `utils/csvExport.ts` → `exportTransactionsCsv(filters)`:
   - Tolak jika 0 baris: `Tidak ada transaksi pada periode ini.`
   - Tolak jika > 50.000 baris: `Terlalu banyak transaksi. Pilih periode yang lebih pendek.`
   - Tulis ke `FileSystem.cacheDirectory + 'cashflowku-export.csv'` dengan encoding UTF-8 dan BOM `\uFEFF`.
   - Share lewat `expo-sharing` (`mimeType: 'text/csv'`, UTI `public.comma-separated-values-text`).
   - Jika sharing tidak tersedia: `Fitur berbagi file tidak tersedia di perangkat ini.`
4. File ditulis ulang setiap export (nama tetap) agar cache tidak menumpuk.
5. Tidak ada upload/network.

### 6.3 Validasi & Edge Cases

- Catatan berisi koma, kutip, newline, emoji → tetap utuh dan valid.
- Catatan berisi `=HYPERLINK("http://...")` → menjadi `'=HYPERLINK(...)`; tidak dieksekusi Excel.
- Tidak ada transaksi → tidak membuat file.
- User membatalkan share sheet → bukan error aplikasi.
- Nama file tetap aman (tanpa karakter user).
- Web: fitur bisa menampilkan error `Export hanya tersedia di iOS/Android` jika `cacheDirectory`/Sharing tidak tersedia.

### 6.4 Kriteria Penerimaan

- Export bulan terpilih menghasilkan jumlah baris = jumlah transaksi di bulan itu.
- File terbuka di Excel/Google Sheets dengan kolom rapi dan nominal terbaca sebagai angka.
- Formula injection tidak aktif.
- Tidak ada permission tambahan dan tidak ada network request.

---

## 7. Fitur 3 — Peringatan Anggaran 80% / 100%

### 7.1 UI

**`app/pengaturan.tsx`**
- Tambah toggle `Peringatan Anggaran` di section `Umum`, di bawah Reminder Harian.
- Default: aktif.
- Helper text: `Kirim notifikasi saat pemakaian anggaran kategori mencapai 80% dan 100%.`
- Jika izin notifikasi belum diberikan, tampilkan helper: `Aktifkan izin notifikasi di pengaturan HP agar peringatan muncul.`

**`app/anggaran.tsx`**
- Progress bar yang sudah ada tetap dipakai (hijau < 80%, kuning ≥ 80%, merah > 100%).
- Tambah caption kecil di bawah daftar: `Notifikasi otomatis dikirim saat pemakaian mencapai 80% dan 100%.`
- Tidak perlu badge tambahan.

### 7.2 Alur Data

1. Setelah penyimpanan transaksi pengeluaran sukses — baik lewat `addTransaction`, `updateTransaction`, `addTransactionWithSplits`, maupun generate transaksi berulang — sistem memanggil pemeriksaan anggaran.
   - **Ruang lingkup v1:** hanya empat jalur di atas. Transaksi pengeluaran otomatis dari modul belanja (`finalizeShoppingList`), investasi, dan pembiayaan belum memicu alert; ini batasan yang disengaja dan bisa ditambahkan nanti tanpa perubahan schema.
2. `db.checkBudgetThresholds({ categoryId, categoryName, amount, date, type })`:
   - Parse bulan/tahun dari `date` transaksi, bukan dari tanggal hari ini.
   - Cari budget `categoryId` + bulan + tahun (fallback `categoryName`).
   - Hitung `spent` = SUM expense dengan `categoryName` yang sama pada bulan tersebut (query yang sama dengan `getBudgets`, agar angka notifikasi sama dengan progress bar).
   - `percent = spent / budgetAmount * 100`.
   - Threshold yang tercapai: `80` jika `percent >= 80`, `100` jika `percent >= 100`.
   - Untuk setiap threshold, `INSERT OR IGNORE INTO budget_alerts`.
   - Jika ada baris baru, kembalikan rencana notifikasi dengan threshold tertinggi yang baru.
3. `utils/budgetAlerts.ts` mengecek toggle AsyncStorage (`budgetAlertsEnabled`, default true) **dan** izin notifikasi (`getPermissionsAsync`).
4. Jika toggle aktif dan izin diberikan, `checkBudgetThresholds` dijalankan lalu `notifyBudgetAlert(plan)` mengirim notifikasi lokal segera (`trigger: null`).
5. Jika toggle off atau izin ditolak, pemeriksaan dilewati sepenuhnya (tidak ada baris `budget_alerts` yang dicatat). Dengan begitu, setelah izin diberikan, threshold yang belum pernah dikirim masih bisa dikirim.
6. Gagal notifikasi diabaikan; transaksi tetap tersimpan.

**Tipe rencana:**

```ts
interface BudgetAlertPlan {
  categoryId: number;
  categoryName: string;
  month: number;
  year: number;
  budgetAmount: number;
  spent: number;
  threshold: 80 | 100;
  percent: number;
  remaining: number;
}
```

**Isi notifikasi:**
- 80%: `Anggaran Makanan hampir habis` / `Sudah terpakai 84% (Rp840.000 dari Rp1.000.000). Sisa Rp160.000.`
- 100%: `Anggaran Makanan habis` / `Sudah terpakai 105% (Rp1.050.000 dari Rp1.000.000).`

### 7.3 Validasi & Edge Cases

- Hanya transaksi `expense`.
- Tidak ada budget untuk kategori/bulan itu → tidak ada notifikasi.
- Satu transaksi melompat dari 70% ke 105%: kedua threshold dicatat, tetapi hanya notifikasi 100% yang dikirim. Ini mencegah notifikasi 80% muncul belakangan.
- Threshold yang sudah pernah dikirim tidak dikirim lagi bulan itu, termasuk setelah restart.
- Transaksi backdate memakai bulan transaksi.
- Edit transaksi dari kategori A ke B: hanya B yang dicek; notifikasi B tetap deduped.
- Toggle off → tidak ada notifikasi, tetapi baris `budget_alerts` tetap dicatat? **Tidak.** Jika toggle off, jangan catat alert agar saat toggle on kembali, threshold yang belum pernah dikirim masih bisa dikirim. Implementasi: cek toggle sebelum `checkBudgetThresholds`, atau kirim flag `recordOnly`. Spesifikasi memilih: cek toggle dulu; jika off, skip seluruh pengecekan.
- Izin notifikasi ditolak → skip seluruh pengecekan (jangan catat `budget_alerts`), tanpa error ke user. Jika izin diberikan kemudian, threshold yang belum pernah dikirim masih bisa dikirim pada transaksi berikutnya.
- Toggle off atau izin ditolak tidak boleh membuat penyimpanan transaksi gagal.

### 7.4 Kriteria Penerimaan

- Anggaran 1.000.000; transaksi hingga 850.000 → satu notifikasi 80%.
- Transaksi berikutnya hingga 1.050.000 → satu notifikasi 100%.
- Buka/tutup aplikasi berkali-kali → tidak ada notifikasi ulang.
- Bulan berikutnya → alert baru.
- Toggle off → tidak ada notifikasi.

---

## 8. Fitur 4 — Transaksi Berulang

### 8.1 UI

**Entry point:**
- `app/cashflow.tsx`: tambah menu `Rutin` (icon `Repeat`) di grid Menu Utama.
- `app/pengaturan.tsx`: tambah item `Transaksi Berulang` di section `Umum`.

**`app/transaksi_berulang.tsx` (baru):**
- Header: back, judul `Transaksi Berulang`, tombol `+`.
- Ringkasan: jumlah template aktif, total pemasukan rutin per bulan (estimasi), total pengeluaran rutin per bulan (estimasi).
  - Estimasi per bulan: `daily × 30`, `weekly × 4`, `monthly × 1`. Beri label `estimasi`.
- Daftar kartu template:
  - Emoji kategori + nama (note atau categoryName).
  - `Pemasukan`/`Pengeluaran`, nominal.
  - Jadwal: `Setiap hari`, `Setiap minggu`, `Setiap bulan • tgl 5`.
  - `Berikutnya: 5 Jan 2027`.
  - Badge `Aktif`/`Jeda`.
  - Switch aktif/jeda.
  - Tap kartu = edit; icon trash = hapus dengan konfirmasi.
- Empty state: `Belum ada transaksi berulang. Buat template untuk gaji, cicilan, atau langganan.`
- Form modal (pola seperti `app/anggaran.tsx`):
  - Toggle jenis: Pemasukan / Pengeluaran.
  - Nominal (format rupiah).
  - Kategori (dropdown/chips sesuai jenis).
  - Catatan, Label.
  - Frekuensi: Harian / Mingguan / Bulanan.
  - Tanggal mulai (date picker yang sudah dipakai).
  - Tanggal selesai (opsional).
  - Toggle `Aktif`.
  - Helper text: `Transaksi otomatis dibuat saat aplikasi dibuka atau kembali aktif.` Ini menghindari kesan bug saat template baru dibuat dengan tanggal mulai hari ini.
  - Tombol Simpan/Batal.
- Konfirmasi hapus: `Hentikan transaksi berulang ini? Transaksi yang sudah tercatat tetap disimpan.`

**Badge di daftar transaksi:**
- `app/transaksi.tsx` dan `app/cashflow.tsx`: jika `recurringId != null`, tampilkan chip `Otomatis`.
- Edit/hapus transaksi hasil generate hanya mengubah baris itu, bukan template.

### 8.2 Model & Alur Data

**Template** disimpan di `recurring_transactions` (lihat 4.1). `nextDueDate` = occurrence berikutnya yang belum digenerate. `anchorDay` = tanggal asli untuk menjaga akhir bulan.

**Generate saat aplikasi dibuka:**
- `components/RecurringTransactionProcessor.tsx` ditempatkan di dalam `DatabaseProvider` pada `app/_layout.tsx`.
- Memanggil `db.processDueRecurringTransactions()` saat database siap dan saat `AppState` berubah ke `active`.
- Module-level lock mencegah dua proses bersamaan.
- Tidak berjalan di background saat app tertutup.

**Algoritma `processDueRecurringTransactions(todayStr = today())`:**
1. Nonaktifkan template yang `endDate < nextDueDate` terlebih dahulu (sudah selesai).
2. Ambil template `isActive = 1 AND nextDueDate <= ?`.
3. Untuk setiap template, hitung occurrence dari `nextDueDate` sampai `today` dan `endDate`, maksimal 100.
4. Dalam satu transaksi DB:
   - `INSERT OR IGNORE INTO transactions (..., recurringId, periodKey)` untuk setiap occurrence.
   - `periodKey = occurrence date`.
   - `note`, `label`, `categoryId`, `categoryName`, `type`, `amount` dari template.
   - Hitung `nextDueDate` berikutnya dengan `addRecurrence`.
   - Jika `endDate` terlewati → `isActive = 0`.
   - Update `lastGeneratedDate`, `updatedAt`.
5. Unique index memastikan tidak ada duplikat meskipun proses dipanggil berkali-kali.
6. Jika 100 occurrence tercapai dan masih ada sisa, `nextDueDate` hanya maju sampai occurrence terakhir yang digenerate; proses berikutnya melanjutkan.
7. Jika toggle peringatan anggaran aktif **dan izin notifikasi diberikan**, untuk setiap kategori pengeluaran yang menghasilkan transaksi jalankan pemeriksaan anggaran (7.2) untuk **setiap bulan unik** yang tergenerate, lalu kembalikan rencana notifikasinya agar processor bisa mengirim notifikasi setelah commit. Jika toggle off atau izin ditolak, jangan panggil pemeriksaan sama sekali (agar baris `budget_alerts` tidak tercatat).
   - Generate berulang tidak boleh membanjiri notifikasi. Jika catch-up menghasilkan beberapa bulan untuk kategori yang sama, tetap catat `budget_alerts` semua bulan, tetapi **hanya kirim notifikasi untuk bulan terbaru** per kategori. Bulan lama tidak perlu notifikasi karena sudah lewat.

**Perhitungan tanggal (`utils/recurrence.ts`):**
- Semua perhitungan memakai UTC date parts agar bebas DST.
- `daily`: +1 hari.
- `weekly`: +7 hari.
- `monthly`: tahun/bulan berikutnya, hari = `min(anchorDay, jumlah hari bulan itu)`.
  - Contoh anchor 31: 31 Jan → 28 Feb → 31 Mar → 30 Apr → 31 Mei.
  - Tahun kabisat: 29 Feb valid.
- `nextOccurrenceOnOrAfter(schedule, fromDate)` dipakai saat resume/edit jadwal; menghasilkan occurrence pertama ≥ `fromDate`.
- Fungsi mengembalikan error untuk tanggal tidak valid; tidak pernah mengembalikan `NaN`/`Invalid Date`.

**Pause / resume:**
- Pause: `isActive = 0`; tidak ada generate.
- Resume: `isActive = 1`; `nextDueDate = max(nextDueDate lama, nextOccurrenceOnOrAfter(jadwal, today))`. `max` mencegah `nextDueDate` mundur ke occurrence yang sudah lewat/duplikat, sehingga occurrence selama jeda **tidak** dibanjiri ke belakang dan tidak ada transaksi ganda.
- Jika user ingin mengejar missed occurrences, biarkan aktif (bukan pause).

**Edit template:**
- Jika `startDate` atau `frequency` berubah: `anchorDay` dan `nextDueDate` dihitung ulang dari `startDate` ke occurrence pertama ≥ hari ini. Occurrence lama tidak dihapus.
- Jika hanya nominal/kategori/catatan/label berubah: `nextDueDate` tidak berubah; occurrence berikutnya memakai data baru.
- Ganti jenis (income ↔ expense) wajib mengganti kategori yang sesuai.

**Hapus template:**
- Hapus baris `recurring_transactions`.
- Transaksi yang sudah digenerate tetap ada; `recurringId` tetap tersimpan sebagai jejak (tanpa FK).
- Tidak ada penghapusan transaksi massal.

### 8.3 Validasi & Edge Cases

- Nominal > 0 dan finite.
- Kategori harus ada dan tipenya sama dengan template.
- `endDate` ≥ `startDate`.
- Tanggal mulai boleh hari ini/masa depan; jika masa lalu, occurrence yang terlewat akan digenerate saat proses pertama (maksimal 100 per run).
- App tidak dibuka 3 bulan → saat dibuka, semua occurrence yang terlewat digenerate (bertahap jika > 100).
- Template harian dengan tanggal mulai setahun lalu → 100 dulu, sisa pada foreground berikutnya.
- Dua proses bersamaan → lock + unique index.
- Timezone: tanggal disimpan `YYYY-MM-DD` lokal; tidak memakai `toISOString()` untuk tanggal (hindari geser hari).
- Edit nominal template tidak mengubah transaksi yang sudah ada.
- Hapus transaksi hasil generate tidak memicu generate ulang periode itu karena `nextDueDate` sudah maju.

### 8.4 Kriteria Penerimaan

- Template bulanan tanggal 31 Jan → transaksi 31 Jan, 28 Feb, 31 Mar (bukan 3 Mar).
- Buka app berulang kali → hanya satu transaksi per periode.
- Pause 2 bulan → resume tidak membuat transaksi mundur.
- Edit nominal → transaksi lama tetap, transaksi berikutnya memakai nominal baru.
- Hapus template → riwayat transaksi tetap ada.
- Badge `Otomatis` muncul di daftar transaksi.

---

## 9. Fitur 5 — Split Bill → Piutang Otomatis

### 9.1 UI

**`app/add_new.tsx` (khusus pengeluaran):**
- Card `Bagi Tagihan (opsional)` di bawah field Label.
- Toggle `Bagi tagihan dengan teman`.
- Jika aktif:
  - Daftar teman: setiap baris berisi `Nama` + `Nominal`.
  - Tombol `+ Tambah teman` (maksimal 20).
  - Tombol `Bagi rata` mengisi nominal otomatis.
  - Ringkasan:
    - `Total tagihan: Rp X`
    - `Ditagih ke teman: Rp Y`
    - `Bagian kamu: Rp X − Y`
    - Jika Y > X: teks merah `Melebihi total tagihan`.
  - `Jatuh tempo piutang (opsional)` dengan date picker.
  - Catatan kecil: `Piutang otomatis dibuat di menu Piutang. Pembayaran teman dicatat dari sana.`
- Split hanya bisa diaktifkan saat **membuat transaksi baru**. Saat edit transaksi tanpa split, kartu split tidak ditampilkan (mencegah satu transaksi berubah menjadi dua transaksi). Jika user ingin membagi, buat transaksi baru.
- Saat edit transaksi yang sudah punya split:
  - Tampilkan daftar piutang terkait (nama, nominal, status).
  - Field nominal, tanggal, dan jenis transaksi dinonaktifkan.
  - Tombol `Batalkan pembagian` (destruktif) hanya jika semua piutang belum dibayar.
  - Jika sudah ada pembayaran: `Pembagian tidak bisa dibatalkan karena sudah ada pembayaran.`

**`app/piutang.tsx`:**
- Piutang hasil split tampil seperti piutang biasa (nama teman sebagai creditor).
- Tambah badge `Split` jika `sourceTransactionId != null`.
- Pembayaran memakai modal yang sudah ada; saat lunas, reminder dibatalkan.

### 9.2 Perhitungan Split

- Peserta = teman (bukan user). User adalah pembayar awal.
- `splitEqually(total, peopleCount)` membagi ke **semua** orang termasuk user, dengan pembulatan integer:
  - `base = floor(total / peopleCount)`.
  - `remainder = total - base * peopleCount`.
  - `remainder` orang pertama mendapat +1.
  - Bagian user = `shares[0]`; bagian teman = `shares[1..]`.
  - Contoh: total 100.000, 3 orang → `[33.334, 33.333, 33.333]`; user 33.334; teman 66.666.
- Custom: user mengisi nominal teman; `sum(friendShares) ≤ total`; bagian user = sisa. Jika `sum > total` → tolak.
- Piutang yang dibuat = nominal per teman, bukan total.
- Transaksi pengeluaran asli tetap sebesar total (cashflow benar).
- Saat piutang dibayar, `recordFinancingPayment` mencatat pemasukan sebesar pembayaran (alur yang sudah ada).

### 9.3 Alur Data

**Service:**
```ts
export interface SplitShareInput {
  name: string;
  amount: number;
}

addTransactionWithSplits(
  data: { type; amount; categoryId; categoryName; date; note; imageUri?; label? },
  splits: SplitShareInput[],
  dueDate?: string,
): Promise<{ transactionId: number; financingIds: number[] }>;

getSplitReceivables(transactionId: number): Promise<Financing[]>;
cancelSplitReceivables(transactionId: number): Promise<number>;
```

**`addTransactionWithSplits`:**
1. Validasi transaksi + split (lihat 9.4).
2. `withTransactionAsync`:
   - Insert transaksi pengeluaran (tanpa `recurringId`).
   - Untuk setiap teman, insert `financing`:
     - `type = 'receivable'`
     - `name = 'Split: ' + (note || label || categoryName)` (dipotong aman)
     - `creditor = nama teman`
     - `totalAmount = remainingAmount = amount`
     - `paymentType = 'one_time'`, `tenor = 1`, `monthlyPayment = 0`
     - `startDate = tanggal transaksi`, `dueDate = dueDate ?? null`
     - `note = 'Split bill dari transaksi #' + transactionId`
     - `sourceTransactionId = transactionId`
   - **Tidak** insert transaksi pemasukan tambahan.
3. Return ID transaksi + ID financing.
4. Setelah commit, UI menjadwalkan reminder H-3/H-1 per piutang jika ada due date, dan menjalankan pemeriksaan anggaran (7.2) untuk transaksi pengeluaran tersebut bila toggle peringatan aktif.
5. Gagal di salah satu insert = rollback semua.

**Integritas saat edit/hapus transaksi:**
- `updateTransaction`:
  - Jika ada piutang terkait dan `amount`, `date`, atau `type` berubah → throw `Batalkan pembagian terlebih dahulu untuk mengubah nominal/tanggal/jenis.`
  - Perubahan `note`, `label`, `imageUri` diperbolehkan.
- `deleteTransaction`:
  - Ambil piutang terkait.
  - Jika ada `paidAmount > 0` → throw `Tidak bisa menghapus transaksi: sudah ada pembayaran piutang.`
  - Jika semua belum dibayar → hapus piutang terkait lalu transaksi, dalam satu DB transaction.
  - Sebelum menghapus, UI menampilkan konfirmasi khusus: `Transaksi ini memiliki piutang split yang belum dibayar. Menghapus transaksi juga menghapus piutang terkait.`
  - Setelah sukses, batalkan reminder untuk setiap piutang yang ikut terhapus.
  - Hook `deleteTransaction` mengembalikan `{ success, error?, financingIds? }`; pemanggil di `cashflow.tsx`/`calendar.tsx` menampilkan alert error jika gagal dan membatalkan reminder jika ada `financingIds`.
- `cancelSplitReceivables`:
  - Jika ada `paidAmount > 0` → throw.
  - Hapus semua financing dengan `sourceTransactionId = id`; kembalikan jumlah.
  - Tidak menghapus transaksi pengeluaran.

**Reminder:**
- Saat split dibuat dengan due date: `scheduleDueDateReminder` per financing.
- Saat piutang lunas: `cancelDueDateReminder(financingId)`.
- Saat split dibatalkan: batalkan reminder semua piutang terkait.

### 9.4 Validasi & Edge Cases

- Hanya transaksi `expense`.
- Minimal 1 teman; maksimal 20.
- Nama wajib, trim, maksimal 50, unik case-insensitive.
- Nominal teman > 0, integer, finite.
- `sum(friendShares) ≤ total`; bagian user ≥ 0.
- Total transaksi > 0.
- Jika due date diisi, `dueDate ≥ tanggal transaksi`.
- Duplikat nama → error.
- Double tap simpan → tombol disabled (`saving`).
- Pembulatan: jumlah piutang + bagian user = total persis.
- Pembayaran sebagian lalu batal split → ditolak.
- Hapus transaksi split yang sudah ada pembayaran → ditolak.
- Piutang split muncul di total piutang dan laporan keuangan (alur existing).
- Tidak ada kategori baru; memakai kategori pengeluaran transaksi asli.

### 9.5 Kriteria Penerimaan

- 100.000 dibagi 3 orang → piutang 33.333 + 33.333 = 66.666; bagian user 33.334.
- Custom 80.000 dari 100.000 → piutang 80.000; bagian user 20.000.
- Piutang muncul di menu Piutang dengan badge Split.
- Pembayaran piutang menambah pemasukan dan tidak menggandakan pengeluaran.
- Lunas → reminder hilang.
- Hapus transaksi dengan pembayaran → ditolak dengan pesan jelas.
- Batalkan split sebelum bayar → piutang hilang, transaksi tetap.

---

## 10. Fitur 6 — Proyeksi Saldo Akhir Bulan

### 10.1 UI

**`app/rekap.tsx`** (bulan berjalan/masa depan):
- Card `🔮 Perkiraan Saldo Akhir Bulan` setelah card Sisa Cashflow Bersih.
- Angka utama: `projectedBalance`, hijau jika ≥ 0, merah jika negatif.
- Rincian:
  - `Saldo tercatat s.d. akhir bulan`
  - `+ Pemasukan rutin`
  - `− Pengeluaran rutin`
  - `− Hutang jatuh tempo`
  - `+ Piutang jatuh tempo`
- Disclaimer kecil: `Estimasi dari data yang tercatat. Bukan jaminan saldo aktual.`
- Untuk bulan lampau: card tidak ditampilkan (hanya data aktual).

**`app/home.tsx`:**
- Card ringkas di atas timeline (setelah header status):
  - `Proyeksi akhir bulan`
  - Nominal
  - `Lihat detail →` → `router.push('/rekap')`
- Hanya untuk bulan berjalan.

### 10.2 Alur Data

**Service:**
```ts
getBalanceThroughDate(date: string): Promise<number>;
getForecast(month: number, year: number): Promise<ForecastResult>;
```

**`utils/forecast.ts`:**
```ts
interface ForecastInput {
  recordedBalance: number;
  today: string;
  monthEnd: string;
  recurring: Array<{
    type: 'income' | 'expense';
    amount: number;
    nextDueDate: string;
    frequency: RecurrenceFrequency;
    anchorDay: number;
    endDate: string | null;
  }>;
  financing: Array<{
    type: 'debt' | 'receivable';
    remainingAmount: number;
    monthlyPayment: number;
    paymentType: 'one_time' | 'installment';
    dueDate: string | null;
  }>;
}
```

**Perhitungan:**
1. `recordedBalance` = SUM seluruh transaksi dengan `substr(date, 1, 10) <= monthEnd` (termasuk transaksi bertanggal masa depan yang sudah dicatat). Normalisasi 10 karakter pertama karena baris lama dari `addFinancing` bisa berupa ISO timestamp; jika tidak, transaksi di hari terakhir bulan bisa terlewat.
2. `recurringIncome` / `recurringExpense` = jumlah occurrence template aktif **di dalam bulan yang diproyeksikan**:
   - `fromDate = max(nextDueDate, awal bulan)`.
   - Jika `nextDueDate < awal bulan`, majukan dulu dengan `nextOccurrenceOnOrAfter(schedule, awal bulan)`; jangan mulai dari `nextDueDate` yang jauh di masa lalu karena cap 62 akan berhenti sebelum bulan ini.
   - Hitung occurrence dari `fromDate` sampai `monthEnd` (maksimal 62 per template).
   - Ini mencegah undercount saat template tertinggal beberapa bulan.
3. `debtDue` = untuk financing `debt` berstatus `active` atau `overdue` dengan `dueDate != null && dueDate.slice(0, 10) <= monthEnd`:
   - `one_time`: `remainingAmount`
   - `installment`: `min(monthlyPayment, remainingAmount)`
4. `receivableDue` = sama untuk `receivable` berstatus `active` atau `overdue`. Bandingkan hanya 10 karakter tanggal (`YYYY-MM-DD`) karena baris lama menyimpan ISO timestamp; jika tidak, jatuh tempo di hari terakhir bulan bisa terlewat.
5. `projectedBalance = recordedBalance + recurringIncome − recurringExpense − debtDue + receivableDue`.
6. Semua nilai dibulatkan ke 2 desimal; nilai non-finite dianggap 0.
7. Read-only; tidak ada write.

**Bulan lampau:** UI tidak menampilkan. Service tetap aman (occurrence kosong karena `nextDueDate` masa depan; financing lampau bisa terhitung, jadi jangan dipanggil untuk bulan lampau).

### 10.3 Validasi & Edge Cases

- Tidak ada recurring/financing → proyeksi = saldo tercatat; tetap ditampilkan dengan disclaimer.
- Saldo negatif → tampil merah.
- Bulan 28/29/30/31 hari → `monthEnd` dihitung benar.
- `monthlyPayment > remainingAmount` → pakai remaining.
- Recurring yang pause tidak dihitung.
- Recurring dengan `endDate` lewat `monthEnd` tidak dihitung setelah end.
- Financing tanpa due date tidak dihitung.
- Due date sudah lewat tapi masih aktif → dihitung (kemungkinan belum dibayar).
- Tidak ada double count: transaksi yang sudah digenerate memiliki `nextDueDate` yang sudah maju, jadi tidak dihitung lagi.
- Tidak ada angka `NaN`/`Infinity` yang tampil.

### 10.4 Kriteria Penerimaan

- Saldo tercatat 1.000.000; recurring income 500.000; expense 200.000; hutang 100.000 → proyeksi 1.200.000.
- Pause template → angka berubah sesuai.
- Piutang jatuh tempo menambah proyeksi.
- Bulan lampau tidak menampilkan card.

---

## 11. Strategi Pengujian

### 11.1 Unit test (Jest + jest-expo)

Fokus pada logika murni yang rawan salah:

| Modul | Test wajib |
|---|---|
| `utils/labels.ts` | trim, collapse spasi, buang kontrol, potong 40, null/undefined. |
| `utils/recurrence.ts` | daily/weekly; 31 Jan → 28 Feb → 31 Mar; leap year; endDate; cap; tanggal invalid. |
| `utils/split.ts` | pembagian rata exact; remainder; validasi nama/duplikat/total; user share. |
| `utils/csv.ts` | koma, kutip, newline, emoji, formula injection, header. |
| `utils/forecast.ts` | breakdown, installment min, saldo negatif, no data, month-end. |
| `utils/budget.ts` | threshold 80/100; lompat 70→105; dedupe selection. |
| `utils/notifications.ts` | `selectNotificationIds` hanya memilih kind/entity yang cocok. |
| `utils/transactionEdit.ts` | `label` ikut di params edit. |

### 11.2 Static safety test

- `database/migrations.test.ts` memastikan setiap statement migrasi v2 diawali `CREATE` atau `ALTER` dan tidak ada statement destruktif (`DROP`, `DELETE`, `TRUNCATE` di awal statement). Kata `ON DELETE RESTRICT` pada foreign key tetap diperbolehkan.
- Test memastikan daftar kolom baru sesuai spesifikasi.

### 11.3 Manual test di device

- Upgrade dari build v1 (database berisi data) ke v2 → semua data lama utuh; cek `cashflowku.pre-v2.db` ada.
- Fresh install → v2 langsung; tidak ada error.
- Notifikasi: reminder harian + jatuh tempo bersamaan; matikan reminder harian → reminder jatuh tempo tetap ada.
- Recurring: buat template tanggal 31; ubah tanggal device atau gunakan data uji; pastikan tidak ada duplikat setelah beberapa kali buka/tutup.
- Split: bagi 100.000 ke 3 orang; cek piutang; bayar; lunas; reminder hilang.
- CSV: export, buka di Excel/Google Sheets; cek formula injection.
- Offline penuh: semua fitur tetap berjalan tanpa internet.

### 11.4 Gate verifikasi

- `npm test` lulus.
- `npx tsc --noEmit`: **tidak ada error baru** dibanding baseline (repo sudah punya error lama di folder `design/` dan beberapa file; catat baseline sebelum mulai).
- `npx expo lint` pada file yang diubah.
- Manual smoke test lolos.
- Pencarian source (`grep -r`, termasuk file baru/untracked) tidak memuat URL network baru, `fetch`, `axios`, atau pemakaian `cancelAllScheduledNotificationsAsync` untuk toggle fitur.

---

## 12. Urutan Implementasi & Rilis

| Fase | Fitur | Risiko | Bisa dirilis sendiri? |
|---|---|---|---|
| A | Fondasi schema v2 + backup + label + CSV | Rendah–sedang | Ya |
| B | Keamanan notifikasi + peringatan anggaran | Sedang | Ya |
| C | Transaksi berulang | Sedang–tinggi | Ya |
| D | Split bill | Tinggi (integritas data) | Ya, setelah C stabil |
| E | Proyeksi saldo | Rendah | Ya, setelah C |

**Rekomendasi rilis:** A → B → C → D → E. Setiap fase harus lulus gate verifikasi sebelum lanjut. Jika fase C/D menemukan masalah, fitur bisa dinonaktifkan tanpa menghapus data karena semua perubahan additive.

---

## 13. File Map (ringkasan)

**Baru:**
- `database/migrations.ts` (konstanta migrasi v2 yang bisa diuji)
- `database/backup.ts`
- `components/RecurringTransactionProcessor.tsx`
- `app/transaksi_berulang.tsx`
- `components/ExportCsvModal.tsx`
- `utils/labels.ts`
- `utils/recurrence.ts`
- `utils/split.ts`
- `utils/csv.ts`
- `utils/csvExport.ts`
- `utils/forecast.ts`
- `utils/budget.ts`
- `utils/budgetAlerts.ts`
- Test files di samping masing-masing util.

**Dimodifikasi:**
- `database/service.ts` (schema, migrasi, query/CRUD baru)
- `database/hooks.ts` (filter label, split, forecast, recurring, delete result)
- `database/provider.tsx` (layar blokir + retry jika database/migrasi gagal)
- `app/_layout.tsx` (processor)
- `app/add_new.tsx` (label + split)
- `app/transaksi.tsx` (label + filter + badge)
- `app/cashflow.tsx` (label/badge + menu Rutin + error delete)
- `app/rekap.tsx` (label card + export modal + forecast card)
- `app/home.tsx` (forecast card)
- `app/anggaran.tsx` (caption)
- `app/pengaturan.tsx` (toggle anggaran, export, entry recurring)
- `app/hutang.tsx`, `app/piutang.tsx` (reminder baru + badge split)
- `utils/notifications.ts` (kind/entity + H-3/H-1)
- `utils/transactionEdit.ts` (label)
- `package.json` (script test + dev deps)
