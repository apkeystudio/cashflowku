import {
    ArrowRight,
    CheckCircle2,
    Flag,
    Footprints,
    MapPin,
    Sparkles
} from 'lucide-react';
import React, { useState } from 'react';

export default function WalkthroughApp() {
    const [step, setStep] = useState(0);

    const slides = [
        {
            id: 1,
            title: "Mulai Jejakmu",
            desc: "Setiap keputusan finansial adalah satu langkah dalam perjalanan hidup. Rekam jejaknya mulai hari ini.",
            icon: Footprints,
            color: "text-blue-600",
            bgInfo: "bg-blue-600",
            bgIcon: "bg-blue-100"
        },
        {
            id: 2,
            title: "Intip Masa Depan",
            desc: "Jangan hanya menebak. Tetapkan target tahun depan dan lihat estimasi posisi keuanganmu.",
            icon: Flag,
            color: "text-teal-600",
            bgInfo: "bg-teal-500",
            bgIcon: "bg-teal-100"
        },
        {
            id: 3,
            title: "Pahami Masa Lalu",
            desc: "Arsip otomatis tahun-tahun sebelumnya membantumu belajar dari pola pengeluaran lama.",
            icon: MapPin,
            color: "text-slate-600",
            bgInfo: "bg-slate-800",
            bgIcon: "bg-slate-200"
        }
    ];

    const handleNext = () => {
        if (step < slides.length - 1) {
            setStep(step + 1);
        } else {
            // Logic setelah selesai (Misal: Navigate ke App)
            console.log("Walkthrough Complete");
            alert("Masuk ke Aplikasi Utama...");
        }
    };

    const CurrentIcon = slides[step].icon;

    return (
        <div className="min-h-screen bg-slate-50 flex justify-center font-sans overflow-hidden text-slate-800">
            <div className="w-full max-w-md bg-white relative shadow-2xl overflow-hidden flex flex-col justify-between">

                {/* --- Global Styles for Animations --- */}
                <style>{`
          @keyframes draw { from { stroke-dashoffset: 2000; } to { stroke-dashoffset: 0; } }
          @keyframes float { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-10px); } }
          @keyframes fadeInSlide { from { opacity: 0; transform: translateY(30px); } to { opacity: 1; transform: translateY(0); } }
          .animate-draw { stroke-dasharray: 2000; stroke-dashoffset: 2000; animation: draw 2.5s ease-out forwards; }
          .animate-float { animation: float 4s ease-in-out infinite; }
          .animate-enter { opacity: 0; animation: fadeInSlide 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) forwards; }
      `}</style>

                {/* Background Decor */}
                <div className="absolute inset-0 z-0 opacity-[0.03]"
                    style={{ backgroundImage: 'radial-gradient(#444 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
                </div>

                {/* Animated Path Background */}
                <svg className="absolute top-0 left-0 w-full h-[60%] z-0 pointer-events-none transition-all duration-1000 ease-in-out"
                    style={{ transform: `translateX(${-step * 20}px)` }}>
                    <path d="M -100 600 C 50 500, 200 400, 400 100"
                        fill="none" stroke="#E2E8F0" strokeWidth="60" strokeLinecap="round" />
                </svg>

                {/* Skip Button */}
                <div className="flex justify-end p-6 z-20">
                    <button onClick={() => alert("Skip ke Home")} className="text-sm font-bold text-slate-400 hover:text-slate-600 transition-colors">
                        Lewati
                    </button>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 flex flex-col items-center justify-center px-8 z-10">

                    {/* Animated Icon Container */}
                    <div key={step} className="relative mb-12 animate-enter">
                        <div className={`absolute inset-0 ${slides[step].bgInfo} rounded-[3rem] blur-3xl opacity-20 animate-pulse`}></div>
                        <div className={`w-40 h-40 ${slides[step].bgIcon} rounded-[2.5rem] rotate-12 flex items-center justify-center shadow-2xl shadow-slate-200 animate-float`}>
                            <CurrentIcon size={64} className={`${slides[step].color} -rotate-12`} strokeWidth={1.5} />

                            {/* Decorative Badge */}
                            <div className="absolute -bottom-4 -right-4 bg-white px-4 py-2 rounded-xl shadow-lg flex items-center gap-2">
                                <Sparkles size={16} className="text-yellow-400 fill-yellow-400" />
                                <span className="text-xs font-bold text-slate-600">Langkah {step + 1}</span>
                            </div>
                        </div>
                    </div>

                    {/* Text Content */}
                    <div key={`text-${step}`} className="text-center animate-enter" style={{ animationDelay: '0.1s' }}>
                        <h1 className="text-3xl font-black text-slate-800 mb-4 tracking-tight leading-tight">
                            {slides[step].title}
                        </h1>
                        <p className="text-slate-500 font-medium leading-relaxed">
                            {slides[step].desc}
                        </p>
                    </div>
                </div>

                {/* Bottom Navigation */}
                <div className="p-8 z-20">
                    <div className="flex items-center justify-between">

                        {/* Indicators */}
                        <div className="flex gap-2">
                            {slides.map((_, idx) => (
                                <div
                                    key={idx}
                                    className={`h-2 rounded-full transition-all duration-500 ${idx === step ? `w-8 ${slides[step].bgInfo}` : 'w-2 bg-slate-200'
                                        }`}
                                />
                            ))}
                        </div>

                        {/* Next Button */}
                        <button
                            onClick={handleNext}
                            className={`w-16 h-16 rounded-full ${slides[step].bgInfo} text-white flex items-center justify-center shadow-xl shadow-slate-300 transition-all duration-300 hover:scale-110 active:scale-95`}
                        >
                            {step === slides.length - 1 ? (
                                <CheckCircle2 size={28} />
                            ) : (
                                <ArrowRight size={28} />
                            )}
                        </button>
                    </div>
                </div>

            </div>
        </div>
    );
}