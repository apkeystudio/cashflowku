<?php
/**
 * API Auth - Cashflowku
 * Endpoint: /db/api/auth.php
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? null;

if ($method !== 'POST') {
    sendResponse(405, ['error' => 'Method tidak diizinkan']);
}

$data = getRequestBody();

if ($action === 'register') {
    validateRequired($data, ['name', 'email', 'password']);
    
    $name = trim($data['name']);
    $email = trim(strtolower($data['email']));
    $password = $data['password'];
    
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        sendResponse(400, ['error' => 'Format email tidak valid']);
    }
    
    if (strlen($password) < 6) {
        sendResponse(400, ['error' => 'Password minimal 6 karakter']);
    }
    
    try {
        // Cek email duplikat
        $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            sendResponse(400, ['error' => 'Email sudah terdaftar']);
        }
        
        $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
        
        // Buat user
        $stmt = $pdo->prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?)");
        $stmt->execute([$name, $email, $hashedPassword]);
        
        $userId = $pdo->lastInsertId();
        
        // Buat token sederhana
        $token = bin2hex(random_bytes(32));
        $pdo->prepare("UPDATE users SET token = ? WHERE id = ?")->execute([$token, $userId]);
        
        // Seed default categories
        $incomeCategories = [
            ['Gaji',       'income', 'Briefcase',   '#3B82F6'],
            ['Bonus',      'income', 'Gift',        '#9333EA'],
            ['Investasi',  'income', 'TrendingUp',  '#10B981'],
            ['Freelance',  'income', 'DollarSign',  '#F97316'],
            ['Dividen',    'income', 'PieChart',    '#06B6D4'],
            ['Penjualan',  'income', 'ShoppingBag', '#EC4899'],
            ['Lainnya',    'income', 'Wallet',      '#64748B'],
        ];

        $expenseCategories = [
            ['Belanja',        'expense', 'ShoppingBag',   '#F43F5E'],
            ['Makanan',        'expense', 'Coffee',        '#F59E0B'],
            ['Transportasi',   'expense', 'Car',           '#6366F1'],
            ['Tempat Tinggal', 'expense', 'Home',          '#14B8A6'],
            ['Tagihan',        'expense', 'Zap',           '#EAB308'],
            ['Pulsa & Data',   'expense', 'Smartphone',    '#0EA5E9'],
            ['Kesehatan',      'expense', 'Heart',         '#EF4444'],
            ['Hiburan',        'expense', 'Gamepad2',      '#8B5CF6'],
            ['Pendidikan',     'expense', 'GraduationCap', '#059669'],
            ['Donasi',         'expense', 'HandHeart',     '#EC4899'],
            ['Lainnya',        'expense', 'Wallet',        '#64748B'],
        ];

        $stmtCat = $pdo->prepare("INSERT INTO categories (user_id, name, type, icon, color) VALUES (?, ?, ?, ?, ?)");
        foreach (array_merge($incomeCategories, $expenseCategories) as $cat) {
            $stmtCat->execute([$userId, $cat[0], $cat[1], $cat[2], $cat[3]]);
        }
        
        sendResponse(201, [
            'status' => 'success',
            'message' => 'Registrasi berhasil',
            'data' => [
                'user' => [
                    'id' => $userId,
                    'name' => $name,
                    'email' => $email
                ],
                'token' => $token
            ]
        ]);
        
    } catch (Exception $e) {
        sendResponse(500, ['error' => $e->getMessage()]);
    }

} elseif ($action === 'login') {
    validateRequired($data, ['email', 'password']);
    
    $email = trim(strtolower($data['email']));
    $password = $data['password'];
    
    try {
        $stmt = $pdo->prepare("SELECT id, name, email, password FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch();
        
        if (!$user || !password_verify($password, $user['password'])) {
            sendResponse(401, ['error' => 'Email atau password salah']);
        }
        
        // Buat/Update token
        $token = bin2hex(random_bytes(32));
        $pdo->prepare("UPDATE users SET token = ? WHERE id = ?")->execute([$token, $user['id']]);
        
        sendResponse(200, [
            'status' => 'success',
            'message' => 'Login berhasil',
            'data' => [
                'user' => [
                    'id' => $user['id'],
                    'name' => $user['name'],
                    'email' => $user['email']
                ],
                'token' => $token
            ]
        ]);
        
    } catch (Exception $e) {
        sendResponse(500, ['error' => $e->getMessage()]);
    }
} else {
    sendResponse(400, ['error' => 'Action tidak valid']);
}
