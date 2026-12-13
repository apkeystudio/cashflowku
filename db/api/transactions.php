<?php
/**
 * API Transactions - Cashflowku
 * Endpoint: /db/api/transactions.php
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];

$userId = authenticate();

switch ($method) {
    case 'GET':
        $type = $_GET['type'] ?? null;
        $startDate = $_GET['startDate'] ?? null;
        $endDate = $_GET['endDate'] ?? null;
        $categoryId = $_GET['categoryId'] ?? null;
        $search = $_GET['search'] ?? null;
        $sortBy = $_GET['sortBy'] ?? 'date_desc';
        
        $query = "SELECT * FROM transactions WHERE user_id = ?";
        $params = [$userId];
        
        if ($type) {
            $query .= " AND type = ?";
            $params[] = $type;
        }
        if ($startDate && $endDate) {
            $query .= " AND date >= ? AND date <= ?";
            $params[] = $startDate;
            $params[] = $endDate;
        }
        if ($categoryId) {
            $query .= " AND category_id = ?";
            $params[] = $categoryId;
        }
        if ($search) {
            $query .= " AND (note LIKE ? OR category_name LIKE ?)";
            $searchParam = "%{$search}%";
            $params[] = $searchParam;
            $params[] = $searchParam;
        }
        
        // Handle sorting
        switch ($sortBy) {
            case 'date_asc':
                $query .= " ORDER BY date ASC, id ASC";
                break;
            case 'amount_desc':
                $query .= " ORDER BY amount DESC, date DESC";
                break;
            case 'amount_asc':
                $query .= " ORDER BY amount ASC, date DESC";
                break;
            case 'date_desc':
            default:
                $query .= " ORDER BY date DESC, id DESC";
                break;
        }
        
        try {
            $stmt = $pdo->prepare($query);
            $stmt->execute($params);
            
            // Map snake_case to camelCase for frontend compatibility
            $transactions = [];
            while ($row = $stmt->fetch()) {
                $transactions[] = [
                    'id' => $row['id'],
                    'type' => $row['type'],
                    'amount' => $row['amount'],
                    'categoryId' => $row['category_id'],
                    'categoryName' => $row['category_name'],
                    'date' => $row['date'],
                    'note' => $row['note'],
                    'imageUri' => $row['image_uri'],
                    'createdAt' => $row['created_at'],
                    'updatedAt' => $row['updated_at']
                ];
            }
            
            sendResponse(200, ['status' => 'success', 'data' => $transactions]);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'POST':
        $data = getRequestBody();
        validateRequired($data, ['type', 'amount', 'categoryId', 'categoryName', 'date']);
        
        try {
            $stmt = $pdo->prepare("INSERT INTO transactions (user_id, type, amount, category_id, category_name, date, note, image_uri) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $userId,
                $data['type'],
                $data['amount'],
                $data['categoryId'],
                $data['categoryName'],
                $data['date'],
                $data['note'] ?? null,
                $data['imageUri'] ?? null
            ]);
            
            sendResponse(201, [
                'status' => 'success', 
                'message' => 'Transaksi berhasil ditambahkan',
                'data' => ['id' => $pdo->lastInsertId()]
            ]);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'PUT':
        $data = getRequestBody();
        $id = $_GET['id'] ?? ($data['id'] ?? null);
        
        if (!$id) {
            sendResponse(400, ['error' => 'ID transaksi wajib disertakan']);
        }
        
        validateRequired($data, ['type', 'amount', 'categoryId', 'categoryName', 'date']);
        
        try {
            $stmt = $pdo->prepare("UPDATE transactions SET type = ?, amount = ?, category_id = ?, category_name = ?, date = ?, note = ?, image_uri = ? WHERE id = ? AND user_id = ?");
            $stmt->execute([
                $data['type'],
                $data['amount'],
                $data['categoryId'],
                $data['categoryName'],
                $data['date'],
                $data['note'] ?? null,
                $data['imageUri'] ?? null,
                $id,
                $userId
            ]);
            
            sendResponse(200, ['status' => 'success', 'message' => 'Transaksi berhasil diupdate']);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) {
            sendResponse(400, ['error' => 'ID transaksi wajib disertakan']);
        }
        
        try {
            $stmt = $pdo->prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?");
            $stmt->execute([$id, $userId]);
            
            sendResponse(200, ['status' => 'success', 'message' => 'Transaksi berhasil dihapus']);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    default:
        sendResponse(405, ['error' => 'Method tidak diizinkan']);
        break;
}
