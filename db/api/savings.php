<?php
/**
 * API Savings - Cashflowku
 * Endpoint: /db/api/savings.php
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? null;

$userId = authenticate();

switch ($method) {
    case 'GET':
        try {
            $stmt = $pdo->prepare("SELECT * FROM savings WHERE user_id = ? ORDER BY created_at DESC");
            $stmt->execute([$userId]);
            $savings = [];
            while ($row = $stmt->fetch()) {
                $savings[] = [
                    'id' => $row['id'],
                    'name' => $row['name'],
                    'targetAmount' => $row['target_amount'],
                    'currentAmount' => $row['current_amount'],
                    'targetDate' => $row['target_date'],
                    'note' => $row['note'],
                    'icon' => $row['icon'],
                    'color' => $row['color'],
                    'isCompleted' => (bool)$row['is_completed'],
                    'createdAt' => $row['created_at'],
                    'updatedAt' => $row['updated_at']
                ];
            }
            sendResponse(200, ['status' => 'success', 'data' => $savings]);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'POST':
        $data = getRequestBody();
        
        if ($action === 'deposit') {
            // Deposit / Setor Tabungan
            validateRequired($data, ['savingsId', 'amount']);
            
            try {
                $pdo->beginTransaction();
                
                // Insert transaction
                $stmt = $pdo->prepare("INSERT INTO savings_transactions (savings_id, type, amount, date, note) VALUES (?, 'deposit', ?, ?, ?)");
                $stmt->execute([
                    $data['savingsId'],
                    $data['amount'],
                    now(),
                    $data['note'] ?? ''
                ]);
                
                // Update savings amount & check completion
                $stmtUpdate = $pdo->prepare("
                    UPDATE savings 
                    SET current_amount = current_amount + ?, 
                        is_completed = (current_amount + ? >= target_amount)
                    WHERE id = ? AND user_id = ?
                ");
                $stmtUpdate->execute([$data['amount'], $data['amount'], $data['savingsId'], $userId]);
                
                $pdo->commit();
                sendResponse(200, ['status' => 'success', 'message' => 'Deposit berhasil']);
            } catch (Exception $e) {
                $pdo->rollBack();
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        } else {
            // Create new savings
            validateRequired($data, ['name', 'targetAmount']);
            
            try {
                $stmt = $pdo->prepare("INSERT INTO savings (user_id, name, target_amount, target_date, note, icon, color) VALUES (?, ?, ?, ?, ?, ?, ?)");
                $stmt->execute([
                    $userId,
                    $data['name'],
                    $data['targetAmount'],
                    $data['targetDate'] ?? null,
                    $data['note'] ?? '',
                    $data['icon'] ?? '🎯',
                    $data['color'] ?? '#3B82F6'
                ]);
                
                sendResponse(201, [
                    'status' => 'success', 
                    'message' => 'Tabungan berhasil ditambahkan',
                    'data' => ['id' => $pdo->lastInsertId()]
                ]);
            } catch (Exception $e) {
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        }
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) {
            sendResponse(400, ['error' => 'ID tabungan wajib disertakan']);
        }
        
        try {
            $pdo->beginTransaction();
            // Delete transactions first due to foreign key (if not using CASCADE)
            // But we already set ON DELETE CASCADE in migration, so this is just safe fallback
            $pdo->prepare("DELETE FROM savings_transactions WHERE savings_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM savings WHERE id = ? AND user_id = ?")->execute([$id, $userId]);
            $pdo->commit();
            
            sendResponse(200, ['status' => 'success', 'message' => 'Tabungan berhasil dihapus']);
        } catch (Exception $e) {
            $pdo->rollBack();
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    default:
        sendResponse(405, ['error' => 'Method tidak diizinkan']);
        break;
}
