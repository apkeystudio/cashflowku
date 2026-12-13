# Cashflowku Local SQLite Design

## Intent

Cashflowku berjalan sepenuhnya offline setelah walkthrough. Pengguna tidak perlu login, registrasi, token, server API, atau cloud sync. Semua data aplikasi disimpan dan dibaca dari SQLite lokal di perangkat.

## Goals

- Setelah walkthrough selesai atau dilewati, arahkan pengguna langsung ke `/home`.
- Hapus alur login, registrasi, logout, token, request API, dan cloud sync dari aplikasi.
- Pertahankan fitur transaksi, kategori, tabungan, investasi, hutang/piutang, shopping list, analitik, dan budget melalui SQLite.
- Pertahankan backup/import file database SQLite lokal.
- Sediakan migrasi/inisialisasi schema yang aman saat database pertama kali dibuka.

## Non-goals

- Menghapus fitur backup/import lokal.
- Mengubah tampilan utama selain bagian yang terkait akun/cloud.
- Menghapus file PHP backend dari repository pada tahap ini; file tersebut tidak lagi dipakai aplikasi dan dapat dihapus terpisah setelah deployment backend tidak diperlukan.
- Menambahkan sinkronisasi alternatif.

## Constraints

- Gunakan `expo-sqlite` yang sudah ada; jangan menambahkan library database baru.
- Ikuti API Expo SDK 58 yang tersedia di proyek.
- SQLite menjadi source of truth; `AsyncStorage` hanya boleh dipakai untuk flag walkthrough.
- Operasi database harus mempertahankan interface yang dipakai `database/hooks.ts` dan screen yang ada.
- Data pengguna lama yang masih berada di SQLite harus tetap bisa dibaca semampunya melalui schema migration.

## Approaches

1. **SQLite service baru di balik interface yang sama (dipilih).** Ganti implementasi `database/service.ts` dari `fetchApi` ke `expo-sqlite`, pertahankan nama method dan tipe yang dipakai hooks. Ini meminimalkan perubahan screen dan menjaga batas tanggung jawab database.
2. **Rewrite semua screen langsung memakai SQLite.** Ditolak karena menggandakan query di UI, memperbesar perubahan, dan melanggar pemisahan tanggung jawab yang sudah dicoba melalui service/hooks.
3. **Sembunyikan login tetapi tetap memakai API.** Ditolak karena aplikasi tetap bergantung pada backend dan tidak memenuhi kebutuhan offline/local-only.

## Design

- `app/index.tsx` hanya memeriksa flag `hasCompletedOnboarding`; hasilnya `/onboarding` atau `/home`.
- `app/onboarding.tsx` menyimpan flag lalu `router.replace('/home')`.
- `app/login.tsx` tidak lagi menjadi bagian alur dan dapat dihapus setelah semua referensi dihapus.
- `app/pengaturan.tsx` hanya menampilkan reminder, backup/import SQLite, privasi, syarat, dan versi. Bagian akun/cloud dihapus.
- `database/service.ts` membuka `cashflowku.db`, membuat schema tabel lokal, menyediakan query CRUD/analitik yang saat ini diperlukan hooks.
- `database/provider.tsx` menunggu `db.open()` dan melaporkan error SQLite, bukan status API.
- Backend PHP dan dokumentasi cloud tidak ikut dipakai oleh aplikasi; penghapusan file backend menjadi keputusan repository terpisah karena berisiko menghapus aset deployment pengguna.

## Verification

- Unit tests untuk routing decision, migrasi schema, CRUD transaksi, filter, dan ringkasan.
- TypeScript/lint check.
- Expo doctor dan smoke test manual: fresh install → walkthrough → home → tambah transaksi → tutup/buka ulang → data tetap ada tanpa internet.
