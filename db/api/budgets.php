<?php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/auth.php';

$user = authenticate();
$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $month = isset($_GET['month']) ? (int)$_GET['month'] : (int)date('n');
    $year = isset($_GET['year']) ? (int)$_GET['year'] : (int)date('Y');

    // Get all budgets for the month
    $stmt = $pdo->prepare("SELECT * FROM budgets WHERE user_id = ? AND month = ? AND year = ?");
    $stmt->execute([$user['id'], $month, $year]);
    $budgets = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Get total expenses per category for this month
    $stmtExp = $pdo->prepare("
        SELECT category_name, SUM(amount) as spent 
        FROM transactions 
        WHERE user_id = ? AND type = 'expense' AND MONTH(date) = ? AND YEAR(date) = ?
        GROUP BY category_name
    ");
    $stmtExp->execute([$user['id'], $month, $year]);
    $expenses = $stmtExp->fetchAll(PDO::FETCH_KEY_PAIR);

    // Map spent amounts to budgets
    $result = array_map(function($budget) use ($expenses) {
        $budget['amount'] = (float)$budget['amount'];
        $budget['spent'] = isset($expenses[$budget['category_name']]) ? (float)$expenses[$budget['category_name']] : 0.0;
        return $budget;
    }, $budgets);

    jsonResponse(['status' => 'success', 'data' => $result]);
} 
elseif ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    
    $category_name = $data['categoryName'] ?? '';
    $amount = isset($data['amount']) ? (float)$data['amount'] : 0.0;
    $month = isset($data['month']) ? (int)$data['month'] : (int)date('n');
    $year = isset($data['year']) ? (int)$data['year'] : (int)date('Y');

    if (empty($category_name) || $amount <= 0) {
        jsonResponse(['error' => 'Kategori dan jumlah valid harus diisi'], 400);
    }

    try {
        // Upsert budget (Insert or Update if exists)
        $stmt = $pdo->prepare("
            INSERT INTO budgets (user_id, category_name, amount, month, year) 
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE amount = VALUES(amount), updated_at = CURRENT_TIMESTAMP
        ");
        $stmt->execute([$user['id'], $category_name, $amount, $month, $year]);

        jsonResponse(['status' => 'success', 'message' => 'Anggaran berhasil disimpan']);
    } catch (PDOException $e) {
        jsonResponse(['error' => 'Gagal menyimpan anggaran: ' . $e->getMessage()], 500);
    }
}
elseif ($method === 'DELETE') {
    $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    if ($id <= 0) {
        jsonResponse(['error' => 'ID anggaran tidak valid'], 400);
    }

    try {
        $stmt = $pdo->prepare("DELETE FROM budgets WHERE id = ? AND user_id = ?");
        $stmt->execute([$id, $user['id']]);
        jsonResponse(['status' => 'success', 'message' => 'Anggaran berhasil dihapus']);
    } catch (PDOException $e) {
        jsonResponse(['error' => 'Gagal menghapus anggaran: ' . $e->getMessage()], 500);
    }
} else {
    jsonResponse(['error' => 'Method not allowed'], 405);
}
