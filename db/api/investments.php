<?php
/**
 * API Investments - Cashflowku
 * Endpoint: /db/api/investments.php
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? null;

$userId = authenticate();

switch ($method) {
    case 'GET':
        try {
            $stmt = $pdo->prepare("SELECT * FROM investments WHERE user_id = ? ORDER BY created_at DESC");
            $stmt->execute([$userId]);
            $investments = [];
            while ($row = $stmt->fetch()) {
                $investments[] = [
                    'id' => $row['id'],
                    'name' => $row['name'],
                    'type' => $row['type'],
                    'symbol' => $row['symbol'],
                    'buyPrice' => $row['buy_price'],
                    'currentPrice' => $row['current_price'],
                    'quantity' => $row['quantity'],
                    'totalValue' => $row['total_value'],
                    'profitLoss' => $row['profit_loss'],
                    'profitLossPercent' => $row['profit_loss_percent'],
                    'buyDate' => $row['buy_date'],
                    'note' => $row['note'],
                    'status' => $row['status'],
                    'createdAt' => $row['created_at'],
                    'updatedAt' => $row['updated_at']
                ];
            }
            sendResponse(200, ['status' => 'success', 'data' => $investments]);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'POST':
        $data = getRequestBody();
        
        if ($action === 'sell') {
            // Jual Investasi
            $id = $_GET['id'] ?? ($data['id'] ?? null);
            if (!$id) {
                sendResponse(400, ['error' => 'ID investasi wajib disertakan']);
            }
            
            validateRequired($data, ['sellPrice', 'quantity', 'date']);
            
            try {
                $pdo->beginTransaction();
                
                // Ambil data investasi
                $stmt = $pdo->prepare("SELECT * FROM investments WHERE id = ? AND user_id = ?");
                $stmt->execute([$id, $userId]);
                $investment = $stmt->fetch();
                
                if (!$investment) {
                    throw new Exception("Investasi tidak ditemukan");
                }
                
                $newQuantity = $investment['quantity'] - $data['quantity'];
                $totalSellValue = $data['sellPrice'] * $data['quantity'];
                
                if ($newQuantity <= 0) {
                    $stmtUpdate = $pdo->prepare("UPDATE investments SET quantity = 0, total_value = 0, status = 'sold' WHERE id = ?");
                    $stmtUpdate->execute([$id]);
                } else {
                    $newTotalValue = $newQuantity * $data['sellPrice'];
                    $stmtUpdate = $pdo->prepare("UPDATE investments SET quantity = ?, current_price = ?, total_value = ? WHERE id = ?");
                    $stmtUpdate->execute([$newQuantity, $data['sellPrice'], $newTotalValue, $id]);
                }
                
                // Auto create transaction for income
                if (isset($data['createTransaction']) && $data['createTransaction'] && isset($data['categoryId']) && isset($data['categoryName'])) {
                    $note = "Investasi: Jual " . $investment['name'] . " (" . $data['quantity'] . " unit @ " . $data['sellPrice'] . ")";
                    $stmtTx = $pdo->prepare("INSERT INTO transactions (user_id, type, amount, category_id, category_name, date, note) VALUES (?, 'income', ?, ?, ?, ?, ?)");
                    $stmtTx->execute([
                        $userId,
                        $totalSellValue,
                        $data['categoryId'],
                        $data['categoryName'],
                        $data['date'],
                        $note
                    ]);
                }
                
                $pdo->commit();
                sendResponse(200, ['status' => 'success', 'message' => 'Investasi berhasil dijual']);
            } catch (Exception $e) {
                $pdo->rollBack();
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        } else {
            // Tambah Investasi Baru
            validateRequired($data, ['name', 'type', 'buyPrice', 'quantity', 'buyDate']);
            
            try {
                $pdo->beginTransaction();
                
                $totalValue = $data['buyPrice'] * $data['quantity'];
                
                $stmt = $pdo->prepare("
                    INSERT INTO investments (user_id, name, type, symbol, buy_price, current_price, quantity, total_value, buy_date, note)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ");
                $stmt->execute([
                    $userId,
                    $data['name'],
                    $data['type'],
                    $data['symbol'] ?? null,
                    $data['buyPrice'],
                    $data['buyPrice'], // current = buy price at first
                    $data['quantity'],
                    $totalValue,
                    $data['buyDate'],
                    $data['note'] ?? ''
                ]);
                
                $id = $pdo->lastInsertId();
                
                // Auto create transaction for expense
                if (isset($data['createTransaction']) && $data['createTransaction'] && isset($data['categoryId']) && isset($data['categoryName'])) {
                    $note = "Investasi: Beli " . $data['name'] . " (" . $data['quantity'] . " unit @ " . $data['buyPrice'] . ")";
                    $stmtTx = $pdo->prepare("INSERT INTO transactions (user_id, type, amount, category_id, category_name, date, note) VALUES (?, 'expense', ?, ?, ?, ?, ?)");
                    $stmtTx->execute([
                        $userId,
                        $totalValue,
                        $data['categoryId'],
                        $data['categoryName'],
                        $data['buyDate'],
                        $note
                    ]);
                }
                
                $pdo->commit();
                sendResponse(201, [
                    'status' => 'success', 
                    'message' => 'Investasi berhasil ditambahkan',
                    'data' => ['id' => $id]
                ]);
            } catch (Exception $e) {
                $pdo->rollBack();
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        }
        break;

    default:
        sendResponse(405, ['error' => 'Method tidak diizinkan']);
        break;
}
