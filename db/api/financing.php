<?php
/**
 * API Financing - Cashflowku
 * Endpoint: /db/api/financing.php
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];

$userId = authenticate();

switch ($method) {
    case 'GET':
        $type = $_GET['type'] ?? null;
        
        try {
            if ($type && in_array($type, ['debt', 'receivable'])) {
                $stmt = $pdo->prepare("SELECT * FROM financing WHERE user_id = ? AND type = ? ORDER BY created_at DESC");
                $stmt->execute([$userId, $type]);
            } else {
                $stmt = $pdo->prepare("SELECT * FROM financing WHERE user_id = ? ORDER BY created_at DESC");
                $stmt->execute([$userId]);
            }
            
            $financing = [];
            while ($row = $stmt->fetch()) {
                $financing[] = [
                    'id' => $row['id'],
                    'name' => $row['name'],
                    'type' => $row['type'],
                    'totalAmount' => $row['total_amount'],
                    'paidAmount' => $row['paid_amount'],
                    'remainingAmount' => $row['remaining_amount'],
                    'paymentType' => $row['payment_type'],
                    'tenor' => $row['tenor'],
                    'monthlyPayment' => $row['monthly_payment'],
                    'interestRate' => $row['interest_rate'],
                    'startDate' => $row['start_date'],
                    'dueDate' => $row['due_date'],
                    'creditor' => $row['creditor'],
                    'note' => $row['note'],
                    'status' => $row['status'],
                    'createdAt' => $row['created_at'],
                    'updatedAt' => $row['updated_at']
                ];
            }
            sendResponse(200, ['status' => 'success', 'data' => $financing]);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'POST':
        $data = getRequestBody();
        validateRequired($data, ['name', 'type', 'totalAmount', 'startDate', 'creditor']);
        
        if (!in_array($data['type'], ['debt', 'receivable'])) {
            sendResponse(400, ['error' => 'Type harus debt atau receivable']);
        }
        
        try {
            $pdo->beginTransaction();
            
            $stmt = $pdo->prepare("
                INSERT INTO financing (user_id, name, type, total_amount, remaining_amount, payment_type, tenor, monthly_payment, interest_rate, start_date, due_date, creditor, note) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            
            $stmt->execute([
                $userId,
                $data['name'],
                $data['type'],
                $data['totalAmount'],
                $data['totalAmount'], // remaining = total saat awal
                $data['paymentType'] ?? 'one_time',
                $data['tenor'] ?? 1,
                $data['monthlyPayment'] ?? 0,
                $data['interestRate'] ?? 0,
                $data['startDate'],
                $data['dueDate'] ?? null,
                $data['creditor'],
                $data['note'] ?? ''
            ]);
            
            $id = $pdo->lastInsertId();
            
            // Check if we need to auto-create transaction
            if (isset($data['createTransaction']) && $data['createTransaction'] && isset($data['categoryId']) && isset($data['categoryName'])) {
                $txType = $data['type'] === 'debt' ? 'income' : 'expense';
                $txNote = ($data['type'] === 'debt' ? 'Pinjaman' : 'Piutang') . ': ' . $data['name'] . ' (' . $data['creditor'] . ')';
                
                $stmtTx = $pdo->prepare("INSERT INTO transactions (user_id, type, amount, category_id, category_name, date, note) VALUES (?, ?, ?, ?, ?, ?, ?)");
                $stmtTx->execute([
                    $userId,
                    $txType,
                    $data['totalAmount'],
                    $data['categoryId'],
                    $data['categoryName'],
                    $data['startDate'],
                    $txNote
                ]);
            }
            
            $pdo->commit();
            sendResponse(201, [
                'status' => 'success', 
                'message' => 'Pembiayaan berhasil ditambahkan',
                'data' => ['id' => $id]
            ]);
        } catch (Exception $e) {
            $pdo->rollBack();
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    default:
        sendResponse(405, ['error' => 'Method tidak diizinkan']);
        break;
}
