# Cashflowku 6-Fitur Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan label transaksi, export CSV, peringatan anggaran, transaksi berulang, split bill, dan proyeksi saldo akhir bulan ke Cashflowku tanpa merusak data atau arsitektur lokal-only.

**Architecture:** Semua fitur memakai SQLite yang sudah ada. Schema naik ke v2 lewat migrasi additive yang dibungkus transaksi dan didahului backup file. Logika rawan (tanggal berulang, pembagian uang, CSV, forecast, threshold) dipisah ke util murni yang diuji Jest. UI mengikuti pola kartu/modal yang sudah dipakai `anggaran.tsx`, `hutang.tsx`, dan `add_new.tsx`.

**Tech Stack:** Expo SDK 58, React Native 0.88, TypeScript strict, expo-sqlite, expo-notifications, expo-file-system/legacy, expo-sharing, Jest + jest-expo.

**Spec:** `docs/superpowers/specs/2026-12-12-cashflowku-feature-expansion.md`

## Global Constraints

- Jangan menambah network call, login, cloud sync, atau database library baru.
- Migrasi hanya additive (`ALTER TABLE ADD COLUMN`, `CREATE TABLE/INDEX`); dilarang `DROP`, `DELETE` massal, atau rewrite tabel.
- Semua query user input memakai parameter `?`; tidak ada interpolasi string.
- Multi-table write wajib `withTransactionAsync`.
- Backup database sebelum migrasi v2 wajib dicoba; kegagalan backup tidak boleh menghalangi startup.
- Jangan memakai `cancelAllScheduledNotificationsAsync()` untuk toggle fitur; batalkan notifikasi hanya lewat `content.data.kind`/`entityId`.
- `npm test` wajib lulus. `npx tsc --noEmit` tidak boleh memunculkan error baru; repo sudah punya error lama di `design/`, `app/(tabs)/_layout.tsx`, `app/anggaran.tsx`, dan `components/ui/icon-symbol.tsx` — jangan perbaiki yang tidak terkait.
- Semua teks UI berbahasa Indonesia dan mengikuti palet yang ada: background `#F8FAFC`, kartu putih radius 16, primary `#3B82F6`, hijau `#10B981`, merah `#EF4444`, teks `#1E293B`/`#64748B`.
- Tanggal disimpan sebagai `YYYY-MM-DD` lokal; jangan memakai `toISOString()` untuk tanggal transaksi.
- Tidak ada log nominal, nama orang, atau isi catatan.

## Review Focus

- **Upgrade database v1 berisi data ke v2 tidak boleh kehilangan satu baris pun.** Test: Task 2 static migration safety + manual upgrade check.
- **Pembatalan notifikasi tidak boleh mematikan reminder lain.** Test: Task 5 `selectNotificationIds`.
- **Transaksi bulanan tanggal 31 tidak boleh bergeser ke tanggal 3 atau duplikat.** Test: Task 7 recurrence date math; Task 8 unique-index idempotency + manual double-launch check.
- **Pembagian split harus selalu berjumlah tepat dan tidak menggandakan cashflow.** Test: Task 10 split rounding; manual accounting check in Task 11 (expense total + receivable payments, no extra income row).
- **Catatan CSV tidak boleh dieksekusi sebagai formula spreadsheet.** Test: Task 4 formula injection.

---

### Task 1: Test Harness + Label Normalization

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `utils/labels.ts`
- Create: `utils/labels.test.ts`

**Interfaces:**
- Produces: `MAX_LABEL_LENGTH = 40`, `normalizeLabel(value?: string | null): string`.

- [ ] **Step 0: Capture the pre-change baseline**

Run:
```bash
npx tsc --noEmit 2>&1 | grep -v '^design/' > "$TMPDIR/cashflowku-tsc-baseline.txt" || true
grep -rnE "fetch\\(|axios|https?://" \
  app components database utils --include='*.ts' --include='*.tsx' \
  --exclude='*.test.ts' --exclude='*.test.tsx' \
  > "$TMPDIR/cashflowku-network-baseline.txt" || true
```
Expected: both files are created. The TS file contains the repo's known pre-existing errors; the network file contains the known pre-existing links in `app/(tabs)/explore.tsx` and `components/ui/icon-symbol.tsx`. Do not fix them. Use `grep -r`, not `git grep`, because many app files are currently untracked and `git grep` would skip them.

- [ ] **Step 1: Install test tooling**

Run:
```bash
npx expo install jest-expo jest @types/jest --dev
```

- [ ] **Step 2: Add test script/config**

Add to `package.json`:
```json
"scripts": { "test": "jest" },
"jest": {
  "preset": "jest-expo",
  "moduleNameMapper": { "^@/(.*)$": "<rootDir>/$1" }
}
```

- [ ] **Step 3: Write the failing test**

```ts
// utils/labels.test.ts
import { MAX_LABEL_LENGTH, normalizeLabel } from './labels';

test('normalizes labels', () => {
  expect(normalizeLabel('  Trip   Bali ')).toBe('Trip Bali');
  expect(normalizeLabel('trip\nbali\t2026')).toBe('trip bali 2026');
  expect(normalizeLabel('a'.repeat(MAX_LABEL_LENGTH + 20))).toHaveLength(MAX_LABEL_LENGTH);
  expect(normalizeLabel(null)).toBe('');
  expect(normalizeLabel(undefined)).toBe('');
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npm test -- labels`
Expected: FAIL because `utils/labels.ts` does not exist.

- [ ] **Step 5: Implement `utils/labels.ts`**

Rules: `value ?? ''`, strip control chars `[\u0000-\u001F\u007F]`, replace whitespace runs with one space, trim, slice to 40, trim end.

- [ ] **Step 6: Run test and typecheck**

Run: `npm test -- labels`
Expected: PASS (1 suite, 1 test).

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json utils/labels.ts utils/labels.test.ts
git commit -m "test: add jest harness and label normalization"
```

---

### Task 2: Schema v2 Migration + Pre-Migration Backup

**Files:**
- Create: `database/migrations.ts`
- Create: `database/migrations.test.ts`
- Create: `database/backup.ts`
- Modify: `database/service.ts`, `database/provider.tsx`

**Interfaces:**
- Produces: `SCHEMA_VERSION = 2`; `V2_COLUMNS`; `V2_STATEMENTS`; `backupDatabaseBeforeV2Migration(): Promise<void>`.
- `DatabaseService.getDatabase()` runs backup before `databaseFactory()`, then schema/migration.

- [ ] **Step 1: Write the failing safety test**

```ts
// database/migrations.test.ts
import { V2_COLUMNS, V2_STATEMENTS } from './migrations';

test('v2 migration is additive only', () => {
  for (const statement of V2_STATEMENTS) {
    // Every migration statement must be CREATE or ALTER.
    // Do not ban the words DELETE/TRUNCATE globally: the recurring_transactions
    // table legitimately contains "ON DELETE RESTRICT".
    expect(statement.trim()).toMatch(/^(CREATE|ALTER)\b/i);
    expect(statement).not.toMatch(/^\s*(DROP|DELETE|TRUNCATE)\b/i);
  }
  expect(V2_COLUMNS.map((c) => c.column)).toEqual([
    'label', 'recurringId', 'periodKey', 'sourceTransactionId',
  ]);
  expect(V2_COLUMNS.find((c) => c.column === 'label')?.definition).toContain("DEFAULT ''");
  const sql = V2_STATEMENTS.join('\n');
  expect(sql).toContain('recurring_transactions');
  expect(sql).toContain('budget_alerts');
  expect(sql).toContain('CREATE UNIQUE INDEX');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- migrations`
Expected: FAIL because `database/migrations.ts` does not exist.

- [ ] **Step 3: Implement `database/migrations.ts`**

Export `V2_COLUMNS`:
```ts
[
  { table: 'transactions', column: 'label', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'transactions', column: 'recurringId', definition: 'INTEGER' },
  { table: 'transactions', column: 'periodKey', definition: 'TEXT' },
  { table: 'financing', column: 'sourceTransactionId', definition: 'INTEGER' },
]
```
Export `V2_STATEMENTS` containing:
- `CREATE TABLE IF NOT EXISTS recurring_transactions (...)` exactly as Spec 4.1.
- `CREATE TABLE IF NOT EXISTS budget_alerts (...)` exactly as Spec 4.1.
- `CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_recurring_period ON transactions(recurringId, periodKey) WHERE recurringId IS NOT NULL;`

- [ ] **Step 4: Implement `database/backup.ts`**

```ts
export const PRE_V2_BACKUP_FLAG = 'cashflowku.db.preMigrationBackup.v2';

export async function backupDatabaseBeforeV2Migration(): Promise<void> {
  // try/catch everything; never throw
  // if flag set -> return
  // source = FileSystem.documentDirectory + 'SQLite/cashflowku.db'
  // dest = .../cashflowku.pre-v2.db
  // if source missing -> set flag, return
  // if dest exists -> set flag, return   // never overwrite a good v1 backup
  // copy source -> dest + '.tmp'
  // move dest + '.tmp' -> dest
  // set flag immediately after the main move succeeds
  // best effort: if cashflowku.db-wal exists -> copy to cashflowku.pre-v2.db-wal
  // best effort: if cashflowku.db-shm exists -> copy to cashflowku.pre-v2.db-shm
  // if main copy/move fails -> delete .tmp, log, do not set flag
}
```
Use `expo-file-system/legacy` with `// @ts-ignore`, matching `app/pengaturan.tsx`. Use distinct `try` per sidecar so a missing `-wal`/`-shm` is not treated as an error. Setting the flag right after the main file move is deliberate: a later app launch must not overwrite the pre-v2 backup with the already-migrated v2 database.

- [ ] **Step 5: Wire migration in `database/service.ts`**

- Import `V2_COLUMNS`, `V2_STATEMENTS`, `backupDatabaseBeforeV2Migration`.
- Change `SCHEMA_VERSION` to `2`.
- `getDatabase()` is currently a non-async method that assigns `this.databasePromise`. Keep it non-async and restructure the promise into an async IIFE:
```ts
this.databasePromise = (async () => {
  await backupDatabaseBeforeV2Migration(); // before the DB is opened
  const database = await this.databaseFactory();
  // existing PRAGMA, schema, seeding, and migration here
  return database;
})().catch((error: unknown) => {
  this.databasePromise = null;
  throw error;
});
```
- After `execAsync(schema)` and category seeding:
  - Read `PRAGMA user_version` with the **local** connection (`const row = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version')`), not `this.first`.
  - If `< 2`, run `database.withTransactionAsync`:
    - For each `V2_COLUMNS`, read `PRAGMA table_info(<table>)` via `database.getAllAsync`, and only run `ALTER TABLE ... ADD COLUMN` if the column is absent.
    - `database.execAsync` each `V2_STATEMENTS` entry.
    - `database.execAsync('PRAGMA user_version = 2;')`.
  - Never call `this.all`/`this.first`/`this.run` inside `getDatabase()`: they await `this.databasePromise`, which is not resolved yet, so the app deadlocks.
- Remove the unconditional `PRAGMA user_version = `${SCHEMA_VERSION}`` line.
- Keep the base `schema` unchanged so v1 databases upgrade correctly.
- Catch failure: best-effort `await database?.closeAsync()` (declare `database` outside the IIFE so the catch can see it), then reset `databasePromise = null` and rethrow. Closing prevents a retry from leaving an open handle while the backup runs.

- [ ] **Step 6: Block the UI when the database cannot open**

In `database/provider.tsx`, when `error && !isReady`, render a full-screen fallback instead of `children`:
- Title: `Database tidak dapat dibuka`
- Message: `Data Anda tidak dihapus. Tutup lalu buka kembali aplikasi. Jika masalah berlanjut, pulihkan dari file backup.`
- Button `Coba lagi` that resets `error`, increments a retry counter, and re-runs `db.open()`.
- Never add a `Reset`/`Hapus database` button.
- Keep the provider context available so no screen queries a half-open database.

- [ ] **Step 7: Run tests and typecheck**

Run: `npm test -- migrations`
Expected: PASS.

Run: `npx tsc --noEmit 2>&1 | grep -v '^design/'`
Expected: no new errors in `database/`.

- [ ] **Step 8: Manual upgrade check**

With an existing v1 database containing transactions: launch the app, open Home and Cashflow, verify old transactions still appear and adding a new transaction works. Confirm `cashflowku.pre-v2.db` exists in the app's `SQLite` directory (file browser/dev tools). Then relaunch: no repeated migration and no errors. Force a migration failure once (e.g. temporarily rename a column) and confirm the blocking screen appears and no data is deleted.

- [ ] **Step 9: Commit**

```bash
git add database/migrations.ts database/migrations.test.ts database/backup.ts database/service.ts database/provider.tsx
git commit -m "feat: add safe schema v2 migration and pre-migration backup"
```

---

### Task 3: Transaction Labels End-to-End

**Files:**
- Modify: `database/service.ts`, `database/hooks.ts`
- Modify: `utils/transactionEdit.ts`
- Create: `utils/transactionEdit.test.ts`
- Modify: `app/add_new.tsx`, `app/transaksi.tsx`, `app/cashflow.tsx`, `app/rekap.tsx`

**Interfaces:**
- Consumes: `normalizeLabel` from Task 1; `label` column from Task 2.
- Produces:
  - `Transaction.label: string`, `Transaction.recurringId: number | null`, `Transaction.periodKey: string | null`.
  - `getTransactions(filters.label?: string)`.
  - `getTransactionLabels(): Promise<{ label; count; total }[]>`.
  - `getLabelSpending(month, year): Promise<{ label; amount; percentage }[]>`.
  - `buildTransactionEditParams` adds `editLabel`.
  - `useTransactions` filter `label`, and `addTransaction`/`updateTransaction` accept `label?`.

- [ ] **Step 1: Write the failing test**

```ts
// utils/transactionEdit.test.ts
import { buildTransactionEditParams } from './transactionEdit';

test('includes label in edit params', () => {
  const params = buildTransactionEditParams({
    id: 1, type: 'expense', amount: 1000, categoryId: 2, categoryName: 'Makanan',
    date: '2026-12-12', note: 'n', imageUri: null, label: 'trip Bali',
  });
  expect(params.editLabel).toBe('trip Bali');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- transactionEdit`
Expected: FAIL because `label` is not in `TransactionEditSource`/params.

- [ ] **Step 3: Update types and queries in `database/service.ts`**

- Add fields to `Transaction` interface.
- `getTransactions` SELECT adds `label`, `recurringId`, `periodKey`.
- Search adds `OR label LIKE ?`.
- Add `label?: string` filter with `LOWER(label) = LOWER(?)`.
- `addTransaction` accepts `label?: string` and persists `normalizeLabel(label)` (default `''`).
- `updateTransaction` accepts `label?: string`. If `label === undefined`, leave the existing label unchanged (use `label = COALESCE(?, label)` with `null`); if provided (including `''` to clear), persist `normalizeLabel(label)`. Do not wipe labels for callers that omit the new optional field.
- Add `getTransactionLabels()` and `getLabelSpending(month, year)` with parameterized SQL, `GROUP BY LOWER(label)`, ignoring empty labels, limit 50/20.
- Map numeric fields with `toNumber`.

- [ ] **Step 4: Update `database/hooks.ts`**

- `useTransactions` filters add `label`.
- `addTransaction`/`updateTransaction` data add `label`.
- Dependencies include `filters?.label`.

- [ ] **Step 5: Update `utils/transactionEdit.ts`**

Add `label?: string | null` to `TransactionEditSource` and `editLabel: transaction.label ?? ''` to params.

- [ ] **Step 6: Update `app/add_new.tsx`**

- State `label` from `params.editLabel`.
- TextInput under Catatan: maxLength 40, counter `label.length/40`, helper text.
- Suggestion chips from `db.getTransactionLabels()` (top 5) shown when field is focused/empty; tap fills.
- Include `label` in `transactionData`.
- Reset label after save (new mode).

- [ ] **Step 7: Update `app/transaksi.tsx`**

- State `selectedLabel: string | null`.
- Pass `label: selectedLabel ?? undefined` to `useTransactions`.
- Add `Label` filter section with `Semua label` + up to 10 chips from `getTransactionLabels()`.
- Show `🏷️ label` chip under category.
- Update search placeholder.

- [ ] **Step 8: Update `app/cashflow.tsx`**

- Show small label chip in transaction meta if `t.label`.
- Keep existing edit/delete behavior.

- [ ] **Step 9: Update `app/rekap.tsx`**

- Fetch `getLabelSpending(selectedMonth, selectedYear)` alongside category spending.
- Render `🏷️ Pengeluaran per Label` card after `📤 Alokasi Pengeluaran` when non-empty.

- [ ] **Step 10: Run tests and typecheck**

Run: `npm test -- transactionEdit labels`
Expected: PASS.

Run: `npx tsc --noEmit 2>&1 | grep -v '^design/'`
Expected: no new errors in touched files.

- [ ] **Step 11: Manual check**

Add a transaction with label `trip Bali`, filter by it, edit it, restart app, verify persistence and search by label.

- [ ] **Step 12: Commit**

```bash
git add database/service.ts database/hooks.ts utils/transactionEdit.ts utils/transactionEdit.test.ts app/add_new.tsx app/transaksi.tsx app/cashflow.tsx app/rekap.tsx
git commit -m "feat: add transaction labels with filtering and rekap totals"
```

---

### Task 4: CSV Export

**Files:**
- Create: `utils/csv.ts`, `utils/csv.test.ts`
- Create: `utils/csvExport.ts`
- Create: `components/ExportCsvModal.tsx`
- Modify: `database/service.ts`, `app/rekap.tsx`, `app/pengaturan.tsx`

**Interfaces:**
- Consumes: `getTransactions`, label field from Task 3.
- Produces: `escapeCsvField(value: string): string`; `transactionsToCsv(rows): string`; `exportTransactionsCsv(filters): Promise<{ count; uri }>`.
- Adds: `getTransactions({ ..., limit?: number })`, `getTransactionCount(filters): Promise<number>`.

- [ ] **Step 1: Write the failing tests**

```ts
// utils/csv.test.ts
import { escapeCsvField, transactionsToCsv } from './csv';

test('escapes csv fields', () => {
  expect(escapeCsvField('a,b')).toBe('"a,b"');
  expect(escapeCsvField('a"b')).toBe('"a""b"');
  expect(escapeCsvField('a\nb')).toBe('"a\nb"');
});

test('guards spreadsheet formulas', () => {
  expect(escapeCsvField('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
  expect(escapeCsvField('  +SUM(A1)')).toBe("'  +SUM(A1)");
});

test('writes header and typed rows', () => {
  const csv = transactionsToCsv([
    { id: 1, date: '2026-12-01', type: 'expense', categoryName: 'Makanan', label: 'trip Bali', note: 'n', amount: 50000 },
  ]);
  expect(csv.split('\n')[0]).toBe('Tanggal,Jenis,Kategori,Label,Catatan,Nominal,ID');
  expect(csv).toContain('2026-12-01,Pengeluaran,Makanan,trip Bali,n,50000,1');
});

test('normalizes legacy ISO dates to the date part', () => {
  const csv = transactionsToCsv([
    { id: 2, date: '2026-12-31T10:30:00.000Z', type: 'income', categoryName: 'Lainnya', label: '', note: '', amount: 1000 },
  ]);
  expect(csv).toContain('2026-12-31,Pemasukan,Lainnya,,,1000,2');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- csv`
Expected: FAIL because `utils/csv.ts` does not exist.

- [ ] **Step 3: Implement `utils/csv.ts`**

- `escapeCsvField`: formula guard for strings matching `/^[\s]*[=+\-@\t\r]/`, then quote if contains `,`, `"`, `\n`, `\r`; double internal quotes.
- `transactionsToCsv`: header + rows; `Jenis` mapped to `Pemasukan`/`Pengeluaran`; `date.slice(0, 10)` to normalize legacy ISO timestamps; `Nominal` raw number; `ID` raw id; no BOM here.

- [ ] **Step 4: Implement `utils/csvExport.ts`**

- `MAX_EXPORT_ROWS = 50000`.
- In `database/service.ts`, change the `endDate` filter to `date < addDaysToDateString(endDate, 1)` (keep the public parameter inclusive). This includes legacy ISO-timestamp rows on the last day; plain `date <= endDate` would exclude them. Add the small pure date helper (UTC arithmetic) and test it if one already exists in `database/date.ts`.
- Add `limit?: number` to `getTransactions` filters (`LIMIT ?`) and a `getTransactionCount(filters)` method (`SELECT COUNT(*)`) that shares the same WHERE-building code. This keeps preview/export bounded; do not count by loading 50k rows.
- Query `db.getTransactions({ startDate, endDate, type, sortBy: 'date_asc', limit: MAX_EXPORT_ROWS + 1 })`.
- Throw Indonesian errors for empty/too many.
- Write `\uFEFF + csv` to `FileSystem.cacheDirectory + 'cashflowku-export.csv'` with UTF-8.
- `Sharing.isAvailableAsync()` check; `Sharing.shareAsync(uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Export Transaksi Cashflowku' })`.
- Return `{ count, uri }`.

- [ ] **Step 5: Run tests and typecheck**

Run: `npm test -- csv`
Expected: PASS.

- [ ] **Step 6: Build `components/ExportCsvModal.tsx`**

Props: `visible`, `onClose`, `defaultMonth`, `defaultYear`. State: period `month|year|all`, type `all|income|expense`, count, exporting. Compute **inclusive** filters: month → `YYYY-MM-01`..`YYYY-MM-<last day>`; year → `YYYY-01-01`..`YYYY-12-31`; all → `{}`. Show count via `db.getTransactionCount(filters)` (bounded `SELECT COUNT(*)`, not a full fetch); call `exportTransactionsCsv`; alert success/error. Pass the last day (not the first day of the next month); the service converts it to `date < nextDay` internally. If count > `MAX_EXPORT_ROWS`, show `Data terlalu besar...` and disable the export button.

- [ ] **Step 7: Wire UI**

- `app/rekap.tsx`: replace `handleDownload` alert with modal state; header button opens modal.
- `app/pengaturan.tsx`: add `Export Transaksi (CSV)` item under Data & Keamanan; confirm then export all (`{}` filters).
- Import `FileDown` icon from `lucide-react-native`.

- [ ] **Step 8: Manual check**

Export selected month, open in Excel/Google Sheets. Verify row count, labels, commas/newlines, and that a note starting with `=` is prefixed by `'` and not executed. Verify no new network calls.

- [ ] **Step 9: Commit**

```bash
git add database/service.ts utils/csv.ts utils/csv.test.ts utils/csvExport.ts components/ExportCsvModal.tsx app/rekap.tsx app/pengaturan.tsx
git commit -m "feat: add safe CSV export with formula injection guard"
```

---

### Task 5: Notification Safety Refactor

**Files:**
- Modify: `utils/notifications.ts`
- Create: `utils/notifications.test.ts`
- Modify: `database/hooks.ts`, `app/pengaturan.tsx`, `app/hutang.tsx`, `app/piutang.tsx`

**Interfaces:**
- Produces:
  - `NotificationKind = 'daily-reminder' | 'due-date' | 'budget-alert'`.
  - `selectNotificationIds(scheduled, kind, entityId?): string[]`.
  - `selectLegacyDailyReminderIds(scheduled): string[]` (untagged `trigger.type === 'daily'`).
  - `scheduleDailyReminder(): Promise<string | null>`.
  - `cancelNotificationsByKind(kind): Promise<void>`.
  - `scheduleDueDateReminder(args: { financingId; title; body; dueDate; daysBefore? }): Promise<string[]>`; `body` boleh memakai `{when}` yang diganti `besok`/`N hari lagi`.
  - `cancelDueDateReminder(financingId): Promise<void>`.
- Removes direct use of `cancelAllScheduledNotificationsAsync()` from settings and due-date flows.

- [ ] **Step 1: Write the failing selector test**

```ts
// utils/notifications.test.ts
import { selectLegacyDailyReminderIds, selectNotificationIds } from './notifications';

const scheduled = [
  { identifier: 'a', content: { data: { kind: 'daily-reminder' } } },
  { identifier: 'b', content: { data: { kind: 'due-date', financingId: 7 } } },
  { identifier: 'c', content: { data: { kind: 'due-date', financingId: 9 } } },
  { identifier: 'd', content: { data: { kind: 'budget-alert', categoryId: 2 } } },
];

test('selects only matching notification kind/entity', () => {
  expect(selectNotificationIds(scheduled, 'daily-reminder')).toEqual(['a']);
  expect(selectNotificationIds(scheduled, 'due-date')).toEqual(['b', 'c']);
  expect(selectNotificationIds(scheduled, 'due-date', 7)).toEqual(['b']);
  expect(selectNotificationIds(scheduled, 'budget-alert', 2)).toEqual(['d']);
  expect(selectNotificationIds(scheduled, 'due-date', 99)).toEqual([]);
});

test('finds legacy untagged daily reminders only', () => {
  const legacy = [
    { identifier: 'old-daily', trigger: { type: 'daily', hour: 20, minute: 0 }, content: { data: null } },
    { identifier: 'old-once', trigger: { type: 'date', date: '2026-12-20T09:00:00' }, content: { data: null } },
  ];
  expect(selectLegacyDailyReminderIds(legacy)).toEqual(['old-daily']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- notifications`
Expected: FAIL because `selectNotificationIds` is missing.

- [ ] **Step 3: Implement notification helpers**

- Keep the graceful `Notifications` import.
- `selectNotificationIds` is pure and works on the shaped objects. Match `data.kind`; when `entityId` is passed, compare it to `data.financingId` for `due-date` and `data.categoryId` for `budget-alert` (no entity key for `daily-reminder`).
- `selectLegacyDailyReminderIds`: pure; return identifiers where `data.kind` is missing **and** `trigger.type === 'daily'`. Do not match untagged one-shot triggers.
- `cancelNotificationsByKind`: `getAllScheduledNotificationsAsync()` → `selectNotificationIds`; when kind is `daily-reminder`, also add `selectLegacyDailyReminderIds`; then `cancelScheduledNotificationAsync` each unique id.
- `scheduleDailyReminder`: call `cancelNotificationsByKind('daily-reminder')` (covers legacy); schedule at 20:00 daily with data `{ kind: 'daily-reminder' }`.
- `scheduleDueDateReminder`: cancel existing for `financingId`; for each day in `daysBefore ?? [3, 1]`, target at 09:00; skip past; schedule with `{ kind: 'due-date', financingId, daysBefore: day }`; return identifiers. Parse `YYYY-MM-DD` as a **local** date (e.g. `new Date(y, m - 1, d, 9, 0, 0, 0)`), not via `new Date('YYYY-MM-DD')`/`toISOString`, so the reminder does not shift a day. Legacy ISO strings from existing financing rows are parsed with `new Date(dueDate)`.
- `cancelDueDateReminder`: `getAllScheduledNotificationsAsync` → select kind + entity → cancel.
- All functions catch and return null/[] on failure; never throw to callers.

- [ ] **Step 4: Update `app/pengaturan.tsx`**

- Replace local `scheduleDailyReminder` with import from `utils/notifications`.
- On toggle off: `cancelNotificationsByKind('daily-reminder')`.
- Keep permission request behavior unchanged.

- [ ] **Step 5: Update `app/hutang.tsx` and `app/piutang.tsx`**

- Change `useFinancing.addFinancing` to return `Promise<number | null>`: `const id = await db.addFinancing(data); await fetchFinancing(); return id;`; on error set `error` and return `null`. The service already returns the new id.
- In `app/hutang.tsx` and `app/piutang.tsx`, replace `const success = await addFinancing(...)` with `const financingId = await addFinancing(...)` and `if (financingId !== null)`. No other caller uses the boolean return.
- Both add forms currently keep a `dueDate` state with **no input**, so a manual debt/receivable can never have a reminder. Add a `Jatuh Tempo (Opsional)` field with `DateTimePicker` (iOS modal / Android inline, same pattern as `app/add_new.tsx`), a clear button, and `toDateInputValue(date)` to write the state. Validate `dueDate >= startDate` when filled and show `Jatuh tempo tidak boleh sebelum tanggal mulai.`
- Save `startDate` as `toLocalDateString(new Date())` and `dueDate` as the form's `YYYY-MM-DD` string; never pass `new Date(dueDate).toISOString()` (it can shift the day in positive UTC offsets).
- After a successful add with a due date, call:
  ```ts
  await scheduleDueDateReminder({
    financingId,
    title: 'Hutang Jatuh Tempo',
    body: `Jangan lupa, hutang "${name}" sebesar ${formatRupiah(numericAmount)} ke ${person} jatuh tempo {when}.`,
    dueDate,
  });
  ```
  Use the analogous text for piutang. `{when}` is replaced with `besok` for H-1 and `3 hari lagi` for H-3.
- `scheduleDueDateReminder` must still accept legacy ISO strings for existing rows.
- In `handleRecordPayment`, after success, if `paymentAmount >= paymentTarget.remainingAmount`, call `cancelDueDateReminder(paymentTarget.id)`.

- [ ] **Step 6: Run tests and typecheck**

Run: `npm test -- notifications`
Expected: PASS.

- [ ] **Step 7: Manual check**

Create a hutang with due date, then enable and disable Reminder Harian. Confirm the hutang reminder is still scheduled (use a dev build's scheduled notifications or set a near due date). Pay the hutang fully and confirm the reminder is removed.

- [ ] **Step 8: Commit**

```bash
git add utils/notifications.ts utils/notifications.test.ts app/pengaturan.tsx app/hutang.tsx app/piutang.tsx database/hooks.ts
git commit -m "fix: isolate notification cancellation by kind and entity"
```

---

### Task 6: Budget Alerts 80% / 100%

**Files:**
- Create: `utils/budget.ts`, `utils/budget.test.ts`
- Create: `utils/budgetAlerts.ts`
- Modify: `utils/notifications.ts`
- Modify: `database/service.ts`, `database/hooks.ts`
- Modify: `app/pengaturan.tsx`, `app/anggaran.tsx`

**Interfaces:**
- Consumes: Task 2 `budget_alerts`; Task 5 notification helpers.
- Produces:
  - `selectBudgetThresholds(spent: number, budgetAmount: number): Array<80 | 100>`.
  - `BudgetAlertPlan` type.
  - `db.checkBudgetThresholds(input): Promise<BudgetAlertPlan | null>`.
  - `db.checkBudgetThresholdsForCategory(categoryId, categoryName, month, year): Promise<BudgetAlertPlan | null>` (reused by Task 8).
  - `isBudgetAlertsEnabled(): Promise<boolean>`, `setBudgetAlertsEnabled(enabled): Promise<void>`.
  - `canSendBudgetAlerts(): Promise<boolean>` — toggle aktif **dan** izin notifikasi diberikan.
  - `notifyBudgetAlertIfEnabled(plan): Promise<void>`.

- [ ] **Step 1: Write the failing threshold test**

```ts
// utils/budget.test.ts
import { selectBudgetThresholds } from './budget';

test('selects crossed budget thresholds', () => {
  expect(selectBudgetThresholds(700, 1000)).toEqual([]);
  expect(selectBudgetThresholds(800, 1000)).toEqual([80]);
  expect(selectBudgetThresholds(1050, 1000)).toEqual([80, 100]);
  expect(selectBudgetThresholds(0, 0)).toEqual([]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- budget`
Expected: FAIL because `utils/budget.ts` does not exist.

- [ ] **Step 3: Implement `utils/budget.ts`**

- Export `BudgetAlertPlan` exactly as Spec 7.2 (including `month` and `year`).
- `selectBudgetThresholds`: guard non-finite/≤0 budget → `[]`. Include 80 if `spent / budget >= 0.8`; include 100 if `>= 1`.

- [ ] **Step 4: Implement `database/service.ts#checkBudgetThresholds`**

- If `type !== 'expense'` return null.
- Parse month/year from `date.slice(0,7)`; validate.
- Delegate to a reusable `checkBudgetThresholdsForCategory(categoryId, categoryName, month, year)`:
  - Find budget by `categoryId`, `month`, `year`; fallback `categoryName`.
  - Compute `spent` with SUM expense for the same `categoryName` and month/year, matching `getBudgets` (not by id alone), so the notification percentage equals the progress bar.
  - `thresholds = selectBudgetThresholds(spent, budgetAmount)`.
  - For each threshold, `INSERT OR IGNORE INTO budget_alerts (...) VALUES (...)`; collect `changes > 0`.
  - If none inserted → null.
  - Return the highest threshold plan: `{ categoryId, categoryName, month, year, budgetAmount, spent, threshold, percent, remaining }` with `percent = Math.round((spent / budgetAmount) * 100)` and `remaining = Math.max(budgetAmount - spent, 0)`.
- `checkBudgetThresholds` only computes the month/year and delegates. This lets recurring generation (Task 8) reuse the same logic. It performs writes, so it must **not** be called while the budget-alert toggle is off.

- [ ] **Step 5: Implement `utils/budgetAlerts.ts`**

- AsyncStorage key `budgetAlertsEnabled`; default true; setter stores `'true'/'false'`.
- `canSendBudgetAlerts`: return `await isBudgetAlertsEnabled() && (await getPermissionsAsync()).granted`. Never throws.
- `notifyBudgetAlertIfEnabled` re-checks the flag, then calls `notifyBudgetAlert(plan)`; catch and ignore.
- `notifyBudgetAlert` in `utils/notifications.ts`: immediate local notification (`trigger: null`) with data `{ kind: 'budget-alert', categoryId, threshold }`; title/body per Spec 7.2 using `Intl.NumberFormat('id-ID')`.

- [ ] **Step 6: Wire after add/update transaction**

In `useTransactions.addTransaction` and `updateTransaction`, after a successful DB write and before returning:
```ts
if (data.type === 'expense' && await canSendBudgetAlerts()) {
  const plan = await db.checkBudgetThresholds({
    type: data.type, amount: data.amount, categoryId: data.categoryId,
    categoryName: data.categoryName, date: toLocalDateString(data.date),
  });
  if (plan) await notifyBudgetAlertIfEnabled(plan);
}
```
Wrap in try/catch so notification failure never makes the save return false. Checking `canSendBudgetAlerts` **before** `checkBudgetThresholds` is required: that method records `budget_alerts` rows, and while the toggle is off or permission is denied no rows may be recorded (Spec 7.3). `notifyBudgetAlertIfEnabled` still re-checks the flag as defense in depth.

- [ ] **Step 7: Update settings and budget screen**

- `app/pengaturan.tsx`: add toggle `Peringatan Anggaran` below Reminder Harian; load `isBudgetAlertsEnabled()`; on toggle call setter. Helper text per Spec.
- `app/anggaran.tsx`: add caption below the list.

- [ ] **Step 8: Run tests and typecheck**

Run: `npm test -- budget notifications`
Expected: PASS.

- [ ] **Step 9: Manual check**

Create budget 1.000.000; add expenses to 850.000 (one notification), then to 1.050.000 (second notification), then add another expense and restart (no repeat). Turn toggle off and repeat in a new month (no notification).

- [ ] **Step 10: Commit**

```bash
git add utils/budget.ts utils/budget.test.ts utils/budgetAlerts.ts utils/notifications.ts database/service.ts database/hooks.ts app/pengaturan.tsx app/anggaran.tsx
git commit -m "feat: add deduplicated 80/100 budget alerts"
```

---

### Task 7: Recurrence Date Utilities

**Files:**
- Create: `utils/recurrence.ts`
- Create: `utils/recurrence.test.ts`

**Interfaces:**
- Produces:
  - `RecurrenceFrequency = 'daily' | 'weekly' | 'monthly'`.
  - `daysInMonth(year, month): number`.
  - `addRecurrence(date, frequency, anchorDay): string`.
  - `occurrencesThrough(schedule, throughDate, maxCount?): string[]`.
  - `nextOccurrenceOnOrAfter(schedule, fromDate): string`.
  - `monthlyEquivalent(amount, frequency): number`.

- [ ] **Step 1: Write the failing tests**

```ts
// utils/recurrence.test.ts
import { addRecurrence, daysInMonth, nextOccurrenceOnOrAfter, occurrencesThrough } from './recurrence';

test('monthly recurrence keeps anchor day at month end', () => {
  expect(addRecurrence('2026-01-31', 'monthly', 31)).toBe('2026-02-28');
  expect(addRecurrence('2026-02-28', 'monthly', 31)).toBe('2026-03-31');
  expect(addRecurrence('2024-01-31', 'monthly', 31)).toBe('2024-02-29');
  expect(addRecurrence('2026-04-30', 'monthly', 31)).toBe('2026-05-31');
});

test('daily and weekly recurrences cross year boundaries', () => {
  expect(addRecurrence('2026-12-31', 'daily', 31)).toBe('2027-01-01');
  expect(addRecurrence('2026-12-28', 'weekly', 28)).toBe('2027-01-04');
});

test('occurrencesThrough respects end date and cap', () => {
  const schedule = { nextDueDate: '2026-01-01', frequency: 'weekly' as const, anchorDay: 1, endDate: null };
  expect(occurrencesThrough(schedule, '2026-01-31')).toEqual([
    '2026-01-01', '2026-01-08', '2026-01-15', '2026-01-22', '2026-01-29',
  ]);
  expect(occurrencesThrough({ ...schedule, endDate: '2026-01-15' }, '2026-01-31')).toHaveLength(3);
  expect(occurrencesThrough(schedule, '2026-12-31', 10)).toHaveLength(10);
});

test('nextOccurrenceOnOrAfter skips paused months', () => {
  expect(nextOccurrenceOnOrAfter(
    { startDate: '2026-01-31', frequency: 'monthly', anchorDay: 31 },
    '2026-04-01',
  )).toBe('2026-04-30');
});

test('rejects invalid dates', () => {
  expect(() => addRecurrence('2026-02-30', 'monthly', 30)).toThrow();
  expect(daysInMonth(2024, 2)).toBe(29);
  expect(daysInMonth(2026, 2)).toBe(28);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- recurrence`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement `utils/recurrence.ts`**

- Parse/validate `YYYY-MM-DD` with a strict regex and real calendar check.
- Use `Date.UTC` and `getUTCFullYear/Month/Date` for all arithmetic.
- Monthly: `year/month` from input; `day = min(anchorDay, daysInMonth(nextYear, nextMonth))`.
- `occurrencesThrough`: loop while `current <= throughDate` and `current <= endDate` and count < maxCount (default 62); advance with `addRecurrence`.
- `nextOccurrenceOnOrAfter`: if `fromDate <= startDate` return startDate; loop with cap 5000; throw `Error('Rentang tanggal terlalu jauh')` if exceeded.
- `monthlyEquivalent`: daily×30, weekly×4, monthly×1; return 0 for non-finite.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- recurrence`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add utils/recurrence.ts utils/recurrence.test.ts
git commit -m "feat: add tested recurrence date math with month-end anchoring"
```

---

### Task 8: Recurring Transaction Data Layer + Processor

**Files:**
- Modify: `database/service.ts`, `database/hooks.ts`
- Create: `components/RecurringTransactionProcessor.tsx`
- Modify: `app/_layout.tsx`

**Interfaces:**
- Consumes: `RecurrenceFrequency`, `addRecurrence`, `occurrencesThrough`, `nextOccurrenceOnOrAfter` from Task 7; `canSendBudgetAlerts` and `notifyBudgetAlertIfEnabled` from Task 6; v2 table from Task 2.
- Produces:
  - `RecurringTransaction`, `RecurringTransactionInput` types.
  - `db.getRecurringTransactions`, `addRecurringTransaction`, `updateRecurringTransaction`, `setRecurringTransactionActive`, `deleteRecurringTransaction`, `processDueRecurringTransactions(todayStr?, checkBudgetAlerts?)`.
  - `useRecurringTransactions()` hook.
  - `<RecurringTransactionProcessor />`.

- [ ] **Step 1: Add types and CRUD to `database/service.ts`**

Implement:
- `getRecurringTransactions()` maps `isActive` to boolean and numbers via `toNumber`.
- `addRecurringTransaction(data)`: validate amount/category/type/dates; `anchorDay = Number(startDate.slice(8, 10))`; `nextDueDate = startDate`; insert; return id.
- `updateRecurringTransaction(id, data)`: fetch existing; validate; if `startDate` or `frequency` changed, recompute `anchorDay` and `nextDueDate = startDate >= today ? startDate : nextOccurrenceOnOrAfter(...)`; otherwise keep `nextDueDate`.
- `setRecurringTransactionActive(id, isActive)`: when enabling, set `nextDueDate = maxDate(existing.nextDueDate, nextOccurrenceOnOrAfter(schedule, today()))`. Never move `nextDueDate` backwards; this skips missed occurrences during pause and prevents duplicates.
- `deleteRecurringTransaction(id)`: delete template only.
- All writes wrapped/parameterized.

- [ ] **Step 2: Implement `processDueRecurringTransactions`**

Pseudo:
```ts
async processDueRecurringTransactions(todayStr = today(), checkBudgetAlerts = true) {
  // 1) Nonaktifkan template yang sudah melewati endDate.
  await this.run(
    'UPDATE recurring_transactions SET isActive = 0 WHERE isActive = 1 AND endDate IS NOT NULL AND endDate < nextDueDate',
  );

  const templates = await this.all<RecurringRow>(
    'SELECT * FROM recurring_transactions WHERE isActive = 1 AND nextDueDate <= ? ORDER BY nextDueDate',
    [todayStr],
  );
  let generated = 0;
  const alerts: BudgetAlertPlan[] = [];
  for (const template of templates) {
    const dates = occurrencesThrough({...template, endDate: template.endDate ?? null}, todayStr, 100);
    if (!dates.length) continue;
    await (await this.getDatabase()).withTransactionAsync(async () => {
      for (const date of dates) {
        const result = await this.run(
          `INSERT OR IGNORE INTO transactions
           (type, amount, categoryId, categoryName, date, note, label, recurringId, periodKey)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [...],
        );
        generated += result.changes;
      }
      const nextDueDate = addRecurrence(dates[dates.length - 1], template.frequency, template.anchorDay);
      const ended = template.endDate != null && nextDueDate > template.endDate;
      await this.run(
        `UPDATE recurring_transactions SET nextDueDate = ?, lastGeneratedDate = ?, isActive = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`,
        [nextDueDate, dates[dates.length - 1], ended ? 0 : 1, template.id],
      );
    });

    // Setelah commit, cek anggaran untuk setiap bulan yang menghasilkan expense.
    // checkBudgetAlerts berasal dari processor setelah membaca toggle.
    // Saat toggle off, checkBudgetThresholdsForCategory tidak boleh dipanggil
    // karena method itu mencatat baris budget_alerts.
    if (template.type === 'expense' && checkBudgetAlerts) {
      const months = new Set(dates.map((d) => d.slice(0, 7)));
      for (const ym of months) {
        const year = Number(ym.slice(0, 4));
        const month = Number(ym.slice(5, 7));
        const plan = await this.checkBudgetThresholdsForCategory(
          template.categoryId, template.categoryName, month, year,
        );
        if (plan) alerts.push(plan);
      }
    }
  }
  return { generated, templates: templates.length, alerts };
}
```
- Refactor `checkBudgetThresholds` (Task 6) to delegate to `checkBudgetThresholdsForCategory`, so recurring generation can reuse it after the inserts.
- Process **all unique year-months** among the generated dates, not just `dates[0]`, so a catch-up that crosses a month boundary still checks the current month.
- The processor must call `notifyBudgetAlertIfEnabled(plan)` for each returned plan after the loop. Do not notify from inside the DB transaction. Before notifying, group plans by `categoryId` and keep only the plan with the greatest `(year, month)` per category, so a multi-month catch-up does not flood notifications. Older months' `budget_alerts` rows remain recorded.
- Wrap each budget check in its own try/catch. A failed budget check must not roll back already-committed generated transactions or prevent other templates from processing; log only a generic message.
- Deactivate expired templates even when no occurrence is due.
- If `dates.length === 100`, advancing past the last generated date is correct; the next run continues from there.

- [ ] **Step 3: Add hook**

`useRecurringTransactions` returns `{ recurring, loading, error, refetch, addRecurring, updateRecurring, setActive, removeRecurring }`; each mutation refetches.

- [ ] **Step 4: Add processor component and wire it**

`components/RecurringTransactionProcessor.tsx`:
- `useDatabase()` to wait for readiness.
- Module-level `running` promise lock.
- `run()`:
  ```ts
  const alertsEnabled = await canSendBudgetAlerts();
  const result = await db.processDueRecurringTransactions(undefined, alertsEnabled);
  if (alertsEnabled) {
    for (const plan of result.alerts) await notifyBudgetAlertIfEnabled(plan);
  }
  ```
  Logs only `[Recurring] generated N` (no amounts).
- `useEffect` on `isReady`; `AppState` listener for `active`.
- Return `null`.

In `app/_layout.tsx`, render `<RecurringTransactionProcessor />` inside `<DatabaseProvider>` and outside `<Stack>`.

- [ ] **Step 5: Test and typecheck**

Run: `npm test -- recurrence`
Expected: PASS (date math already covered).

Run: `npx tsc --noEmit 2>&1 | grep -v '^design/'`
Expected: no new errors.

- [ ] **Step 6: Manual check**

Insert a monthly template with `startDate` yesterday and `nextDueDate` yesterday via the app (after Task 9) or a temporary dev call. Launch app twice: first launch generates one transaction; second launch generates none. Verify `recurringId`/`periodKey` are set.

- [ ] **Step 7: Commit**

```bash
git add database/service.ts database/hooks.ts components/RecurringTransactionProcessor.tsx app/_layout.tsx
git commit -m "feat: add recurring transaction storage and idempotent processor"
```

---

### Task 9: Recurring Transaction UI + Entry Points

**Files:**
- Create: `app/transaksi_berulang.tsx`
- Modify: `app/cashflow.tsx`, `app/pengaturan.tsx`, `app/transaksi.tsx`

**Interfaces:**
- Consumes: `useRecurringTransactions` from Task 8; `monthlyEquivalent` from Task 7; `useCategories`.
- Produces: screen route `/transaksi_berulang`.

- [ ] **Step 1: Build the screen**

Follow Spec 8.1 and existing patterns from `app/anggaran.tsx`:
- Header back + title + plus button.
- Summary card (active count, estimated monthly income/expense).
- List cards with emoji, type, amount, schedule text, next date, badge, Switch, edit, delete.
- Empty state.
- Modal form with type toggle, amount (formatRupiahInput), category chips/dropdown, note, label, frequency segmented, start date picker, optional end date, active Switch, save/cancel.
- Helper text under the form: `Transaksi otomatis dibuat saat aplikasi dibuka atau kembali aktif.` (A template created today is not generated until the next mount/foreground; this avoids looking like a bug.)
- Validate locally before calling hook; show Alert with the returned error if any.
- Delete confirmation text per Spec.

- [ ] **Step 2: Add entry points**

- `app/cashflow.tsx`: add `{ icon: Repeat, label: 'Rutin', route: '/transaksi_berulang', color: '#0EA5E9', bg: '#E0F2FE' }` to the menu array. Import `Repeat`.
- `app/pengaturan.tsx`: add `Transaksi Berulang` item under Umum with `Repeat` icon → `router.push('/transaksi_berulang')`.

- [ ] **Step 3: Add generated badges**

- `app/transaksi.tsx`: if `t.recurringId != null`, show chip `Otomatis` in the row.
- `app/cashflow.tsx`: same in the transaction meta.

- [ ] **Step 4: Run tests and typecheck**

Run: `npm test`
Expected: all suites PASS.

Run: `npx tsc --noEmit 2>&1 | grep -v '^design/'`
Expected: no new errors in touched files.

- [ ] **Step 5: Manual check**

Create a monthly template starting today, then background and foreground the app; verify a generated transaction appears with `Otomatis`; reopen app multiple times (no duplicate); pause and resume; edit amount; delete template and verify history remains.

- [ ] **Step 6: Commit**

```bash
git add app/transaksi_berulang.tsx app/cashflow.tsx app/pengaturan.tsx app/transaksi.tsx
git commit -m "feat: add recurring transaction management UI"
```

---

### Task 10: Split Bill Utilities + Data Layer

**Files:**
- Create: `utils/split.ts`, `utils/split.test.ts`
- Modify: `database/service.ts`, `database/hooks.ts`
- Modify: `app/cashflow.tsx`, `app/calendar.tsx` (delete result handling)

**Interfaces:**
- Consumes: v2 `financing.sourceTransactionId`.
- Produces:
  - `MAX_SPLIT_PARTICIPANTS = 20`, `SplitShareInput { name: string; amount: number }`, `normalizePersonName`, `splitEqually(total, peopleCount)`, `validateSplitShares(total, shares: SplitShareInput[]): string | null`.
  - `db.addTransactionWithSplits(data: { type: 'expense'; amount: number; categoryId: number; categoryName: string; date: string; note?: string; imageUri?: string; label?: string }, splits: SplitShareInput[], dueDate?: string): Promise<{ transactionId: number; financingIds: number[] }>`, `getSplitReceivables(transactionId)`, `cancelSplitReceivables(transactionId)`, `deleteTransaction(id): Promise<number[]>` (deleted financing ids).
  - `useTransactions.addTransactionWithSplits`, `getSplitReceivables`, `cancelSplitReceivables`; `deleteTransaction` returns `{ success: boolean; error?: string; financingIds?: number[] }`.

- [ ] **Step 1: Write the failing split tests**

```ts
// utils/split.test.ts
import { splitEqually, validateSplitShares } from './split';

test('equal split sums exactly to total', () => {
  const shares = splitEqually(100000, 3);
  expect(shares).toEqual([33334, 33333, 33333]);
  expect(shares.reduce((a, b) => a + b, 0)).toBe(100000);
});

test('validates friend shares and user remainder', () => {
  expect(validateSplitShares(100000, [
    { name: 'Andi', amount: 33333 },
    { name: 'Budi', amount: 33333 },
  ])).toBeNull();

  expect(validateSplitShares(100000, [
    { name: 'Andi', amount: 60000 },
    { name: 'Budi', amount: 60000 },
  ])).toMatch(/melebihi/i);
});

test('rejects duplicate/empty names and non-positive amounts', () => {
  expect(validateSplitShares(100000, [
    { name: 'Andi', amount: 1000 },
    { name: 'andi', amount: 1000 },
  ])).toMatch(/unik/i);

  expect(validateSplitShares(100000, [{ name: ' ', amount: 1000 }])).toMatch(/nama/i);
  expect(validateSplitShares(100000, [{ name: 'Andi', amount: 0 }])).toMatch(/nominal/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- split`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement `utils/split.ts`**

- `splitEqually`: integer `total > 0`, `1 <= peopleCount <= MAX_SPLIT_PARTICIPANTS + 1`; base/remainder; first `remainder` get +1; sum exact.
- `normalizePersonName`: trim, collapse whitespace, remove control chars, max 50.
- `validateSplitShares`: length 1..20; names non-empty/unique case-insensitive; amounts finite, integer > 0; sum ≤ total (epsilon `0.005`); return Indonesian error or null.

- [ ] **Step 4: Implement service split methods**

- `addTransactionWithSplits`: validate `data.type === 'expense'`, `data.amount` finite/integer/`> 0`/`≤ 1e12`, date valid, and `dueDate` (if present) `>= data.date`; then one `withTransactionAsync`; insert expense transaction (with `label`); insert N `financing` rows with `sourceTransactionId`, `type='receivable'`, `name='Split: '+(data.note || data.label || data.categoryName)` (safely truncated), `creditor=name`, `totalAmount=remainingAmount=split.amount`, `paymentType='one_time'`, `tenor=1`, `monthlyPayment=0`, `startDate=data.date`, `dueDate ?? null`, `note='Split bill dari transaksi #'+transactionId`; return `{ transactionId, financingIds }`. No extra income transaction.
- `getSplitReceivables`: `SELECT * FROM financing WHERE sourceTransactionId = ? ORDER BY id`.
- `cancelSplitReceivables`: fetch linked; if any `paidAmount > 0` throw; delete linked in one transaction; return count.
- `updateTransaction`: fetch the existing transaction and linked receivables first; if receivables exist and amount/date/type changed → throw per Spec 9.3.
- `deleteTransaction`: if linked receivables exist with `paidAmount > 0` → throw; otherwise delete linked financing + transaction in one transaction and return the deleted financing ids. Update the return type to `Promise<number[]>` (existing callers that ignore it remain valid).

- [ ] **Step 5: Update hooks and delete callers**

- Add `useTransactions` methods: `addTransactionWithSplits(data, splits, dueDate): Promise<{ transactionId: number; financingIds: number[] } | null>`, `getSplitReceivables`, `cancelSplitReceivables`.
- After a successful `addTransactionWithSplits`, run the same `canSendBudgetAlerts`-gated budget check as Task 6 (the split expense still counts toward the category budget). Never let a notification failure turn a successful save into an error.
- Change `deleteTransaction` to return `{ success: boolean; error?: string; financingIds?: number[] }`; `db.deleteTransaction` returns the deleted financing ids.
- `app/cashflow.tsx` and `app/calendar.tsx`: before deleting, call `getSplitReceivables(id)`.
  - If any `paidAmount > 0`, show `Tidak bisa menghapus transaksi: sudah ada pembayaran piutang.` and stop.
  - If linked receivables exist and all are unpaid, show a special confirmation: `Transaksi ini memiliki N piutang split yang belum dibayar. Menghapus transaksi juga menghapus piutang terkait.` Only delete after confirmation.
  - If none, keep the existing confirmation.
  - After a successful delete: `const result = await deleteTransaction(id); if (!result.success) Alert.alert('Gagal', result.error ?? '...'); else for (const id of result.financingIds ?? []) await cancelDueDateReminder(id);`

- [ ] **Step 6: Run tests and typecheck**

Run: `npm test -- split`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add utils/split.ts utils/split.test.ts database/service.ts database/hooks.ts app/cashflow.tsx app/calendar.tsx
git commit -m "feat: add split-bill data layer with integrity guards"
```

---

### Task 11: Split Bill UI + Piutang Integration

**Files:**
- Modify: `app/add_new.tsx`, `app/piutang.tsx`

**Interfaces:**
- Consumes: Task 10 split utils; Task 5 reminder helpers.
- Produces: split section in transaction form; `Split` badge in piutang; reminders per receivable.

- [ ] **Step 1: Add split state to `app/add_new.tsx`**

Only when **creating a new transaction** (`!editId`), `transactionType === 'expense'`, and splits are enabled. Never show the split editor in edit mode — even when the transaction has no splits yet — because `updateTransaction` cannot convert an existing expense into a split without duplicating it:
- `splitEnabled`, `splitMode`, `participants: { name: string; amount: string }[]`, `splitDueDate`, `existingSplits`, `splitsLoading`.

- [ ] **Step 2: Build the split card UI**

- Toggle + description.
- Participant rows with name input and amount input (format rupiah); remove button.
- `+ Tambah teman` (max 20) and `Bagi rata` button.
- `Bagi rata`: `splitEqually(total, participants.length + 1)`; user share = `shares[0]`; fill each participant with `shares[i+1]`.
- Summary lines: total, ditagih ke teman, bagian kamu; red error if `sum > total`.
- Optional due date picker. If filled, require `splitDueDate >= transaction date`; otherwise show `Jatuh tempo tidak boleh sebelum tanggal transaksi.`
- Use `normalizePersonName` on save.

- [ ] **Step 3: Handle save**

- Validate via `validateSplitShares`; if error, Alert and abort.
- If split enabled: `const result = await addTransactionWithSplits(transactionData, splits, splitDueDate || undefined)`; if `result` is null, show the hook error and stay on the form. On success, `for (const financingId of result.financingIds) await scheduleDueDateReminder({ financingId, title: 'Piutang Jatuh Tempo', body: ..., dueDate: splitDueDate })` only when `splitDueDate` is set; alert includes `result.financingIds.length` receivables.
- If not split: existing `addTransaction` path unchanged.

- [ ] **Step 4: Handle edit mode**

- On mount with `editId`, call `getSplitReceivables(Number(editId))`.
- If non-empty: show read-only list (name, amount, status), disable amount/date/type inputs, hide split editor.
- `Batalkan pembagian` button: confirm; call `cancelSplitReceivables`; cancel reminders for each id; set `existingSplits` to `[]`, refetch the transaction, and re-enable fields.
- Save edits only allowed for note/label/image when splits exist; service enforces too.
- If the transaction has no splits: do not show any split editor in edit mode (see Step 1).

- [ ] **Step 5: Add piutang badge**

- In `app/piutang.tsx` card, if `item.sourceTransactionId != null`, show a small `Split` badge next to the status.
- On successful full payment, call `cancelDueDateReminder(item.id)` (same Task 5 pattern).

- [ ] **Step 6: Run tests and typecheck**

Run: `npm test`
Expected: all PASS.

Run: `npx tsc --noEmit 2>&1 | grep -v '^design/'`
Expected: no new errors in touched files.

- [ ] **Step 7: Manual check**

Expense 100.000 split 3 people → receivables 66.666; piutang badges visible; pay one, cancel split blocked; pay all, reminders gone; edit transaction with splits blocked on amount but note editable; delete transaction with payment blocked.

- [ ] **Step 8: Commit**

```bash
git add app/add_new.tsx app/piutang.tsx
git commit -m "feat: add split-bill UI and automatic receivables"
```

---

### Task 12: Forecast Utilities + Service

**Files:**
- Create: `utils/forecast.ts`, `utils/forecast.test.ts`
- Modify: `database/service.ts`, `database/hooks.ts`

**Interfaces:**
- Consumes: `occurrencesThrough` from Task 7; recurring table from Task 8; financing due dates.
- Produces:
  - `ForecastInput`, `ForecastResult`, `calculateForecast(input)`.
  - `db.getBalanceThroughDate(date)`, `db.getForecast(month, year)`.
  - `useAnalytics.getForecast(month, year)`.

- [ ] **Step 1: Write the failing forecast test**

```ts
// utils/forecast.test.ts
import { calculateForecast } from './forecast';

test('calculates projected end-of-month balance', () => {
  const result = calculateForecast({
    recordedBalance: 1_000_000,
    today: '2026-12-12',
    monthEnd: '2026-12-31',
    recurring: [
      { type: 'income', amount: 500_000, nextDueDate: '2026-12-25', frequency: 'monthly', anchorDay: 25, endDate: null },
      { type: 'expense', amount: 200_000, nextDueDate: '2026-12-20', frequency: 'monthly', anchorDay: 20, endDate: null },
    ],
    financing: [
      { type: 'debt', remainingAmount: 100_000, monthlyPayment: 0, paymentType: 'one_time', dueDate: '2026-12-28' },
      { type: 'receivable', remainingAmount: 75_000, monthlyPayment: 0, paymentType: 'one_time', dueDate: '2026-12-30' },
    ],
  });
  expect(result).toEqual({
    recordedBalance: 1_000_000,
    recurringIncome: 500_000,
    recurringExpense: 200_000,
    debtDue: 100_000,
    receivableDue: 75_000,
    projectedBalance: 1_275_000,
  });
});

test('installment uses monthly payment capped by remaining', () => {
  const result = calculateForecast({
    recordedBalance: 0, today: '2026-12-01', monthEnd: '2026-12-31', recurring: [],
    financing: [
      { type: 'debt', remainingAmount: 50_000, monthlyPayment: 200_000, paymentType: 'installment', dueDate: '2026-12-10' },
    ],
  });
  expect(result.debtDue).toBe(50_000);
});

test('does not undercount a daily template left behind for months', () => {
  const result = calculateForecast({
    recordedBalance: 0, today: '2026-12-15', monthEnd: '2026-12-31',
    recurring: [
      { type: 'expense', amount: 100, nextDueDate: '2026-09-01', frequency: 'daily', anchorDay: 1, endDate: null },
    ],
    financing: [],
  });
  // December has 31 days; all 31 occurrences count, not the first 62 days from September.
  expect(result.recurringExpense).toBe(3_100);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- forecast`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement `utils/forecast.ts`**

- Derive `firstDayOfMonth = monthEnd.slice(0, 7) + '-01'`.
- For each recurring template, compute `fromDate = max(nextDueDate, firstDayOfMonth)`. If `nextDueDate < firstDayOfMonth`, advance with `nextOccurrenceOnOrAfter(schedule, firstDayOfMonth)` first. Then sum occurrences through `monthEnd` (max 62). Do **not** start from a `nextDueDate` many months in the past; the 62-cap would stop before the forecast month.
- Sum income/expense.
- Financing with `dueDate != null && dueDate.slice(0, 10) <= monthEnd`; amount = `paymentType === 'installment' ? min(monthlyPayment, remainingAmount) : remainingAmount`.
- Guard non-finite; round 2 decimals; compute projected.

- [ ] **Step 4: Implement service methods**

- `getBalanceThroughDate(date)`: `SUM(CASE WHEN type='income' THEN amount ELSE -amount END) WHERE substr(date, 1, 10) <= ?`. Normalize legacy ISO timestamps; do not use plain `date <= ?` or a last-day transaction made by `addFinancing` can be missed.
- `getForecast(month, year)`:
  - Compute monthEnd using `daysInMonth(year, month)` and pad.
  - `recordedBalance = getBalanceThroughDate(monthEnd)`.
  - `recurring = SELECT * FROM recurring_transactions WHERE isActive = 1`.
  - `financing = SELECT * FROM financing WHERE status IN ('active', 'overdue') AND dueDate IS NOT NULL AND substr(dueDate, 1, 10) <= ?` (pass `monthEnd`). Normalize each `dueDate` to `dueDate.slice(0, 10)` before passing it to the pure function, because legacy rows store ISO timestamps and a lexicographic compare against `YYYY-MM-DD` would exclude a due date on the last day of the month.
  - Map numbers; call `calculateForecast` with `today()`.
- Add `getForecast` to `useAnalytics`.

- [ ] **Step 5: Run tests and typecheck**

Run: `npm test -- forecast recurrence`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add utils/forecast.ts utils/forecast.test.ts database/service.ts database/hooks.ts
git commit -m "feat: add end-of-month forecast calculation"
```

---

### Task 13: Forecast UI

**Files:**
- Modify: `app/rekap.tsx`, `app/home.tsx`

**Interfaces:**
- Consumes: `useAnalytics().getForecast` from Task 12.

- [ ] **Step 1: Add the Rekap card**

- Fetch forecast in the existing effect when selected month/year is current or future (`year > current` or `year === current && month >= currentMonth`).
- Render after the Net Balance card with breakdown and disclaimer per Spec 10.1.
- Hide for past months.

- [ ] **Step 2: Add the Home card**

- In `app/home.tsx`, call `getForecast(currentMonth, currentYear)` on focus.
- Render a compact card after `headerStatus` with projected balance and `Lihat detail →` pushing `/rekap`.
- Handle loading/error quietly; don't block timeline.

- [ ] **Step 3: Run tests and typecheck**

Run: `npm test`
Expected: all PASS.

Run: `npx tsc --noEmit 2>&1 | grep -v '^design/'`
Expected: no new errors in touched files.

- [ ] **Step 4: Manual check**

With recurring and hutang/piutang due this month, verify the breakdown arithmetic matches the spec example. Change a template to pause and verify the number updates on next focus.

- [ ] **Step 5: Commit**

```bash
git add app/rekap.tsx app/home.tsx
git commit -m "feat: show end-of-month forecast on home and rekap"
```

---

### Task 14: Final Verification + Documentation

**Files:**
- Modify: `WALKTHROUGH_FEATURE.md` (add a section for the six features)
- Modify: `docs/superpowers/specs/2026-12-12-cashflowku-feature-expansion.md` only if implementation deviates
- No production code changes beyond fixes found during verification

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: all suites PASS.

- [ ] **Step 2: Type/lint gate**

Run:
```bash
npx tsc --noEmit 2>&1 | grep -v '^design/' > "$TMPDIR/cashflowku-tsc-after.txt" || true
diff -u "$TMPDIR/cashflowku-tsc-baseline.txt" "$TMPDIR/cashflowku-tsc-after.txt" || true
npx expo lint
```
Expected: the diff shows no **new** error locations in touched files; line-number shifts in pre-existing errors are acceptable. Lint errors only pre-existing or unrelated.

- [ ] **Step 3: Safety grep**

Run:
```bash
grep -rn "cancelAllScheduledNotificationsAsync" app components database utils \
  --include='*.ts' --include='*.tsx' | grep -v 'utils/notifications.ts' || true

grep -rnE "fetch\\(|axios|https?://" app components database utils \
  --include='*.ts' --include='*.tsx' \
  --exclude='*.test.ts' --exclude='*.test.tsx' \
  > "$TMPDIR/cashflowku-network-after.txt" || true
diff -u "$TMPDIR/cashflowku-network-baseline.txt" "$TMPDIR/cashflowku-network-after.txt" || true
```
Expected: the first command prints nothing (no caller uses `cancelAllScheduledNotificationsAsync`; only the wrapper in `utils/notifications.ts` may define/export it). The network diff shows no **new** `fetch`, `axios`, or URL lines. Pre-existing links in `explore.tsx`/`icon-symbol.tsx` remain; test files are excluded because the CSV fixture intentionally contains `http://`.

- [ ] **Step 4: Manual smoke test checklist**

- Upgrade v1 DB → all old transactions/categories/budgets/financing intact; pre-v2 backup exists.
- Add transaction with label; filter; restart.
- Export CSV; open in Excel; formula guard works.
- Budget 80/100 notifications; no duplicates after restart.
- Recurring monthly date 31; no duplicates after multiple launches.
- Split 100.000 / 3; pay; cancel guards.
- Forecast arithmetic.
- All features work offline.

- [ ] **Step 5: Update documentation**

Add a `Fitur Baru (Desember 2026)` section to `WALKTHROUGH_FEATURE.md` summarizing the six features and how to test them, including the recurring "on app open" limitation.

- [ ] **Step 6: Commit**

```bash
git add WALKTHROUGH_FEATURE.md docs/superpowers/specs/2026-12-12-cashflowku-feature-expansion.md
git commit -m "docs: document new cashflow features and verification steps"
```

---

## Execution Notes

- **Recommended order:** Tasks 1–14 sequentially. Tasks 2, 5, 7, 10, 12 have dependencies; do not skip ahead.
- **If a migration-related test fails on device:** stop, restore `cashflowku.pre-v2.db`, and do not ship. Never “fix” by deleting the database.
- **If Jest setup is blocked by Expo 58 tooling:** keep the pure util tests runnable via `npx jest`; do not remove tests to make the gate pass.
- **Backup file:** `cashflowku.pre-v2.db` is intentionally retained. Do not add automatic deletion.
- **Split bill edit rule:** amount/date/type are immutable while receivables exist. This is deliberate to keep accounting consistent.
