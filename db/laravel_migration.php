<?php
/**
 * Cashflowku - Laravel Migration File
 * 
 * Cara pakai:
 *   1. Copy isi file ini ke project Laravel
 *   2. Atau jalankan: php artisan make:migration create_cashflowku_tables
 *      lalu paste isi method up() dan down()
 * 
 * File ini berisi SEMUA migrasi dalam 1 file.
 * Jika ingin dipisah per tabel, lihat bagian bawah file.
 */

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // ==================== 1. CATEGORIES ====================
        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->enum('type', ['income', 'expense']);
            $table->string('icon', 50);
            $table->string('color', 20);
            $table->timestamps();

            $table->index('type');
        });

        // ==================== 2. TRANSACTIONS ====================
        Schema::create('transactions', function (Blueprint $table) {
            $table->id();
            $table->enum('type', ['income', 'expense']);
            $table->decimal('amount', 15, 2);
            $table->foreignId('category_id')->constrained('categories')->restrictOnDelete();
            $table->string('category_name', 100);
            $table->date('date');
            $table->text('note')->nullable();
            $table->string('image_uri', 500)->nullable();
            $table->timestamps();

            $table->index('date');
            $table->index('type');
            $table->index('category_id');
            $table->index(['date', 'type']);
        });

        // ==================== 3. SAVINGS ====================
        Schema::create('savings', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->decimal('target_amount', 15, 2);
            $table->decimal('current_amount', 15, 2)->default(0);
            $table->date('target_date')->nullable();
            $table->text('note')->nullable();
            $table->string('icon', 20)->default('🎯');
            $table->string('color', 20)->default('#3B82F6');
            $table->boolean('is_completed')->default(false);
            $table->timestamps();
        });

        // ==================== 4. SAVINGS_TRANSACTIONS ====================
        Schema::create('savings_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('savings_id')->constrained('savings')->cascadeOnDelete();
            $table->enum('type', ['deposit', 'withdraw']);
            $table->decimal('amount', 15, 2);
            $table->date('date');
            $table->text('note')->nullable();
            $table->timestamps();

            $table->index('savings_id');
        });

        // ==================== 5. FINANCING ====================
        Schema::create('financing', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->enum('type', ['debt', 'receivable']);
            $table->decimal('total_amount', 15, 2);
            $table->decimal('paid_amount', 15, 2)->default(0);
            $table->decimal('remaining_amount', 15, 2);
            $table->enum('payment_type', ['one_time', 'installment'])->default('one_time');
            $table->unsignedInteger('tenor')->default(1);
            $table->decimal('monthly_payment', 15, 2)->default(0);
            $table->decimal('interest_rate', 5, 2)->default(0);
            $table->date('start_date');
            $table->date('due_date')->nullable();
            $table->string('creditor', 150);
            $table->text('note')->nullable();
            $table->enum('status', ['active', 'completed', 'overdue'])->default('active');
            $table->timestamps();

            $table->index('type');
            $table->index('status');
        });

        // ==================== 6. FINANCING_PAYMENTS ====================
        Schema::create('financing_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('financing_id')->constrained('financing')->cascadeOnDelete();
            $table->decimal('amount', 15, 2);
            $table->date('date');
            $table->text('note')->nullable();
            $table->timestamps();

            $table->index('financing_id');
        });

        // ==================== 7. INVESTMENTS ====================
        Schema::create('investments', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->string('type', 50);
            $table->string('symbol', 20)->nullable();
            $table->decimal('buy_price', 15, 2);
            $table->decimal('current_price', 15, 2);
            $table->decimal('quantity', 15, 4);
            $table->decimal('total_value', 15, 2);
            $table->decimal('profit_loss', 15, 2)->default(0);
            $table->decimal('profit_loss_percent', 8, 2)->default(0);
            $table->date('buy_date');
            $table->text('note')->nullable();
            $table->enum('status', ['active', 'sold'])->default('active');
            $table->timestamps();

            $table->index('status');
            $table->index('type');
        });

        // ==================== 8. BUDGETS ====================
        Schema::create('budgets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained('categories')->restrictOnDelete();
            $table->string('category_name', 100);
            $table->unsignedTinyInteger('month');
            $table->unsignedSmallInteger('year');
            $table->decimal('budget_amount', 15, 2);
            $table->decimal('spent_amount', 15, 2)->default(0);
            $table->decimal('remaining_amount', 15, 2);
            $table->timestamps();

            $table->unique(['category_id', 'month', 'year']);
        });

        // ==================== 9. SHOPPING_LISTS ====================
        Schema::create('shopping_lists', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->decimal('total_amount', 15, 2)->default(0);
            $table->decimal('budget', 15, 2)->default(0);
            $table->enum('status', ['draft', 'completed'])->default('draft');
            $table->timestamps();
        });

        // ==================== 10. SHOPPING_ITEMS ====================
        Schema::create('shopping_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('list_id')->constrained('shopping_lists')->cascadeOnDelete();
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->enum('priority', ['urgent', 'necessary', 'optional'])->default('necessary');
            $table->enum('status', ['pending', 'bought', 'unavailable', 'skipped'])->default('pending');
            $table->decimal('estimated_price', 15, 2)->default(0);
            $table->decimal('actual_price', 15, 2)->default(0);
            $table->decimal('quantity', 10, 2)->default(1);
            $table->string('unit', 20)->nullable();
            $table->text('note')->nullable();
            $table->timestamps();

            $table->index('list_id');
        });

        // ==================== SEED DEFAULT CATEGORIES ====================
        $this->seedDefaultCategories();
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Drop dalam urutan terbalik (child tables dulu)
        Schema::dropIfExists('shopping_items');
        Schema::dropIfExists('shopping_lists');
        Schema::dropIfExists('budgets');
        Schema::dropIfExists('investments');
        Schema::dropIfExists('financing_payments');
        Schema::dropIfExists('financing');
        Schema::dropIfExists('savings_transactions');
        Schema::dropIfExists('savings');
        Schema::dropIfExists('transactions');
        Schema::dropIfExists('categories');
    }

    /**
     * Seed default categories.
     */
    private function seedDefaultCategories(): void
    {
        $now = now();

        $categories = [
            // Income
            ['name' => 'Gaji',       'type' => 'income', 'icon' => 'Briefcase',   'color' => '#3B82F6', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Bonus',      'type' => 'income', 'icon' => 'Gift',        'color' => '#9333EA', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Investasi',  'type' => 'income', 'icon' => 'TrendingUp',  'color' => '#10B981', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Freelance',  'type' => 'income', 'icon' => 'DollarSign',  'color' => '#F97316', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Dividen',    'type' => 'income', 'icon' => 'PieChart',    'color' => '#06B6D4', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Penjualan',  'type' => 'income', 'icon' => 'ShoppingBag', 'color' => '#EC4899', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Lainnya',    'type' => 'income', 'icon' => 'Wallet',      'color' => '#64748B', 'created_at' => $now, 'updated_at' => $now],

            // Expense
            ['name' => 'Belanja',        'type' => 'expense', 'icon' => 'ShoppingBag',   'color' => '#F43F5E', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Makanan',        'type' => 'expense', 'icon' => 'Coffee',        'color' => '#F59E0B', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Transportasi',   'type' => 'expense', 'icon' => 'Car',           'color' => '#6366F1', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Tempat Tinggal', 'type' => 'expense', 'icon' => 'Home',          'color' => '#14B8A6', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Tagihan',        'type' => 'expense', 'icon' => 'Zap',           'color' => '#EAB308', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Pulsa & Data',   'type' => 'expense', 'icon' => 'Smartphone',    'color' => '#0EA5E9', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Kesehatan',      'type' => 'expense', 'icon' => 'Heart',         'color' => '#EF4444', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Hiburan',        'type' => 'expense', 'icon' => 'Gamepad2',      'color' => '#8B5CF6', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Pendidikan',     'type' => 'expense', 'icon' => 'GraduationCap', 'color' => '#059669', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Donasi',         'type' => 'expense', 'icon' => 'HandHeart',     'color' => '#EC4899', 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Lainnya',        'type' => 'expense', 'icon' => 'Wallet',        'color' => '#64748B', 'created_at' => $now, 'updated_at' => $now],
        ];

        DB::table('categories')->insert($categories);
    }
};


/*
|--------------------------------------------------------------------------
| VERSI TERPISAH PER TABEL (Opsional)
|--------------------------------------------------------------------------
| Jika ingin memisahkan migrasi per tabel di Laravel, jalankan:
|
|   php artisan make:migration create_categories_table
|   php artisan make:migration create_transactions_table
|   php artisan make:migration create_savings_table
|   php artisan make:migration create_savings_transactions_table
|   php artisan make:migration create_financing_table
|   php artisan make:migration create_financing_payments_table
|   php artisan make:migration create_investments_table
|   php artisan make:migration create_budgets_table
|   php artisan make:migration create_shopping_lists_table
|   php artisan make:migration create_shopping_items_table
|
| Lalu copy masing-masing Schema::create() ke file yang sesuai.
|
|--------------------------------------------------------------------------
| MAPPING NAMA KOLOM: SQLite (camelCase) → Laravel (snake_case)
|--------------------------------------------------------------------------
|
|   categoryId       → category_id
|   categoryName     → category_name
|   imageUri         → image_uri
|   createdAt        → created_at   (otomatis oleh $table->timestamps())
|   updatedAt        → updated_at   (otomatis oleh $table->timestamps())
|   targetAmount     → target_amount
|   currentAmount    → current_amount
|   targetDate       → target_date
|   isCompleted      → is_completed
|   savingsId        → savings_id
|   totalAmount      → total_amount
|   paidAmount       → paid_amount
|   remainingAmount  → remaining_amount
|   paymentType      → payment_type
|   monthlyPayment   → monthly_payment
|   interestRate     → interest_rate
|   startDate        → start_date
|   dueDate          → due_date
|   financingId      → financing_id
|   buyPrice         → buy_price
|   currentPrice     → current_price
|   totalValue       → total_value
|   profitLoss       → profit_loss
|   profitLossPercent → profit_loss_percent
|   buyDate          → buy_date
|   budgetAmount     → budget_amount
|   spentAmount      → spent_amount
|   listId           → list_id
|   estimatedPrice   → estimated_price
|   actualPrice      → actual_price
|
*/
