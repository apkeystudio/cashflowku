<?php
/**
 * API Categories - Cashflowku
 * Endpoint: /db/api/categories.php
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];

$userId = authenticate();

switch ($method) {
    case 'GET':
        $type = $_GET['type'] ?? null;
        
        try {
            if ($type && in_array($type, ['income', 'expense'])) {
                $stmt = $pdo->prepare("SELECT * FROM categories WHERE user_id = ? AND type = ? ORDER BY name");
                $stmt->execute([$userId, $type]);
            } else {
                $stmt = $pdo->prepare("SELECT * FROM categories WHERE user_id = ? ORDER BY type, name");
                $stmt->execute([$userId]);
            }
            
            $categories = $stmt->fetchAll();
            sendResponse(200, ['status' => 'success', 'data' => $categories]);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'POST':
        $data = getRequestBody();
        validateRequired($data, ['name', 'type', 'icon', 'color']);
        
        if (!in_array($data['type'], ['income', 'expense'])) {
            sendResponse(400, ['error' => 'Type harus income atau expense']);
        }
        
        try {
            $stmt = $pdo->prepare("INSERT INTO categories (user_id, name, type, icon, color) VALUES (?, ?, ?, ?, ?)");
            $stmt->execute([
                $userId,
                $data['name'],
                $data['type'],
                $data['icon'],
                $data['color']
            ]);
            
            sendResponse(201, [
                'status' => 'success', 
                'message' => 'Kategori berhasil ditambahkan',
                'data' => ['id' => $pdo->lastInsertId()]
            ]);
        } catch (Exception $e) {
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    case 'DELETE':
        $id = $_GET['id'] ?? null;
        if (!$id) {
            sendResponse(400, ['error' => 'ID kategori wajib disertakan']);
        }
        
        try {
            $stmt = $pdo->prepare("DELETE FROM categories WHERE id = ? AND user_id = ?");
            $stmt->execute([$id, $userId]);
            
            sendResponse(200, ['status' => 'success', 'message' => 'Kategori berhasil dihapus']);
        } catch (Exception $e) {
            // Error handling for foreign key constraint
            if ($e->getCode() == 23000) {
                sendResponse(400, ['error' => 'Kategori tidak dapat dihapus karena masih digunakan pada transaksi atau budget']);
            }
            sendResponse(500, ['error' => $e->getMessage()]);
        }
        break;

    default:
        sendResponse(405, ['error' => 'Method tidak diizinkan']);
        break;
}
