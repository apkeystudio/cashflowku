<?php
/**
 * API Sync - Cashflowku
 * Endpoint: /db/api/sync.php
 * Menerima file cashflowku.db (SQLite) dan memigrasikan datanya ke MySQL untuk user yang login.
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$userId = authenticate();
$method = $_SERVER['REQUEST_METHOD'];

if ($method !== 'POST') {
    sendResponse(405, ['error' => 'Method tidak diizinkan']);
}

if (!isset($_FILES['database']) || $_FILES['database']['error'] !== UPLOAD_ERR_OK) {
    sendResponse(400, ['error' => 'File database tidak ditemukan atau gagal diunggah']);
}

$tmpPath = $_FILES['database']['tmp_name'];

function parseDate($dateStr) {
    if (empty($dateStr)) return date('Y-m-d H:i:s');
    $ts = strtotime($dateStr);
    return $ts ? date('Y-m-d H:i:s', $ts) : date('Y-m-d H:i:s');
}

function parseDateNullable($dateStr) {
    if (empty($dateStr)) return null;
    $ts = strtotime($dateStr);
    return $ts ? date('Y-m-d H:i:s', $ts) : null;
}

function parseDateOnly($dateStr) {
    if (empty($dateStr)) return date('Y-m-d');
    $ts = strtotime($dateStr);
    return $ts ? date('Y-m-d', $ts) : date('Y-m-d');
}

function parseDateOnlyNullable($dateStr) {
    if (empty($dateStr)) return null;
    $ts = strtotime($dateStr);
    return $ts ? date('Y-m-d', $ts) : null;
}

try {
    // 1. Konek ke SQLite File
    $sqliteDb = new PDO('sqlite:' . $tmpPath);
    $sqliteDb->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $sqliteDb->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    
    $pdo->beginTransaction();
    
    // 2. Hapus data lama user di MySQL (Replace mode)
    $pdo->prepare("DELETE FROM transactions WHERE user_id = ?")->execute([$userId]);
    $pdo->prepare("DELETE FROM categories WHERE user_id = ?")->execute([$userId]);
    $pdo->prepare("DELETE FROM savings_transactions WHERE savings_id IN (SELECT id FROM savings WHERE user_id = ?)")->execute([$userId]);
    $pdo->prepare("DELETE FROM savings WHERE user_id = ?")->execute([$userId]);
    $pdo->prepare("DELETE FROM financing WHERE user_id = ?")->execute([$userId]);
    $pdo->prepare("DELETE FROM investments WHERE user_id = ?")->execute([$userId]);
    $pdo->prepare("DELETE FROM shopping_items WHERE list_id IN (SELECT id FROM shopping_lists WHERE user_id = ?)")->execute([$userId]);
    $pdo->prepare("DELETE FROM shopping_lists WHERE user_id = ?")->execute([$userId]);
    
    // 3. Migrasi Categories
    $categoryMap = []; // sqlite_id => mysql_id
    $sqliteCats = $sqliteDb->query("SELECT * FROM categories")->fetchAll();
    $stmtInsCat = $pdo->prepare("INSERT INTO categories (user_id, name, type, icon, color, created_at) VALUES (?, ?, ?, ?, ?, ?)");
    foreach ($sqliteCats as $cat) {
        $stmtInsCat->execute([
            $userId, 
            $cat['name'], 
            $cat['type'], 
            $cat['icon'], 
            $cat['color'], 
            parseDate($cat['createdAt'])
        ]);
        $categoryMap[$cat['id']] = $pdo->lastInsertId();
    }
    
    // 4. Migrasi Transactions
    $sqliteTrans = $sqliteDb->query("SELECT * FROM transactions")->fetchAll();
    $stmtInsTrans = $pdo->prepare("
        INSERT INTO transactions (user_id, type, amount, category_id, category_name, date, note, image_uri, created_at, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($sqliteTrans as $tr) {
        $mappedCatId = $categoryMap[$tr['categoryId']] ?? 0;
        if ($mappedCatId === 0) continue; // Skip jika category tidak valid
        
        $stmtInsTrans->execute([
            $userId,
            $tr['type'],
            $tr['amount'],
            $mappedCatId,
            $tr['categoryName'],
            parseDateOnly($tr['date']),
            $tr['note'],
            $tr['imageUri'] ?? null,
            parseDate($tr['createdAt']),
            parseDate($tr['updatedAt'])
        ]);
    }
    
    // 5. Migrasi Savings
    $savingsMap = [];
    $sqliteSav = $sqliteDb->query("SELECT * FROM savings")->fetchAll();
    $stmtInsSav = $pdo->prepare("
        INSERT INTO savings (user_id, name, target_amount, current_amount, target_date, note, icon, color, is_completed, created_at, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($sqliteSav as $sav) {
        $stmtInsSav->execute([
            $userId,
            $sav['name'],
            $sav['targetAmount'],
            $sav['currentAmount'] ?? 0,
            parseDateNullable($sav['targetDate']),
            $sav['note'],
            $sav['icon'] ?? '🎯',
            $sav['color'] ?? '#3B82F6',
            $sav['isCompleted'] ?? 0,
            parseDate($sav['createdAt']),
            parseDate($sav['updatedAt'])
        ]);
        $savingsMap[$sav['id']] = $pdo->lastInsertId();
    }
    
    // 6. Migrasi Savings Transactions
    $sqliteSavTr = $sqliteDb->query("SELECT * FROM savings_transactions")->fetchAll();
    $stmtInsSavTr = $pdo->prepare("
        INSERT INTO savings_transactions (savings_id, type, amount, date, note, created_at) 
        VALUES (?, ?, ?, ?, ?, ?)
    ");
    foreach ($sqliteSavTr as $st) {
        $mappedSavId = $savingsMap[$st['savingsId']] ?? 0;
        if ($mappedSavId === 0) continue;
        
        $stmtInsSavTr->execute([
            $mappedSavId,
            $st['type'],
            $st['amount'],
            parseDateOnly($st['date']),
            $st['note'],
            parseDate($st['createdAt'])
        ]);
    }
    
    // 7. Migrasi Financing
    $sqliteFin = $sqliteDb->query("SELECT * FROM financing")->fetchAll();
    $stmtInsFin = $pdo->prepare("
        INSERT INTO financing (user_id, name, type, total_amount, paid_amount, remaining_amount, payment_type, tenor, monthly_payment, interest_rate, start_date, due_date, creditor, note, status, created_at, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($sqliteFin as $fin) {
        $stmtInsFin->execute([
            $userId,
            $fin['name'],
            $fin['type'],
            $fin['totalAmount'],
            $fin['paidAmount'] ?? 0,
            $fin['remainingAmount'],
            $fin['paymentType'] ?? 'one_time',
            $fin['tenor'] ?? 1,
            $fin['monthlyPayment'] ?? 0,
            $fin['interestRate'] ?? 0,
            parseDateOnly($fin['startDate']),
            parseDateOnlyNullable($fin['dueDate']),
            $fin['creditor'],
            $fin['note'],
            $fin['status'] ?? 'active',
            parseDate($fin['createdAt']),
            parseDate($fin['updatedAt'])
        ]);
    }
    
    // 8. Migrasi Investments
    $sqliteInv = $sqliteDb->query("SELECT * FROM investments")->fetchAll();
    $stmtInsInv = $pdo->prepare("
        INSERT INTO investments (user_id, name, type, symbol, buy_price, current_price, quantity, total_value, profit_loss, profit_loss_percent, buy_date, note, status, created_at, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($sqliteInv as $inv) {
        $stmtInsInv->execute([
            $userId,
            $inv['name'],
            $inv['type'],
            $inv['symbol'],
            $inv['buyPrice'],
            $inv['currentPrice'],
            $inv['quantity'],
            $inv['totalValue'],
            $inv['profitLoss'] ?? 0,
            $inv['profitLossPercent'] ?? 0,
            parseDateOnly($inv['buyDate']),
            $inv['note'],
            $inv['status'] ?? 'active',
            parseDate($inv['createdAt']),
            parseDate($inv['updatedAt'])
        ]);
    }
    
    // 9. Migrasi Shopping Lists
    $shoppingMap = [];
    $sqliteShop = $sqliteDb->query("SELECT * FROM shopping_lists")->fetchAll();
    $stmtInsShop = $pdo->prepare("
        INSERT INTO shopping_lists (user_id, name, total_amount, budget, status, created_at, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($sqliteShop as $sl) {
        $stmtInsShop->execute([
            $userId,
            $sl['name'],
            $sl['totalAmount'] ?? 0,
            $sl['budget'] ?? 0,
            $sl['status'] ?? 'draft',
            parseDate($sl['createdAt']),
            parseDate($sl['updatedAt'])
        ]);
        $shoppingMap[$sl['id']] = $pdo->lastInsertId();
    }
    
    // 10. Migrasi Shopping Items
    $sqliteShopItm = $sqliteDb->query("SELECT * FROM shopping_items")->fetchAll();
    $stmtInsShopItm = $pdo->prepare("
        INSERT INTO shopping_items (list_id, name, description, priority, status, estimated_price, actual_price, quantity, unit, note, created_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($sqliteShopItm as $si) {
        $mappedSlId = $shoppingMap[$si['listId']] ?? 0;
        if ($mappedSlId === 0) continue;
        
        $stmtInsShopItm->execute([
            $mappedSlId,
            $si['name'],
            $si['description'],
            $si['priority'] ?? 'necessary',
            $si['status'] ?? 'pending',
            $si['estimatedPrice'] ?? 0,
            $si['actualPrice'] ?? 0,
            $si['quantity'] ?? 1,
            $si['unit'],
            $si['note'],
            parseDate($si['createdAt'])
        ]);
    }
    
    $pdo->commit();
    sendResponse(200, [
        'status' => 'success',
        'message' => 'Sinkronisasi database berhasil. Seluruh data lama Anda telah diunggah.'
    ]);
    
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    sendResponse(500, ['error' => 'Gagal membaca atau memigrasi database SQLite: ' . $e->getMessage()]);
}
