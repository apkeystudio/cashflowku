<?php
/**
 * Cashflowku - Database Configuration
 * Koneksi ke MySQL menggunakan PDO
 */

// ==================== KONFIGURASI DATABASE ====================

define('DB_HOST', 'localhost');
define('DB_PORT', '3306');
define('DB_NAME', 'cashflowku');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_CHARSET', 'utf8mb4');

// ==================== CORS HEADERS ====================

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=UTF-8');

// Handle preflight request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// ==================== KONEKSI DATABASE ====================

function getConnection(): PDO
{
    static $pdo = null;

    if ($pdo === null) {
        $dsn = "mysql:host=" . DB_HOST . ";port=" . DB_PORT . ";dbname=" . DB_NAME . ";charset=" . DB_CHARSET;

        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES " . DB_CHARSET,
        ];

        try {
            $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        } catch (PDOException $e) {
            sendResponse(500, ['error' => 'Koneksi database gagal: ' . $e->getMessage()]);
            exit();
        }
    }

    return $pdo;
}

// ==================== HELPER FUNCTIONS ====================

/**
 * Kirim response JSON
 */
function sendResponse(int $statusCode, $data): void
{
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit();
}

/**
 * Ambil body request sebagai array
 */
function getRequestBody(): array
{
    $body = file_get_contents('php://input');
    $data = json_decode($body, true);
    return is_array($data) ? $data : [];
}

/**
 * Validasi field wajib dari request
 */
function validateRequired(array $data, array $fields): void
{
    $missing = [];
    foreach ($fields as $field) {
        if (!isset($data[$field]) || $data[$field] === '') {
            $missing[] = $field;
        }
    }
    if (!empty($missing)) {
        sendResponse(400, [
            'error' => 'Field wajib tidak lengkap: ' . implode(', ', $missing)
        ]);
    }
}

/**
 * Dapatkan timestamp saat ini (format ISO)
 */
function now(): string
{
    return date('Y-m-d H:i:s');
}

/**
 * Autentikasi User berdasarkan Token di Header
 * Mengembalikan user_id jika valid, mengirim 401 Unauthorized jika tidak valid
 */
function authenticate(): int
{
    $authHeader = '';
    
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = trim($_SERVER['HTTP_AUTHORIZATION']);
    } elseif (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $authHeader = trim($_SERVER['REDIRECT_HTTP_AUTHORIZATION']);
    } elseif (function_exists('apache_request_headers')) {
        $requestHeaders = apache_request_headers();
        $requestHeaders = array_combine(array_map('ucwords', array_keys($requestHeaders)), array_values($requestHeaders));
        if (isset($requestHeaders['Authorization'])) {
            $authHeader = trim($requestHeaders['Authorization']);
        }
    }
    
    if (empty($authHeader) || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
        sendResponse(401, ['error' => 'Unauthorized: Token tidak ditemukan']);
    }
    
    $token = $matches[1];
    $pdo = getConnection();
    
    $stmt = $pdo->prepare("SELECT id FROM users WHERE token = ?");
    $stmt->execute([$token]);
    $user = $stmt->fetch();
    
    if (!$user) {
        sendResponse(401, ['error' => 'Unauthorized: Token tidak valid']);
    }
    
    return (int) $user['id'];
}
