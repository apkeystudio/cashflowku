import {
    ArrowLeft,
    Bell,
    ChevronRight,
    CreditCard,
    Globe,
    HelpCircle,
    Lock,
    LogOut,
    Moon,
    Shield,
    Smartphone,
    User
} from 'lucide-react';
import React, { useState } from 'react';

export default function SettingsPage() {
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);
    const [biometricsEnabled, setBiometricsEnabled] = useState(false);

    // Reusable Toggle Switch Component
    const ToggleSwitch = ({ checked, onChange }) => (
        <button
            onClick={() => onChange(!checked)}
            className={`w-12 h-6 rounded-full p-1 transition-colors duration-300 ${checked ? 'bg-blue-600' : 'bg-slate-200'}`}
        >
            <div className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-transform duration-300 ${checked ? 'translate-x-6' : 'translate-x-0'}`}></div>
        </button>
    );

    // Reusable Setting Item Component
    const SettingItem = ({ icon: Icon, title, subtitle, rightElement, onClick, isDanger }) => (
        <div
            onClick={onClick}
            className="flex items-center justify-between p-4 hover:bg-slate-50 transition-colors cursor-pointer first:rounded-t-2xl last:rounded-b-2xl border-b border-slate-50 last:border-0"
        >
            <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isDanger ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'}`}>
                    <Icon size={20} />
                </div>
                <div>
                    <h4 className={`text-sm font-bold ${isDanger ? 'text-rose-600' : 'text-slate-700'}`}>{title}</h4>
                    {subtitle && <p className="text-[10px] text-slate-400 font-medium">{subtitle}</p>}
                </div>
            </div>
            <div>
                {rightElement || <ChevronRight size={18} className="text-slate-300" />}
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-slate-50 flex justify-center font-sans text-slate-800">
            <div className="w-full max-w-md bg-white relative shadow-2xl flex flex-col h-screen overflow-hidden">

                {/* --- Header --- */}
                <div className="bg-white px-6 pt-12 pb-4 flex justify-between items-center z-20 border-b border-slate-50">
                    <button className="p-2 -ml-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                        <ArrowLeft size={24} />
                    </button>
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Pengaturan</h2>
                    <div className="w-10"></div> {/* Spacer */}
                </div>

                {/* --- Main Content --- */}
                <div className="flex-1 overflow-y-auto hide-scrollbar pb-24 px-6 pt-6">

                    {/* 1. Profile Card */}
                    <div className="bg-white p-4 rounded-[2rem] border border-slate-100 shadow-sm mb-6 flex items-center gap-4">
                        <div className="w-16 h-16 rounded-full bg-slate-200 overflow-hidden border-2 border-white shadow-md">
                            <div className="w-full h-full bg-slate-300 flex items-center justify-center text-slate-500">
                                <User size={32} />
                            </div>
                            {/* Image placeholder: <img src="..." /> */}
                        </div>
                        <div className="flex-1">
                            <h3 className="text-lg font-black text-slate-800">Budi Santoso</h3>
                            <p className="text-xs text-slate-400 font-medium mb-2">budi.santoso@email.com</p>
                            <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-1 rounded-lg">
                                Member Premium
                            </span>
                        </div>
                        <button className="p-2 text-blue-600 hover:bg-blue-50 rounded-full transition-colors">
                            <ChevronRight size={20} />
                        </button>
                    </div>

                    {/* 2. General Settings */}
                    <div className="mb-6">
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 ml-2">Umum</h3>
                        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
                            <SettingItem
                                icon={Bell}
                                title="Notifikasi"
                                subtitle="Info transaksi & pengingat"
                                rightElement={<ToggleSwitch checked={notificationsEnabled} onChange={setNotificationsEnabled} />}
                            />
                            <SettingItem
                                icon={Globe}
                                title="Bahasa"
                                subtitle="Indonesia"
                            />
                            <SettingItem
                                icon={Moon}
                                title="Mode Gelap"
                                subtitle="Mati"
                                rightElement={<span className="text-xs font-bold text-slate-400 mr-2">Off</span>}
                            />
                        </div>
                    </div>

                    {/* 3. Security Settings */}
                    <div className="mb-6">
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 ml-2">Keamanan</h3>
                        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
                            <SettingItem
                                icon={Shield}
                                title="Keamanan Biometrik"
                                subtitle="Masuk dengan wajah/sidik jari"
                                rightElement={<ToggleSwitch checked={biometricsEnabled} onChange={setBiometricsEnabled} />}
                            />
                            <SettingItem
                                icon={Lock}
                                title="Ganti PIN / Kata Sandi"
                            />
                            <SettingItem
                                icon={Smartphone}
                                title="Perangkat Terhubung"
                                subtitle="iPhone 13 Pro, iPad Mini"
                            />
                        </div>
                    </div>

                    {/* 4. Support & Logout */}
                    <div className="mb-8">
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 ml-2">Lainnya</h3>
                        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm mb-6">
                            <SettingItem
                                icon={HelpCircle}
                                title="Pusat Bantuan"
                            />
                            <SettingItem
                                icon={CreditCard}
                                title="Langganan"
                                subtitle="Kelola paket premium"
                            />
                        </div>

                        <button className="w-full flex items-center justify-center gap-2 p-4 rounded-2xl border border-rose-100 bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors font-bold text-sm">
                            <LogOut size={18} />
                            Keluar Aplikasi
                        </button>

                        <p className="text-center text-[10px] text-slate-400 mt-6">
                            Versi Aplikasi 2.4.0 (Build 1024)
                        </p>
                    </div>

                </div>

            </div>
        </div>
    );
}