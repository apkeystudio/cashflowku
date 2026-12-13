import {
    ArrowLeft,
    CheckCircle2,
    Clock,
    Download,
    FileText,
    Hash,
    MoreVertical,
    Share2,
    ShoppingBag,
    Wallet
} from 'lucide-react';
import React from 'react';

export default function TransactionDetailPage() {
    // Mock Data Transaksi (Bisa Expense atau Income)
    const transaction = {
        id: "TRX-882910-OCT",
        title: "Belanja Bulanan",
        amount: 2500000,
        type: "expense", // 'income' atau 'expense'
        category: "Groceries",
        date: "26 Oktober 2025",
        time: "14:30 WIB",
        status: "Berhasil",
        source: "Bank Jago •• 8829",
        note: "Stok makanan 2 minggu, sabun, dan kebutuhan dapur.",
        merchant: "Supermarket Besar",
        icon: ShoppingBag
    };

    const formatRupiah = (val) => {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(val);
    };

    const isExpense = transaction.type === 'expense';
    const themeColor = isExpense ? 'text-rose-600' : 'text-blue-600';
    const bgColor = isExpense ? 'bg-rose-50' : 'bg-blue-50';

    return (
        <div className="min-h-screen bg-slate-100 flex justify-center font-sans text-slate-800">
            <div className="w-full max-w-md bg-white relative shadow-2xl flex flex-col h-screen overflow-hidden">

                {/* --- Header --- */}
                <div className="bg-slate-50 px-6 pt-12 pb-6 flex justify-between items-center z-20">
                    <button className="p-2 -ml-2 text-slate-500 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-200">
                        <ArrowLeft size={24} />
                    </button>
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Rincian Transaksi</h2>
                    <button className="p-2 -mr-2 text-slate-500 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-200">
                        <MoreVertical size={24} />
                    </button>
                </div>

                {/* --- Main Receipt Content --- */}
                <div className="flex-1 bg-slate-50 px-6 pb-8 overflow-y-auto hide-scrollbar">

                    {/* Ticket/Receipt Card */}
                    <div className="bg-white rounded-[2rem] shadow-xl overflow-hidden relative">

                        {/* Top Section: Status & Icon */}
                        <div className="flex flex-col items-center pt-10 pb-8 relative z-10">
                            <div className={`w-20 h-20 rounded-3xl ${bgColor} flex items-center justify-center mb-6 shadow-sm`}>
                                <transaction.icon size={36} className={themeColor} />
                            </div>

                            <div className="flex items-center gap-2 mb-2">
                                <CheckCircle2 size={16} className="text-emerald-500 fill-emerald-500 text-white" />
                                <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider bg-emerald-50 px-2 py-1 rounded-md">
                                    {transaction.status}
                                </span>
                            </div>

                            <h1 className={`text-3xl font-black mb-1 ${themeColor}`}>
                                {isExpense ? '-' : '+'} {formatRupiah(transaction.amount)}
                            </h1>
                            <p className="text-slate-500 font-medium text-sm">{transaction.title}</p>
                        </div>

                        {/* Zigzag Divider (Visual Only) */}
                        <div className="relative h-4 bg-slate-50 mx-[-8px]">
                            <div className="absolute top-0 left-0 w-full h-full"
                                style={{
                                    background: 'linear-gradient(135deg, white 25%, transparent 25%) -8px 0, linear-gradient(225deg, white 25%, transparent 25%) -8px 0, linear-gradient(315deg, white 25%, transparent 25%), linear-gradient(45deg, white 25%, transparent 25%)',
                                    backgroundSize: '16px 16px',
                                    backgroundColor: '#f8fafc' // Matches slate-50
                                }}>
                            </div>
                        </div>

                        {/* Bottom Section: Details */}
                        <div className="p-8 space-y-6">

                            {/* Grid Details */}
                            <div className="grid grid-cols-2 gap-y-6">
                                <div>
                                    <div className="flex items-center gap-2 text-slate-400 mb-1">
                                        <CalendarIcon size={12} />
                                        <span className="text-[10px] font-bold uppercase tracking-wider">Tanggal</span>
                                    </div>
                                    <p className="text-sm font-bold text-slate-700">{transaction.date}</p>
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 text-slate-400 mb-1">
                                        <Clock size={12} />
                                        <span className="text-[10px] font-bold uppercase tracking-wider">Waktu</span>
                                    </div>
                                    <p className="text-sm font-bold text-slate-700">{transaction.time}</p>
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 text-slate-400 mb-1">
                                        <ShoppingBag size={12} />
                                        <span className="text-[10px] font-bold uppercase tracking-wider">Kategori</span>
                                    </div>
                                    <p className="text-sm font-bold text-slate-700">{transaction.category}</p>
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 text-slate-400 mb-1">
                                        <Wallet size={12} />
                                        <span className="text-[10px] font-bold uppercase tracking-wider">Sumber</span>
                                    </div>
                                    <p className="text-sm font-bold text-slate-700">{transaction.source}</p>
                                </div>
                            </div>

                            {/* Divider */}
                            <div className="h-px bg-slate-100"></div>

                            {/* ID Transaction */}
                            <div className="flex justify-between items-center">
                                <div className="flex items-center gap-2 text-slate-400">
                                    <Hash size={14} />
                                    <span className="text-xs font-medium">ID Transaksi</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-1 rounded">{transaction.id}</span>
                                </div>
                            </div>

                            {/* Notes Section */}
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                                <div className="flex items-center gap-2 text-slate-400 mb-2">
                                    <FileText size={14} />
                                    <span className="text-[10px] font-bold uppercase tracking-wider">Catatan</span>
                                </div>
                                <p className="text-sm text-slate-600 italic leading-relaxed">
                                    "{transaction.note}"
                                </p>
                            </div>

                        </div>
                    </div>
                </div>

                {/* --- Bottom Actions --- */}
                <div className="bg-white p-6 border-t border-slate-100 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.05)] z-20">
                    <div className="flex gap-4">
                        <button className="flex-1 py-4 rounded-2xl border border-slate-200 text-slate-600 font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors">
                            <Download size={18} />
                            Unduh
                        </button>
                        <button className="flex-1 py-4 rounded-2xl bg-slate-900 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-slate-900/20 hover:scale-[1.02] active:scale-[0.98] transition-transform">
                            <Share2 size={18} />
                            Bagikan
                        </button>
                    </div>
                </div>

            </div>
        </div>
    );
}

// Helper simple icon component since we don't import Calendar from lucide (conflict with Date object usually if not careful, though here it's fine)
function CalendarIcon({ size, className }) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
        >
            <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
            <line x1="16" x2="16" y1="2" y2="6" />
            <line x1="8" x2="8" y1="2" y2="6" />
            <line x1="3" x2="21" y1="10" y2="10" />
        </svg>
    )
}