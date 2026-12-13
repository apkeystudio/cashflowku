import {
    ArrowLeft,
    Briefcase,
    Car,
    Coffee,
    DollarSign,
    Gift,
    Heart,
    Home,
    MoreVertical,
    PieChart,
    Plus,
    Search,
    ShoppingBag,
    Smartphone,
    TrendingUp,
    Zap
} from 'lucide-react';
import React, { useState } from 'react';

export default function CategoryListPage() {
    const [activeTab, setActiveTab] = useState('income'); // 'income' or 'expense'
    const [searchQuery, setSearchQuery] = useState('');

    // Mock Data Kategori Pemasukan
    const incomeCategories = [
        { id: 1, name: 'Gaji Bulanan', icon: Briefcase, color: 'text-blue-600', bg: 'bg-blue-50', count: 12 },
        { id: 2, name: 'Bonus Tahunan', icon: Gift, color: 'text-purple-600', bg: 'bg-purple-50', count: 2 },
        { id: 3, name: 'Investasi', icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50', count: 5 },
        { id: 4, name: 'Freelance', icon: DollarSign, color: 'text-orange-600', bg: 'bg-orange-50', count: 8 },
        { id: 5, name: 'Dividen', icon: PieChart, color: 'text-cyan-600', bg: 'bg-cyan-50', count: 4 },
    ];

    // Mock Data Kategori Pengeluaran
    const expenseCategories = [
        { id: 6, name: 'Belanja', icon: ShoppingBag, color: 'text-rose-600', bg: 'bg-rose-50', count: 24 },
        { id: 7, name: 'Makanan', icon: Coffee, color: 'text-amber-600', bg: 'bg-amber-50', count: 45 },
        { id: 8, name: 'Transportasi', icon: Car, color: 'text-indigo-600', bg: 'bg-indigo-50', count: 18 },
        { id: 9, name: 'Tempat Tinggal', icon: Home, color: 'text-teal-600', bg: 'bg-teal-50', count: 12 },
        { id: 10, name: 'Tagihan', icon: Zap, color: 'text-yellow-600', bg: 'bg-yellow-50', count: 6 },
        { id: 11, name: 'Pulsa & Data', icon: Smartphone, color: 'text-sky-600', bg: 'bg-sky-50', count: 12 },
        { id: 12, name: 'Donasi', icon: Heart, color: 'text-pink-600', bg: 'bg-pink-50', count: 3 },
    ];

    const currentList = activeTab === 'income' ? incomeCategories : expenseCategories;

    const filteredList = currentList.filter(cat =>
        cat.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="min-h-screen bg-slate-50 flex justify-center font-sans text-slate-800">
            <div className="w-full max-w-md bg-white relative shadow-2xl flex flex-col h-screen overflow-hidden">

                {/* --- Header --- */}
                <div className="bg-white px-6 pt-12 pb-2 z-20">
                    <div className="flex justify-between items-center mb-6">
                        <button className="p-2 -ml-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                            <ArrowLeft size={24} />
                        </button>
                        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Kategori</h2>
                        <button className="p-2 -mr-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                            <Plus size={24} />
                        </button>
                    </div>

                    {/* Search Bar */}
                    <div className="relative mb-4">
                        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Cari kategori..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-3 pl-12 pr-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-100 focus:bg-white transition-all"
                        />
                    </div>

                    {/* Tabs */}
                    <div className="flex p-1 bg-slate-100 rounded-xl mb-2">
                        <button
                            onClick={() => setActiveTab('income')}
                            className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all duration-300 ${activeTab === 'income'
                                    ? 'bg-white text-blue-600 shadow-sm'
                                    : 'text-slate-400 hover:text-slate-600'
                                }`}
                        >
                            Pemasukan
                        </button>
                        <button
                            onClick={() => setActiveTab('expense')}
                            className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all duration-300 ${activeTab === 'expense'
                                    ? 'bg-white text-rose-600 shadow-sm'
                                    : 'text-slate-400 hover:text-slate-600'
                                }`}
                        >
                            Pengeluaran
                        </button>
                    </div>
                </div>

                {/* --- List Content --- */}
                <div className="flex-1 px-6 overflow-y-auto hide-scrollbar pb-24 pt-2">
                    <div className="space-y-3">
                        {filteredList.length > 0 ? (
                            filteredList.map((cat) => (
                                <div
                                    key={cat.id}
                                    className="bg-white p-4 rounded-2xl border border-slate-50 shadow-sm flex items-center gap-4 hover:shadow-md hover:border-blue-50 transition-all cursor-pointer group"
                                >
                                    {/* Icon */}
                                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${cat.bg} ${cat.color} group-hover:scale-110 transition-transform duration-300`}>
                                        <cat.icon size={20} />
                                    </div>

                                    {/* Info */}
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-bold text-slate-700 text-sm truncate">{cat.name}</h4>
                                        <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                                            {cat.count} Transaksi digunakan
                                        </p>
                                    </div>

                                    {/* Action */}
                                    <button className="p-2 text-slate-300 hover:text-slate-600 transition-colors">
                                        <MoreVertical size={18} />
                                    </button>
                                </div>
                            ))
                        ) : (
                            <div className="text-center py-10 text-slate-400">
                                <p className="text-sm font-medium">Kategori tidak ditemukan</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* --- Floating Action Button (Add Category) --- */}
                <div className="absolute bottom-6 right-6 z-30">
                    <button className={`w-14 h-14 rounded-full text-white shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform ${activeTab === 'income' ? 'bg-blue-600 shadow-blue-500/30' : 'bg-rose-600 shadow-rose-500/30'}`}>
                        <Plus size={24} strokeWidth={3} />
                    </button>
                </div>

            </div>
        </div>
    );
}