<?php
/**
 * API Analytics - Cashflowku
 * Endpoint: /db/api/analytics.php
 */

require_once __DIR__ . '/../config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? null;

$userId = authenticate();

if ($method !== 'GET') {
    sendResponse(405, ['error' => 'Method tidak diizinkan']);
}

try {
    switch ($action) {
        case 'monthly_summary':
            $month = $_GET['month'] ?? date('m');
            $year = $_GET['year'] ?? date('Y');
            
            $startDate = "$year-" . str_pad($month, 2, '0', STR_PAD_LEFT) . "-01";
            $endDate = date("Y-m-t", strtotime($startDate)); // Last day of month
            
            $stmtInc = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE user_id = ? AND type = 'income' AND date >= ? AND date <= ?");
            $stmtInc->execute([$userId, $startDate, $endDate]);
            $income = (float) $stmtInc->fetch()['total'];
            
            $stmtExp = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE user_id = ? AND type = 'expense' AND date >= ? AND date <= ?");
            $stmtExp->execute([$userId, $startDate, $endDate]);
            $expense = (float) $stmtExp->fetch()['total'];
            
            $stmtCnt = $pdo->prepare("SELECT COUNT(*) as count FROM transactions WHERE user_id = ? AND date >= ? AND date <= ?");
            $stmtCnt->execute([$userId, $startDate, $endDate]);
            $count = (int) $stmtCnt->fetch()['count'];

            // Insight Logic
            $prevMonth = $month - 1;
            $prevYear = $year;
            if ($prevMonth == 0) {
                $prevMonth = 12;
                $prevYear--;
            }
            $prevStartDate = "$prevYear-" . str_pad($prevMonth, 2, '0', STR_PAD_LEFT) . "-01";
            $prevEndDate = date("Y-m-t", strtotime($prevStartDate));

            $stmtPrevExp = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE user_id = ? AND type = 'expense' AND date >= ? AND date <= ?");
            $stmtPrevExp->execute([$userId, $prevStartDate, $prevEndDate]);
            $prevExpense = (float) $stmtPrevExp->fetch()['total'];

            $stmtTopCat = $pdo->prepare("
                SELECT category_name 
                FROM transactions 
                WHERE user_id = ? AND type = 'expense' AND date >= ? AND date <= ?
                GROUP BY category_name
                ORDER BY SUM(amount) DESC LIMIT 1
            ");
            $stmtTopCat->execute([$userId, $startDate, $endDate]);
            $topCatRow = $stmtTopCat->fetch();
            $topCategory = $topCatRow ? $topCatRow['category_name'] : '';

            $insightText = "Belum ada cukup data untuk membandingkan.";
            if ($prevExpense > 0 && $expense > 0) {
                $diff = $expense - $prevExpense;
                $percentage = abs(round(($diff / $prevExpense) * 100));
                
                if ($diff > 0) {
                    $insightText = "Pengeluaran bulan ini naik $percentage% dari bulan lalu, terbesar di kategori $topCategory.";
                } else if ($diff < 0) {
                    $insightText = "Hebat! Pengeluaran bulan ini turun $percentage% dari bulan lalu.";
                } else {
                    $insightText = "Pengeluaran bulan ini sama persis dengan bulan lalu.";
                }
            } elseif ($expense > 0) {
                $insightText = "Pengeluaran terbesarmu bulan ini ada di kategori $topCategory.";
            }
            
            sendResponse(200, [
                'status' => 'success',
                'data' => [
                    'income' => $income,
                    'expense' => $expense,
                    'balance' => $income - $expense,
                    'transactionCount' => $count,
                    'insightText' => $insightText
                ]
            ]);
            break;

        case 'yearly_summary':
            $year = $_GET['year'] ?? date('Y');
            $summary = [];
            
            for ($month = 1; $month <= 12; $month++) {
                $startDate = "$year-" . str_pad($month, 2, '0', STR_PAD_LEFT) . "-01";
                $endDate = date("Y-m-t", strtotime($startDate));
                
                $stmtInc = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE user_id = ? AND type = 'income' AND date >= ? AND date <= ?");
                $stmtInc->execute([$userId, $startDate, $endDate]);
                $income = (float) $stmtInc->fetch()['total'];
                
                $stmtExp = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE user_id = ? AND type = 'expense' AND date >= ? AND date <= ?");
                $stmtExp->execute([$userId, $startDate, $endDate]);
                $expense = (float) $stmtExp->fetch()['total'];
                
                $summary[] = [
                    'month' => $month,
                    'income' => $income,
                    'expense' => $expense,
                    'balance' => $income - $expense
                ];
            }
            
            sendResponse(200, ['status' => 'success', 'data' => $summary]);
            break;

        case 'category_spending':
            $month = $_GET['month'] ?? date('m');
            $year = $_GET['year'] ?? date('Y');
            
            $startDate = "$year-" . str_pad($month, 2, '0', STR_PAD_LEFT) . "-01";
            $endDate = date("Y-m-t", strtotime($startDate));
            
            $stmt = $pdo->prepare("
                SELECT category_name as categoryName, SUM(amount) as total 
                FROM transactions 
                WHERE user_id = ? AND type = 'expense' AND date >= ? AND date <= ?
                GROUP BY category_name
                ORDER BY total DESC
            ");
            $stmt->execute([$userId, $startDate, $endDate]);
            $results = $stmt->fetchAll();
            
            $totalExpense = array_sum(array_column($results, 'total'));
            
            $data = [];
            foreach ($results as $row) {
                $amount = (float) $row['total'];
                $data[] = [
                    'categoryName' => $row['categoryName'],
                    'amount' => $amount,
                    'percentage' => $totalExpense > 0 ? ($amount / $totalExpense) * 100 : 0
                ];
            }
            
            sendResponse(200, ['status' => 'success', 'data' => $data]);
            break;

        case 'financial_health':
            $stmtSav = $pdo->prepare("SELECT COALESCE(SUM(current_amount), 0) as total FROM savings WHERE user_id = ?");
            $stmtSav->execute([$userId]);
            $totalSavings = (float) $stmtSav->fetch()['total'];
            
            $stmtInv = $pdo->prepare("SELECT COALESCE(SUM(total_value), 0) as total FROM investments WHERE user_id = ? AND status = 'active'");
            $stmtInv->execute([$userId]);
            $totalInvestments = (float) $stmtInv->fetch()['total'];
            
            $stmtDebt = $pdo->prepare("SELECT COALESCE(SUM(remaining_amount), 0) as total FROM financing WHERE user_id = ? AND type = 'debt' AND status = 'active'");
            $stmtDebt->execute([$userId]);
            $totalDebts = (float) $stmtDebt->fetch()['total'];
            
            $stmtRec = $pdo->prepare("SELECT COALESCE(SUM(remaining_amount), 0) as total FROM financing WHERE user_id = ? AND type = 'receivable' AND status = 'active'");
            $stmtRec->execute([$userId]);
            $totalReceivables = (float) $stmtRec->fetch()['total'];
            
            $totalAssets = $totalSavings + $totalInvestments + $totalReceivables;
            $totalLiabilities = $totalDebts;
            
            sendResponse(200, [
                'status' => 'success',
                'data' => [
                    'totalAssets' => $totalAssets,
                    'totalLiabilities' => $totalLiabilities,
                    'netWorth' => $totalAssets - $totalLiabilities,
                    'totalSavings' => $totalSavings,
                    'totalInvestments' => $totalInvestments,
                    'totalDebts' => $totalDebts,
                    'totalReceivables' => $totalReceivables
                ]
            ]);
            break;

        case 'available_years':
            $stmt = $pdo->prepare("SELECT DISTINCT YEAR(date) as year FROM transactions WHERE user_id = ? ORDER BY year DESC");
            $stmt->execute([$userId]);
            $years = $stmt->fetchAll(PDO::FETCH_COLUMN);
            
            if (empty($years)) {
                $years = [date('Y')];
            }
            
            // convert to int
            $years = array_map('intval', $years);
            
            sendResponse(200, ['status' => 'success', 'data' => $years]);
            break;

        case 'cumulative_balance':
            $month = $_GET['month'] ?? date('m');
            $year = $_GET['year'] ?? date('Y');
            
            $endDate = "$year-" . str_pad($month, 2, '0', STR_PAD_LEFT) . "-01";
            
            $stmtInc = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE user_id = ? AND type = 'income' AND date < ?");
            $stmtInc->execute([$userId, $endDate]);
            $income = (float) $stmtInc->fetch()['total'];
            
            $stmtExp = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE user_id = ? AND type = 'expense' AND date < ?");
            $stmtExp->execute([$userId, $endDate]);
            $expense = (float) $stmtExp->fetch()['total'];
            
            sendResponse(200, [
                'status' => 'success',
                'data' => $income - $expense
            ]);
            break;

        default:
            sendResponse(400, ['error' => 'Action tidak valid']);
            break;
    }
} catch (Exception $e) {
    sendResponse(500, ['error' => $e->getMessage()]);
}
