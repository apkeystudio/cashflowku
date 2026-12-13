import {
    CheckCircle2,
    Flag,
    Footprints,
    Lock,
    MapPin
} from 'lucide-react';
import React, { useState } from 'react';

// --- KONFIGURASI SIMULASI WAKTU ---
const MOCK_TODAY = new Date('2025-10-20');

const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

// Data Mockup Generator
const generateYearData = (year) => {
    return MONTH_NAMES.map((month, index) => ({
        id: index,
        monthName: month,
        income: year === 2026 ? 0 : 15000000 + (Math.random() * 5000000),
        expense: year === 2026 ? 0 : 8000000 + (Math.random() * 3000000),
        status: 'locked'
    }));
};

const database = {
    2024: generateYearData(2024),
    2025: generateYearData(2025),
    2026: generateYearData(2026),
};

// Tambahkan detail dummy
database[2025][9].note = "Beli Gadget Baru";
database[2024][11].note = "Liburan Akhir Tahun";

export default function FinancialJourneyApp() {
    const [activeYear, setActiveYear] = useState(null);
    const [currentDate] = useState(MOCK_TODAY);

    const toggleYear = (year) => {
        setActiveYear(activeYear === year ? null : year);
    };

    // Logic: Filter bulan lalu REVERSE urutannya
    const getVisibleMonths = (year, allMonthsData) => {
        const currentYear = currentDate.getFullYear();
        const currentMonthIndex = currentDate.getMonth();
        const currentDay = currentDate.getDate();

        let months = [];

        // 1. Tahun Lalu (Arsip): Ambil semua
        if (year < currentYear) {
            months = [...allMonthsData];
        }
        // 2. Tahun Depan (Rencana)
        else if (year > currentYear) {
            if (currentMonthIndex === 11 && currentDay > 25 && year === currentYear + 1) {
                months = [allMonthsData[0]]; // Hanya Januari
            } else {
                months = [];
            }
        }
        // 3. Tahun Ini
        else if (year === currentYear) {
            let visibleLimit = currentMonthIndex;
            if (currentDay > 25) visibleLimit += 1;
            months = allMonthsData.filter((_, index) => index <= visibleLimit);
        }

        // REVERSE ARRAY: Agar bulan terkini di atas, Januari di bawah
        return months.reverse();
    };

    const formatRupiah = (val) => {
        return (val / 1000000).toFixed(1) + 'Jt';
    };

    return (
        <div className="min-h-screen bg-slate-50 flex justify-center font-sans overflow-hidden text-slate-800">
            <div className="w-full max-w-md bg-white relative shadow-2xl overflow-y-auto hide-scrollbar">

                {/* --- CUSTOM STYLES --- */}
                <style>{`
          @keyframes draw {
            from { stroke-dashoffset: 2000; }
            to { stroke-dashoffset: 0; }
          }
          @keyframes float {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-10px); }
          }
          @keyframes fadeInSlide {
            from { opacity: 0; transform: translateY(30px); }
            to { opacity: 1; transform: translateY(0); }
          }
          .animate-draw {
            stroke-dasharray: 2000;
            stroke-dashoffset: 2000;
            animation: draw 2.5s ease-out forwards;
          }
          .animate-float {
            animation: float 4s ease-in-out infinite;
          }
          .animate-enter {
            opacity: 0; 
            animation: fadeInSlide 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
          }
        `}</style>

                {/* Background Texture */}
                <div className="absolute inset-0 z-0 opacity-[0.03]"
                    style={{ backgroundImage: 'radial-gradient(#444 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
                </div>

                {/* Path Background */}
                <svg className="absolute top-0 left-0 w-full h-full z-0 pointer-events-none" preserveAspectRatio="none">
                    <path d="M 100 800 C 100 700, 300 700, 300 500 C 300 300, 100 300, 100 100"
                        fill="none" stroke="#E2E8F0" strokeWidth="40" strokeLinecap="round"
                        className="animate-draw" />
                </svg>

                <div className="relative z-10 py-12 px-6 min-h-screen flex flex-col justify-start space-y-16">

                    {/* Header Status */}
                    <div className="animate-enter bg-slate-900/90 backdrop-blur text-slate-400 text-[10px] py-2 px-4 rounded-full text-center mx-auto w-fit shadow-lg z-50 sticky top-4">
                        Simulasi Hari Ini: <span className="text-white font-bold">{currentDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                    </div>

                    {[2026, 2025, 2024].map((year, idx) => {
                        const isFuture = year > currentDate.getFullYear();
                        const isPast = year < currentDate.getFullYear();
                        const isCurrent = year === currentDate.getFullYear();

                        const visibleMonths = getVisibleMonths(year, database[year]);
                        const isActive = activeYear === year;

                        let theme = { text: 'text-blue-600', bg: 'bg-blue-600', light: 'bg-blue-50', icon: MapPin, label: 'Posisi Anda' };
                        if (isFuture) theme = { text: 'text-teal-500', bg: 'bg-teal-500', light: 'bg-teal-50', icon: Flag, label: 'Masa Depan' };
                        if (isPast) theme = { text: 'text-slate-500', bg: 'bg-slate-500', light: 'bg-slate-100', icon: CheckCircle2, label: 'Arsip' };

                        const IconComponent = isFuture ? Flag : isPast ? CheckCircle2 : MapPin;

                        return (
                            <div
                                key={year}
                                className={`transition-all duration-500 animate-enter ${isActive ? 'opacity-100' : 'opacity-80'} ${isCurrent ? 'ml-auto mr-4' : 'ml-4 mr-auto'}`}
                                style={{ animationDelay: `${idx * 0.2}s` }}
                            >

                                {/* --- Year Button --- */}
                                <div
                                    className={`flex flex-col ${isCurrent ? 'items-end' : 'items-start'} relative group cursor-pointer`}
                                    onClick={() => toggleYear(year)}
                                >

                                    {isCurrent && (
                                        <div className="absolute top-0 right-0 w-28 h-28 bg-blue-400 rounded-full blur-3xl opacity-20 animate-pulse pointer-events-none"></div>
                                    )}

                                    <button
                                        className={`relative focus:outline-none transform transition-transform duration-300 active:scale-95 ${isActive ? 'animate-float' : ''}`}
                                    >
                                        <div className={`w-24 h-24 flex items-center justify-center`}>
                                            <div className={`absolute inset-0 ${isPast ? 'bg-slate-200' : isFuture ? 'bg-teal-50' : 'bg-blue-600 shadow-xl shadow-blue-500/30'} rounded-[2.5rem] ${isCurrent ? 'rotate-12' : '-rotate-12'} transition-all duration-500 ${isActive ? 'scale-110' : 'scale-100'}`}></div>

                                            <Footprints
                                                size={48}
                                                className={`relative z-10 ${isPast ? 'text-slate-400' : isFuture ? 'text-teal-200' : 'text-white'} ${isCurrent ? 'rotate-12' : '-rotate-12'}`}
                                                fill={isCurrent ? "currentColor" : "none"}
                                                fillOpacity={0.2}
                                            />

                                            <div className={`absolute ${isCurrent ? '-top-2 -left-8' : '-top-2 -right-8'} ${isCurrent ? 'bg-blue-600 text-white border-white' : 'bg-white border-slate-100 ' + theme.text} border px-3 py-1.5 rounded-full text-[10px] font-bold shadow-sm flex items-center gap-1 whitespace-nowrap z-20 transition-transform duration-300 hover:scale-105`}>
                                                <IconComponent size={10} fill="currentColor" /> {theme.label}
                                            </div>
                                        </div>
                                    </button>

                                    <h2 className={`text-5xl font-black mt-3 tracking-tighter transition-colors ${theme.text} opacity-90`}>
                                        {year}
                                    </h2>
                                </div>

                                {/* --- Month List (Reversed Order) --- */}
                                <div className={`
                  mt-4 w-[85vw] max-w-[320px] bg-white rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.08)] border border-slate-100 overflow-hidden transition-all duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] origin-top relative z-20
                  ${isActive ? 'max-h-[800px] opacity-100 translate-y-0 mb-8' : 'max-h-0 opacity-0 -translate-y-4 mb-0'}
                `}>

                                    <div className="px-5 py-3 border-b border-slate-50 bg-slate-50/80 backdrop-blur-sm flex justify-between items-center sticky top-0 z-10">
                                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Timeline {year}</span>
                                        <span className="text-[10px] bg-white border border-slate-200 text-slate-500 px-2 py-0.5 rounded-full font-medium">
                                            {visibleMonths.length} Bulan
                                        </span>
                                    </div>

                                    <div className="flex flex-col">
                                        {visibleMonths.length > 0 ? (
                                            visibleMonths.map((data, idx) => {
                                                const isThisMonth = year === currentDate.getFullYear() && data.id === currentDate.getMonth();
                                                const net = data.income - data.expense;

                                                return (
                                                    <div key={idx} className={`relative group px-5 py-4 border-b border-slate-50 hover:bg-slate-50 transition-colors cursor-pointer ${isThisMonth ? 'bg-blue-50/30' : ''}`}>
                                                        {isThisMonth && <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-600"></div>}

                                                        <div className="flex items-center gap-4">
                                                            <div className={`
                                w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 border transition-all duration-300
                                ${isThisMonth
                                                                    ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-500/20 scale-105'
                                                                    : 'bg-white border-slate-100 text-slate-400 group-hover:border-blue-200 group-hover:scale-105'}
                              `}>
                                                                <span className="text-[9px] font-bold uppercase tracking-tight opacity-80">{data.monthName.substring(0, 3)}</span>
                                                                <span className="text-lg font-bold leading-none">{data.id + 1}</span>
                                                            </div>

                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex justify-between items-start mb-1">
                                                                    <div>
                                                                        <h4 className={`text-sm font-bold truncate ${isThisMonth ? 'text-blue-700' : 'text-slate-700'}`}>
                                                                            {data.monthName}
                                                                        </h4>
                                                                        {data.note && (
                                                                            <p className="text-[10px] text-slate-400 italic mt-0.5 truncate max-w-[120px]">{data.note}</p>
                                                                        )}
                                                                    </div>

                                                                    {isFuture ? (
                                                                        <span className="text-[10px] text-teal-600 font-bold bg-teal-50 px-2 py-1 rounded-lg">Rencana</span>
                                                                    ) : (
                                                                        <div className="text-right">
                                                                            <span className={`text-xs font-bold block ${net > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                                                {net > 0 ? '+' : ''} {formatRupiah(net)}
                                                                            </span>
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                {!isFuture && (
                                                                    <div className="flex items-center gap-1 mt-2">
                                                                        <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden flex">
                                                                            <div style={{ width: '60%', transition: 'width 1s ease-out' }} className="bg-emerald-300 h-full"></div>
                                                                            <div style={{ width: '30%', transition: 'width 1s ease-out' }} className="bg-rose-300 h-full"></div>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        ) : (
                                            <div className="py-10 text-center flex flex-col items-center justify-center text-slate-300">
                                                <div className="bg-slate-50 p-3 rounded-full mb-3">
                                                    <Lock size={24} className="opacity-50" />
                                                </div>
                                                <p className="text-sm font-bold text-slate-400">Belum Terbuka</p>
                                                <p className="text-[10px] mt-1 max-w-[180px] leading-relaxed">
                                                    Jejak masa depan akan terbuka seiring berjalannya waktu.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    <div className="h-12"></div>
                </div>
            </div>
        </div>
    );
}