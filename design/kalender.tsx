import {
    ArrowLeft,
    Briefcase,
    Car,
    ChevronLeft,
    ChevronRight,
    Coffee,
    Gift,
    Home,
    Plus,
    ShoppingBag
} from 'lucide-react';
import React, { useState } from 'react';

export default function CalendarPage() {
    const [currentDate, setCurrentDate] = useState(new Date(2025, 9, 1)); // Oktober 2025
    const [selectedDate, setSelectedDate] = useState(25); // Default tanggal terpilih

    // Mock Data Transaksi
    const transactions = [
        { id: 1, date: 5, type: 'expense', title: 'Kopi Pagi', amount: 25000, category: 'F&B', icon: Coffee },
        { id: 2, date: 5, type: 'expense', title: 'Bensin', amount: 50000, category: 'Transport', icon: Car },
        { id: 3, date: 12, type: 'expense', title: 'Belanja Mingguan', amount: 450000, category: 'Groceries', icon: ShoppingBag },
        { id: 4, date: 25, type: 'income', title: 'Gaji Bulanan', amount: 15000000, category: 'Salary', icon: Briefcase },
        { id: 5, date: 25, type: 'expense', title: 'Bayar Listrik', amount: 750000, category: 'Bills', icon: Home },
        { id: 6, date: 25, type: 'expense', title: 'Makan Malam', amount: 125000, category: 'F&B', icon: Coffee },
        { id: 7, date: 28, type: 'income', title: 'Bonus Project', amount: 2500000, category: 'Bonus', icon: Gift },
    ];

    // Helper: Mendapatkan data bulan
    const getDaysInMonth = (date) => {
        const year = date.getFullYear();
        const month = date.getMonth();
        const days = new Date(year, month + 1, 0).getDate();
        const firstDay = new Date(year, month, 1).getDay(); // 0 = Sunday
        // Adjust agar Senin jadi hari pertama (opsional, default Minggu biasanya 0)
        // Disini kita pakai standar Minggu = 0 untuk kemudahan grid
        return { days, firstDay };
    };

    const { days, firstDay } = getDaysInMonth(currentDate);
    const monthName = currentDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });

    // Filter transaksi berdasarkan tanggal yang dipilih
    const selectedTransactions = transactions.filter(t => t.date === selectedDate);

    // Hitung ringkasan harian
    const dailySummary = selectedTransactions.reduce((acc, curr) => {
        if (curr.type === 'income') acc.income += curr.amount;
        else acc.expense += curr.amount;
        return acc;
    }, { income: 0, expense: 0 });

    const formatRupiah = (val) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(val);
    };

    const handlePrevMonth = () => {
        setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
        setSelectedDate(null);
    };

    const handleNextMonth = () => {
        setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
        setSelectedDate(null);
    };

    // Render Grid Kalender
    const renderCalendarDays = () => {
        const calendarDays = [];

        // Empty slots for previous month
        for (let i = 0; i < firstDay; i++) {
            calendarDays.push(<div key={`empty-${i}`} className="h-14"></div>);
        }

        // Days
        for (let d = 1; d <= days; d++) {
            const dayTransactions = transactions.filter(t => t.date === d);
            const hasIncome = dayTransactions.some(t => t.type === 'income');
            const hasExpense = dayTransactions.some(t => t.type === 'expense');
            const isSelected = selectedDate === d;

            calendarDays.push(
                <div
                    key={d}
                    onClick={() => setSelectedDate(d)}
                    className="h-14 flex flex-col items-center justify-start pt-2 cursor-pointer relative group"
                >
                    <div className={`
            w-8 h-8 flex items-center justify-center rounded-full text-sm font-bold transition-all duration-300
            ${isSelected
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30'
                            : 'text-slate-700 hover:bg-slate-100'}
          `}>
                        {d}
                    </div>

                    {/* Transaction Indicators (Dots) */}
                    <div className="flex gap-1 mt-1">
                        {hasIncome && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400"></div>}
                        {hasExpense && <div className="w-1.5 h-1.5 rounded-full bg-rose-400"></div>}
                    </div>
                </div>
            );
        }
        return calendarDays;
    };

    return (
        <div className="min-h-screen bg-slate-50 flex justify-center font-sans text-slate-800">
            <div className="w-full max-w-md bg-white relative shadow-2xl flex flex-col h-screen overflow-hidden">

                {/* --- Header --- */}
                <div className="bg-white px-6 pt-12 pb-4 flex justify-between items-center z-20 border-b border-slate-50">
                    <button className="p-2 -ml-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                        <ArrowLeft size={24} />
                    </button>
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Kalender Transaksi</h2>
                    <button className="p-2 -mr-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                        <Plus size={24} />
                    </button>
                </div>

                {/* --- Main Content --- */}
                <div className="flex-1 overflow-y-auto hide-scrollbar pb-24">

                    {/* 1. Month Navigator */}
                    <div className="px-6 py-6 bg-white">
                        <div className="flex items-center justify-between bg-slate-50 p-1 rounded-2xl">
                            <button onClick={handlePrevMonth} className="p-3 bg-white text-slate-600 rounded-xl shadow-sm hover:text-blue-600 transition-colors">
                                <ChevronLeft size={20} />
                            </button>
                            <span className="font-black text-lg text-slate-800">{monthName}</span>
                            <button onClick={handleNextMonth} className="p-3 bg-white text-slate-600 rounded-xl shadow-sm hover:text-blue-600 transition-colors">
                                <ChevronRight size={20} />
                            </button>
                        </div>
                    </div>

                    {/* 2. Calendar Grid */}
                    <div className="px-4 mb-6">
                        {/* Day Names Header */}
                        <div className="grid grid-cols-7 mb-2 text-center">
                            {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map(day => (
                                <div key={day} className="text-[10px] font-bold text-slate-400 uppercase tracking-wider py-2">
                                    {day}
                                </div>
                            ))}
                        </div>

                        {/* Days Grid */}
                        <div className="grid grid-cols-7 text-center">
                            {renderCalendarDays()}
                        </div>
                    </div>

                    {/* 3. Daily Details Section */}
                    <div className="bg-slate-50 min-h-[300px] rounded-t-[2.5rem] px-6 pt-8 pb-10 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.05)] border-t border-slate-100">

                        {selectedDate ? (
                            <>
                                <div className="flex justify-between items-end mb-6">
                                    <div>
                                        <h3 className="text-lg font-black text-slate-800">
                                            {selectedDate} {monthName}
                                        </h3>
                                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-1">Ringkasan Harian</p>
                                    </div>
                                    {/* Daily Summary Pill */}
                                    <div className="flex gap-2 text-[10px] font-bold">
                                        {dailySummary.income > 0 && (
                                            <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded-lg">
                                                +{formatRupiah(dailySummary.income)}
                                            </span>
                                        )}
                                        {dailySummary.expense > 0 && (
                                            <span className="bg-rose-100 text-rose-700 px-2 py-1 rounded-lg">
                                                -{formatRupiah(dailySummary.expense)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Transactions List */}
                                <div className="space-y-3">
                                    {selectedTransactions.length > 0 ? (
                                        selectedTransactions.map((t) => (
                                            <div key={t.id} className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow cursor-pointer">
                                                <div className="flex items-center gap-4">
                                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${t.type === 'income' ? 'bg-blue-50 text-blue-600' : 'bg-rose-50 text-rose-500'}`}>
                                                        <t.icon size={18} />
                                                    </div>
                                                    <div>
                                                        <h4 className="font-bold text-slate-700 text-sm">{t.title}</h4>
                                                        <p className="text-[10px] text-slate-400 font-medium">{t.category}</p>
                                                    </div>
                                                </div>
                                                <span className={`text-sm font-bold ${t.type === 'income' ? 'text-blue-600' : 'text-slate-800'}`}>
                                                    {t.type === 'income' ? '+' : ''} {formatRupiah(t.amount)}
                                                </span>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="text-center py-10 opacity-50">
                                            <p className="text-sm font-medium text-slate-400">Tidak ada transaksi</p>
                                            <p className="text-xs text-slate-300">Ketuk tanggal lain untuk melihat detail</p>
                                        </div>
                                    )}
                                </div>
                            </>
                        ) : (
                            <div className="text-center py-10 opacity-50">
                                <p className="text-sm font-medium text-slate-400">Pilih Tanggal</p>
                                <p className="text-xs text-slate-300">Ketuk tanggal di kalender untuk melihat detail</p>
                            </div>
                        )}
                    </div>

                </div>

            </div>
        </div>
    );
}