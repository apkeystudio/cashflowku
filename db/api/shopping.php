<?php
/**
 * API Shopping Lists - Cashflowku
 * Endpoint: /db/api/shopping.php
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? null;

$userId = authenticate();

switch ($method) {
    case 'GET':
        $id = $_GET['id'] ?? null;
        
        try {
            if ($id) {
                // Get detail shopping list & items
                $stmtList = $pdo->prepare("SELECT * FROM shopping_lists WHERE id = ? AND user_id = ?");
                $stmtList->execute([$id, $userId]);
                $list = $stmtList->fetch();
                
                if (!$list) {
                    sendResponse(404, ['error' => 'Daftar belanja tidak ditemukan']);
                }
                
                $stmtItems = $pdo->prepare("SELECT * FROM shopping_items WHERE list_id = ?");
                $stmtItems->execute([$id]);
                $items = $stmtItems->fetchAll();
                
                // convert keys to camelCase if needed, but we return as is and frontend maps it, or map here.
                // let's map it for consistency with frontend expectations
                $mappedList = [
                    'id' => $list['id'],
                    'name' => $list['name'],
                    'totalAmount' => $list['total_amount'],
                    'budget' => $list['budget'],
                    'status' => $list['status'],
                    'createdAt' => $list['created_at'],
                    'updatedAt' => $list['updated_at']
                ];
                
                $mappedItems = array_map(function($item) {
                    return [
                        'id' => $item['id'],
                        'listId' => $item['list_id'],
                        'name' => $item['name'],
                        'description' => $item['description'],
                        'priority' => $item['priority'],
                        'status' => $item['status'],
                        'estimatedPrice' => $item['estimated_price'],
                        'actualPrice' => $item['actual_price'],
                        'quantity' => $item['quantity'],
                        'unit' => $item['unit'],
                        'note' => $item['note'],
                        'createdAt' => $item['created_at']
                    ];
                }, $items);
                
                sendResponse(200, ['status' => 'success', 'data' => ['list' => $mappedList, 'items' => $mappedItems]]);
            } else {
                // Get all lists with counts
                $stmt = $pdo->prepare("
                    SELECT sl.*, 
                           COUNT(si.id) as itemCount,
                           SUM(CASE WHEN si.status = 'bought' THEN 1 ELSE 0 END) as boughtCount
                    FROM shopping_lists sl
                    LEFT JOIN shopping_items si ON sl.id = si.list_id
                    WHERE sl.user_id = ?
                    GROUP BY sl.id
                    ORDER BY sl.created_at DESC
                ");
                $stmt->execute([$userId]);
                
                $lists = [];
                while ($row = $stmt->fetch()) {
                    $lists[] = [
                        'id' => $row['id'],
                        'name' => $row['name'],
                        'totalAmount' => $row['total_amount'],
                        'budget' => $row['budget'],
                        'status' => $row['status'],
                        'createdAt' => $row['created_at'],
                        'updatedAt' => $row['updated_at'],
                        'itemCount' => (int) $row['itemCount'],
                        'boughtCount' => (int) $row['boughtCount']
                    ];
                }
                
                sendResponse(200, ['status' => 'success', 'data' => $lists]);
            }
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'POST':
        $data = getRequestBody();
        
        if ($action === 'add_item') {
            validateRequired($data, ['listId', 'name', 'priority']);
            
            try {
                $stmt = $pdo->prepare("
                    INSERT INTO shopping_items (list_id, name, description, priority, status, estimated_price, quantity, unit, note)
                    VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?)
                ");
                $stmt->execute([
                    $data['listId'],
                    $data['name'],
                    $data['description'] ?? null,
                    $data['priority'],
                    $data['estimatedPrice'] ?? 0,
                    $data['quantity'] ?? 1,
                    $data['unit'] ?? null,
                    $data['note'] ?? null
                ]);
                
                sendResponse(201, ['status' => 'success', 'message' => 'Item ditambahkan', 'data' => ['id' => $pdo->lastInsertId()]]);
            } catch (Exception $e) {
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        } 
        elseif ($action === 'finalize') {
            $listId = $data['listId'] ?? null;
            if (!$listId) {
                sendResponse(400, ['error' => 'listId wajib disertakan']);
            }
            
            try {
                $pdo->beginTransaction();
                
                // Calculate total actual amount
                $stmtTotal = $pdo->prepare("SELECT SUM(actual_price * quantity) as total FROM shopping_items WHERE list_id = ? AND status = 'bought'");
                $stmtTotal->execute([$listId]);
                $totalAmount = (float) $stmtTotal->fetch()['total'];
                
                $now = now();
                $stmtUpdate = $pdo->prepare("UPDATE shopping_lists SET status = 'completed', total_amount = ?, updated_at = ? WHERE id = ?");
                $stmtUpdate->execute([$totalAmount, $now, $listId]);
                
                // Create transaction if requested
                if (isset($data['createTransaction']) && $data['createTransaction'] && $totalAmount > 0 && isset($data['categoryId'])) {
                    $stmtListName = $pdo->prepare("SELECT name FROM shopping_lists WHERE id = ? AND user_id = ?");
                    $stmtListName->execute([$listId, $userId]);
                    $listName = $stmtListName->fetchColumn();
                    
                    $stmtTx = $pdo->prepare("INSERT INTO transactions (user_id, type, amount, category_id, category_name, date, note) VALUES (?, 'expense', ?, ?, ?, ?, ?)");
                    $stmtTx->execute([
                        $userId,
                        $totalAmount,
                        $data['categoryId'],
                        $data['categoryName'],
                        date('Y-m-d'),
                        "Belanja: " . ($listName ?: "Unknown List")
                    ]);
                }
                
                $pdo->commit();
                sendResponse(200, ['status' => 'success', 'message' => 'Daftar belanja diselesaikan']);
            } catch (Exception $e) {
                $pdo->rollBack();
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        }
        else {
            // Create list
            validateRequired($data, ['name']);
            
            try {
                $stmt = $pdo->prepare("INSERT INTO shopping_lists (user_id, name, budget) VALUES (?, ?, ?)");
                $stmt->execute([
                    $userId,
                    $data['name'],
                    $data['budget'] ?? 0
                ]);
                
                sendResponse(201, ['status' => 'success', 'message' => 'Daftar belanja dibuat', 'data' => ['id' => $pdo->lastInsertId()]]);
            } catch (Exception $e) {
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        }
        break;

    case 'PUT':
        $data = getRequestBody();
        $itemId = $_GET['id'] ?? ($data['id'] ?? null);
        
        if (!$itemId) {
            sendResponse(400, ['error' => 'ID item wajib disertakan']);
        }
        
        if ($action === 'update_status') {
            validateRequired($data, ['status']);
            $actualPrice = $data['actualPrice'] ?? null;
            
            try {
                if ($actualPrice !== null) {
                    $stmt = $pdo->prepare("UPDATE shopping_items SET status = ?, actual_price = ? WHERE id = ?");
                    $stmt->execute([$data['status'], $actualPrice, $itemId]);
                } else {
                    $stmt = $pdo->prepare("UPDATE shopping_items SET status = ? WHERE id = ?");
                    $stmt->execute([$data['status'], $itemId]);
                }
                
                sendResponse(200, ['status' => 'success', 'message' => 'Status item diupdate']);
            } catch (Exception $e) {
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        } 
        elseif ($action === 'update_item') {
            try {
                $sets = [];
                $params = [];
                
                $allowedFields = [
                    'name' => 'name', 
                    'priority' => 'priority', 
                    'status' => 'status', 
                    'estimatedPrice' => 'estimated_price', 
                    'actualPrice' => 'actual_price', 
                    'quantity' => 'quantity', 
                    'unit' => 'unit', 
                    'note' => 'note'
                ];
                
                foreach ($allowedFields as $jsonKey => $dbKey) {
                    if (isset($data[$jsonKey])) {
                        $sets[] = "$dbKey = ?";
                        $params[] = $data[$jsonKey];
                    }
                }
                
                if (empty($sets)) {
                    sendResponse(400, ['error' => 'Tidak ada data untuk diupdate']);
                }
                
                $params[] = $itemId;
                $query = "UPDATE shopping_items SET " . implode(', ', $sets) . " WHERE id = ?";
                
                $stmt = $pdo->prepare($query);
                $stmt->execute($params);
                
                sendResponse(200, ['status' => 'success', 'message' => 'Item diupdate']);
            } catch (Exception $e) {
                sendResponse(500, ['error' => $e->getMessage()]);
            }
        }
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) {
            sendResponse(400, ['error' => 'ID wajib disertakan']);
        }
        
        try {
            if ($action === 'delete_list') {
                $pdo->beginTransaction();
                // Check if list belongs to user
                $stmtCheck = $pdo->prepare("SELECT id FROM shopping_lists WHERE id = ? AND user_id = ?");
                $stmtCheck->execute([$id, $userId]);
                if (!$stmtCheck->fetch()) {
                    throw new Exception("List tidak ditemukan atau Anda tidak memiliki akses");
                }
                
                $pdo->prepare("DELETE FROM shopping_items WHERE list_id = ?")->execute([$id]);
                $pdo->prepare("DELETE FROM shopping_lists WHERE id = ? AND user_id = ?")->execute([$id, $userId]);
                $pdo->commit();
                sendResponse(200, ['status' => 'success', 'message' => 'Daftar belanja dihapus']);
            } else { // delete item
                $pdo->prepare("DELETE FROM shopping_items WHERE id = ?")->execute([$id]);
                sendResponse(200, ['status' => 'success', 'message' => 'Item dihapus']);
            }
        } catch (Exception $e) {
            if (isset($pdo) && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    default:
        sendResponse(405, ['error' => 'Method tidak diizinkan']);
        break;
}
