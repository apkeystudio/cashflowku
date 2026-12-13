import {
    ArrowLeft,
    Calendar,
    Car,
    Coffee,
    Home,
    MoreHorizontal,
    Plus,
    ShoppingBag,
    TrendingDown,
    TrendingUp,
    Wallet
} from 'lucide-react';
import React, { useState } from 'react';

export default function CashflowDetailPage() {
    // Mock Data untuk Preview (Idealnya diterima via props)
    const [selectedMonth] = useState({ name: 'Oktober', year: 2025 });

    const transactions = [
        { id: 1, title: 'Gaji Bulanan', category: 'Income', amount: 15000000, date: '25 Okt', type: 'income', icon: Wallet },
        { id: 2, title: 'Belanja Bulanan', category: 'Groceries', amount: -2500000, date: '26 Okt', type: 'expense', icon: ShoppingBag },
        { id: 3, title: 'Token Listrik', category: 'Bills', amount: -500000, date: '27 Okt', type: 'expense', icon: Home },
        { id: 4, title: 'Kopi Kenangan', category: 'F&B', amount: -25000, date: '28 Okt', type: 'expense', icon: Coffee },
        { id: 5, title: 'Grab ke Kantor', category: 'Transport', amount: -45000, date: '28 Okt', type: 'expense', icon: Car },
        { id: 6, title: 'Freelance Project', category: 'Income', amount: 3000000, date: '29 Okt', type: 'income', icon: TrendingUp },
    ];

    const stats = {
        income: 18000000,
        expense: 3070000,
        balance: 14930000
    };

    const formatRupiah = (val) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(val);
    };

    return (
        <div className="min-h-screen bg-slate-50 flex justify-center font-sans text-slate-800">
            <div className="w-full max-w-md bg-white relative shadow-2xl flex flex-col h-screen overflow-hidden">

                {/* --- Header --- */}
                <div className="bg-white px-6 pt-12 pb-4 flex justify-between items-center z-20 shadow-sm">
                    <button className="p-2 -ml-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                        <ArrowLeft size={24} />
                    </button>
                    <div className="text-center">
                        <h2 className="text-lg font-black text-slate-800">{selectedMonth.name} {selectedMonth.year}</h2>
                        <span className="text-[10px] text-slate-400 font-bold tracking-widest uppercase">Cashflow Detail</span>
                    </div>
                    <button className="p-2 -mr-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                        <Calendar size={20} />
                    </button>
                </div>

                {/* --- Scrollable Content --- */}
                <div className="flex-1 overflow-y-auto hide-scrollbar pb-24 relative">

                    {/* Background Decorative */}
                    <div className="absolute top-0 left-0 w-full h-64 bg-slate-50 rounded-b-[3rem] -z-10"></div>

                    {/* Hero Balance Card */}
                    <div className="px-6 mt-6 mb-8">
                        <div className="bg-blue-600 rounded-[2rem] p-6 text-white shadow-xl shadow-blue-500/30 relative overflow-hidden">
                            {/* Decor Circles */}
                            <div className="absolute -right-4 -top-4 w-32 h-32 bg-blue-500 rounded-full blur-2xl opacity-50"></div>
                            <div className="absolute -left-4 -bottom-4 w-24 h-24 bg-teal-400 rounded-full blur-2xl opacity-30"></div>

                            <p className="text-blue-100 text-xs font-medium mb-1 relative z-10">Sisa Saldo Kas (Cashflow)</p>
                            <h1 className="text-3xl font-black mb-6 relative z-10">{formatRupiah(stats.balance)}</h1>

                            <div className="flex gap-4 relative z-10">
                                <div className="flex-1 bg-blue-700/50 rounded-xl p-3 backdrop-blur-sm">
                                    <div className="flex items-center gap-1 mb-1 text-blue-200">
                                        <TrendingUp size={12} />
                                        <span className="text-[10px]">Pemasukan</span>
                                    </div>
                                    <p className="font-bold text-sm">{formatRupiah(stats.income)}</p>
                                </div>
                                <div className="flex-1 bg-white/10 rounded-xl p-3 backdrop-blur-sm">
                                    <div className="flex items-center gap-1 mb-1 text-rose-200">
                                        <TrendingDown size={12} />
                                        <span className="text-[10px]">Pengeluaran</span>
                                    </div>
                                    <p className="font-bold text-sm">{formatRupiah(stats.expense)}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Spending Analysis Preview */}
                    <div className="px-6 mb-8">
                        <div className="flex justify-between items-end mb-4">
                            <h3 className="font-bold text-slate-800 text-lg">Analisis</h3>
                            <span className="text-xs text-blue-600 font-bold cursor-pointer">Lihat Grafik</span>
                        </div>
                        <div className="flex gap-3 overflow-x-auto pb-4 hide-scrollbar">
                            {/* Category Cards */}
                            {[
                                { cat: 'Transport', pct: 35, color: 'bg-indigo-500', icon: Car },
                                { cat: 'Makanan', pct: 25, color: 'bg-orange-500', icon: Coffee },
                                { cat: 'Belanja', pct: 20, color: 'bg-emerald-500', icon: ShoppingBag },
                                { cat: 'Tagihan', pct: 15, color: 'bg-rose-500', icon: Home },
                            ].map((item, idx) => (
                                <div key={idx} className="min-w-[100px] bg-white p-3 rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center">
                                    <div className={`w-8 h-8 rounded-full ${item.color} text-white flex items-center justify-center mb-2 shadow-md`}>
                                        <item.icon size={14} />
                                    </div>
                                    <span className="text-xs font-bold text-slate-700">{item.cat}</span>
                                    <span className="text-[10px] text-slate-400">{item.pct}%</span>
                                    <div className="w-full h-1 bg-slate-100 rounded-full mt-2">
                                        <div style={{ width: `${item.pct}%` }} className={`h-full rounded-full ${item.color}`}></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Transactions List */}
                    <div className="px-6">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-slate-800 text-lg">Transaksi</h3>
                            <button className="p-2 bg-slate-100 rounded-full text-slate-600">
                                <MoreHorizontal size={16} />
                            </button>
                        </div>

                        <div className="space-y-4">
                            {transactions.map((t) => (
                                <div key={t.id} className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-50 shadow-sm hover:shadow-md transition-shadow cursor-pointer">
                                    <div className="flex items-center gap-4">
                                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${t.type === 'income' ? 'bg-blue-50 text-blue-600' : 'bg-rose-50 text-rose-500'}`}>
                                            <t.icon size={20} />
                                        </div>
                                        <div>
                                            <h4 className="font-bold text-slate-800 text-sm">{t.title}</h4>
                                            <p className="text-xs text-slate-400 mt-0.5">{t.category} • {t.date}</p>
                                        </div>
                                    </div>
                                    <div className={`text-right ${t.type === 'income' ? 'text-blue-600' : 'text-slate-800'}`}>
                                        <span className="font-bold text-sm block">
                                            {t.type === 'income' ? '+' : ''} {formatRupiah(t.amount)}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                </div>

                {/* --- Floating Action Button --- */}
                <div className="absolute bottom-6 right-6 z-30">
                    <button className="w-14 h-14 bg-slate-900 rounded-full text-white shadow-xl shadow-slate-900/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform">
                        <Plus size={24} strokeWidth={3} />
                    </button>
                </div>

            </div>
        </div>
    );
}