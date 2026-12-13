<?php
/**
 * Cashflowku - Migrasi Database (PHP Native / MySQL)
 * Mendukung Multi-User (Authentication)
 * 
 * Cara pakai:
 *   php migrate.php
 *   atau akses via browser: http://localhost/Cashflowku/db/migrate.php
 */

require_once __DIR__ . '/config.php';

$pdo = getConnection();

echo "=== Cashflowku Database Migration ===\n\n";

// ==================== 0. USERS ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS users (
        id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(100)    NOT NULL,
        email       VARCHAR(100)    NOT NULL UNIQUE,
        password    VARCHAR(255)    NOT NULL,
        token       VARCHAR(255)    DEFAULT NULL,
        created_at  TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
        updated_at  TIMESTAMP       DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        
        INDEX idx_users_token (token)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'users' dibuat\n";

// Helper for adding user_id to existing tables if needed (simplification: we assume fresh tables for now, 
// if tables exist, we should ideally alter them. We'll use a brute-force approach to drop and recreate for dev, 
// OR just add it if column doesn't exist).
// Let's add user_id to all creation scripts.

// ==================== 1. CATEGORIES ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS categories (
        id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id     BIGINT UNSIGNED NOT NULL,
        name        VARCHAR(100)    NOT NULL,
        type        ENUM('income', 'expense') NOT NULL,
        icon        VARCHAR(50)     NOT NULL,
        color       VARCHAR(20)     NOT NULL,
        created_at  TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,

        INDEX idx_categories_user (user_id),
        INDEX idx_categories_type (type),
        CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'categories' dibuat\n";

// ==================== 2. TRANSACTIONS ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS transactions (
        id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id         BIGINT UNSIGNED NOT NULL,
        type            ENUM('income', 'expense') NOT NULL,
        amount          DECIMAL(15,2)   NOT NULL,
        category_id     BIGINT UNSIGNED NOT NULL,
        category_name   VARCHAR(100)    NOT NULL,
        date            DATE            NOT NULL,
        note            TEXT            DEFAULT NULL,
        image_uri       VARCHAR(500)    DEFAULT NULL,
        created_at      TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
        updated_at      TIMESTAMP       DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

        INDEX idx_transactions_user (user_id),
        INDEX idx_transactions_date (date),
        INDEX idx_transactions_type (type),
        CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_transactions_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'transactions' dibuat\n";

// ==================== 3. SAVINGS ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS savings (
        id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id         BIGINT UNSIGNED NOT NULL,
        name            VARCHAR(150)    NOT NULL,
        target_amount   DECIMAL(15,2)   NOT NULL,
        current_amount  DECIMAL(15,2)   DEFAULT 0.00,
        target_date     DATE            DEFAULT NULL,
        note            TEXT            DEFAULT NULL,
        icon            VARCHAR(20)     DEFAULT '🎯',
        color           VARCHAR(20)     DEFAULT '#3B82F6',
        is_completed    TINYINT(1)      DEFAULT 0,
        created_at      TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
        updated_at      TIMESTAMP       DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        
        INDEX idx_savings_user (user_id),
        CONSTRAINT fk_savings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'savings' dibuat\n";

// ==================== 4. SAVINGS_TRANSACTIONS ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS savings_transactions (
        id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        savings_id  BIGINT UNSIGNED NOT NULL,
        type        ENUM('deposit', 'withdraw') NOT NULL,
        amount      DECIMAL(15,2)   NOT NULL,
        date        DATE            NOT NULL,
        note        TEXT            DEFAULT NULL,
        created_at  TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,

        INDEX idx_savings_tx_savings (savings_id),
        CONSTRAINT fk_savings_tx_savings FOREIGN KEY (savings_id) REFERENCES savings(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'savings_transactions' dibuat\n";

// ==================== 5. FINANCING ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS financing (
        id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id          BIGINT UNSIGNED NOT NULL,
        name             VARCHAR(150)    NOT NULL,
        type             ENUM('debt', 'receivable') NOT NULL,
        total_amount     DECIMAL(15,2)   NOT NULL,
        paid_amount      DECIMAL(15,2)   DEFAULT 0.00,
        remaining_amount DECIMAL(15,2)   NOT NULL,
        payment_type     ENUM('one_time', 'installment') DEFAULT 'one_time',
        tenor            INT UNSIGNED    DEFAULT 1,
        monthly_payment  DECIMAL(15,2)   DEFAULT 0.00,
        interest_rate    DECIMAL(5,2)    DEFAULT 0.00,
        start_date       DATE            NOT NULL,
        due_date         DATE            DEFAULT NULL,
        creditor         VARCHAR(150)    NOT NULL,
        note             TEXT            DEFAULT NULL,
        status           ENUM('active', 'completed', 'overdue') DEFAULT 'active',
        created_at       TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
        updated_at       TIMESTAMP       DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

        INDEX idx_financing_user (user_id),
        INDEX idx_financing_type (type),
        CONSTRAINT fk_financing_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'financing' dibuat\n";

// ==================== 7. INVESTMENTS ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS investments (
        id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id             BIGINT UNSIGNED NOT NULL,
        name                VARCHAR(150)    NOT NULL,
        type                VARCHAR(50)     NOT NULL,
        symbol              VARCHAR(20)     DEFAULT NULL,
        buy_price           DECIMAL(15,2)   NOT NULL,
        current_price       DECIMAL(15,2)   NOT NULL,
        quantity            DECIMAL(15,4)   NOT NULL,
        total_value         DECIMAL(15,2)   NOT NULL,
        profit_loss         DECIMAL(15,2)   DEFAULT 0.00,
        profit_loss_percent DECIMAL(8,2)    DEFAULT 0.00,
        buy_date            DATE            NOT NULL,
        note                TEXT            DEFAULT NULL,
        status              ENUM('active', 'sold') DEFAULT 'active',
        created_at          TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
        updated_at          TIMESTAMP       DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

        INDEX idx_investments_user (user_id),
        CONSTRAINT fk_investments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'investments' dibuat\n";

// ==================== 9. SHOPPING_LISTS ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS shopping_lists (
        id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id     BIGINT UNSIGNED NOT NULL,
        name        VARCHAR(150)    NOT NULL,
        total_amount DECIMAL(15,2)  DEFAULT 0.00,
        budget      DECIMAL(15,2)   DEFAULT 0.00,
        status      ENUM('draft', 'completed') DEFAULT 'draft',
        created_at  TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
        updated_at  TIMESTAMP       DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        
        INDEX idx_shop_lists_user (user_id),
        CONSTRAINT fk_shop_lists_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'shopping_lists' dibuat\n";

// ==================== 10. SHOPPING_ITEMS ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS shopping_items (
        id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        list_id         BIGINT UNSIGNED NOT NULL,
        name            VARCHAR(150)    NOT NULL,
        description     TEXT            DEFAULT NULL,
        priority        ENUM('urgent', 'necessary', 'optional') DEFAULT 'necessary',
        status          ENUM('pending', 'bought', 'unavailable', 'skipped') DEFAULT 'pending',
        estimated_price DECIMAL(15,2)   DEFAULT 0.00,
        actual_price    DECIMAL(15,2)   DEFAULT 0.00,
        quantity        DECIMAL(10,2)   DEFAULT 1.00,
        unit            VARCHAR(20)     DEFAULT NULL,
        note            TEXT            DEFAULT NULL,
        created_at      TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,

        INDEX idx_shop_items_list (list_id),
        CONSTRAINT fk_shop_items_list FOREIGN KEY (list_id) REFERENCES shopping_lists(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'shopping_items' dibuat\n";

// ==================== 11. BUDGETS ====================

$pdo->exec("
    CREATE TABLE IF NOT EXISTS budgets (
        id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id         BIGINT UNSIGNED NOT NULL,
        category_name   VARCHAR(100)    NOT NULL,
        amount          DECIMAL(15,2)   NOT NULL,
        month           INT UNSIGNED    NOT NULL,
        year            INT UNSIGNED    NOT NULL,
        created_at      TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
        updated_at      TIMESTAMP       DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

        INDEX idx_budgets_user (user_id),
        INDEX idx_budgets_period (month, year),
        CONSTRAINT fk_budgets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE KEY unique_budget (user_id, category_name, month, year)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
");
echo "[OK] Tabel 'budgets' dibuat\n";

// Function to add user_id to tables that already exist
$tables = ['categories', 'transactions', 'savings', 'financing', 'investments', 'shopping_lists', 'budgets'];
foreach ($tables as $table) {
    try {
        $pdo->exec("ALTER TABLE $table ADD COLUMN user_id BIGINT UNSIGNED NOT NULL AFTER id");
        $pdo->exec("ALTER TABLE $table ADD INDEX idx_{$table}_user (user_id)");
        $pdo->exec("ALTER TABLE $table ADD CONSTRAINT fk_{$table}_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE");
        echo "[OK] Kolom user_id ditambahkan ke $table\n";
    } catch (PDOException $e) {
        // Ignored if column already exists
    }
}

echo "\n=== Migrasi selesai! ===\n";
