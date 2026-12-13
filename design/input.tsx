import {
    ArrowLeft,
    Briefcase,
    Calendar,
    Camera,
    Check,
    ChevronDown,
    DollarSign,
    FileText,
    Gift,
    Image as ImageIcon,
    PieChart,
    Plus,
    TrendingUp,
    X
} from 'lucide-react';
import React, { useRef, useState } from 'react';

export default function AddIncomePage() {
    const [amount, setAmount] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('Salary');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [note, setNote] = useState('');

    const [isCategoryOpen, setIsCategoryOpen] = useState(false);
    const [selectedImage, setSelectedImage] = useState(null);
    const fileInputRef = useRef(null);

    const categories = [
        { id: 'Salary', name: 'Gaji Bulanan', icon: Briefcase },
        { id: 'Bonus', name: 'Bonus Tahunan', icon: Gift },
        { id: 'Investment', name: 'Hasil Investasi', icon: TrendingUp },
        { id: 'Freelance', name: 'Proyek Freelance', icon: DollarSign },
        { id: 'Dividen', name: 'Dividen Saham', icon: PieChart },
    ];

    const activeCategory = categories.find(c => c.id === selectedCategory);

    const handleAmountChange = (e) => {
        const value = e.target.value.replace(/[^0-9]/g, '');
        setAmount(value);
    };

    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setSelectedImage(reader.result);
            };
            reader.readAsDataURL(file);
        }
    };

    const removeImage = () => {
        setSelectedImage(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const formatRupiahDisplay = (val) => {
        if (!val) return '0';
        return new Intl.NumberFormat('id-ID').format(val);
    };

    return (
        <div className="min-h-screen bg-slate-50 flex justify-center font-sans text-slate-800">
            <div className="w-full max-w-md bg-white relative shadow-2xl flex flex-col h-screen overflow-hidden">

                {/* --- Header (White Theme) --- */}
                <div className="bg-white px-6 pt-12 pb-4 flex justify-between items-center z-20 border-b border-slate-50">
                    <button className="p-2 -ml-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                        <ArrowLeft size={24} />
                    </button>
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Pemasukan Baru</h2>
                    <button className="p-2 -mr-2 text-slate-400 hover:text-slate-800 transition-colors rounded-full hover:bg-slate-50">
                        <Plus size={24} />
                    </button>
                </div>

                {/* --- Main Content --- */}
                <div className="flex-1 px-6 pt-6 relative z-30 overflow-y-auto hide-scrollbar pb-28">

                    {/* 1. Input Nominal (Form Style - Clean) */}
                    <div className="mb-6">
                        <div className="group bg-white p-1 rounded-2xl border border-slate-100 shadow-sm focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                            <div className="flex items-center px-4 py-4">
                                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl mr-4 group-focus-within:bg-blue-600 group-focus-within:text-white transition-colors">
                                    <span className="font-black text-xl">Rp</span>
                                </div>
                                <div className="flex-1">
                                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Input Jumlah Uang</label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        value={formatRupiahDisplay(amount)}
                                        onChange={handleAmountChange}
                                        placeholder="0"
                                        className="w-full text-2xl font-bold text-slate-800 focus:outline-none bg-transparent mt-1 placeholder:text-slate-300"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 2. Kategori Sumber (Select2 Style Dropdown) */}
                    <div className="mb-6 relative">
                        <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 ml-1">Kategori Sumber</label>

                        <button
                            onClick={() => setIsCategoryOpen(!isCategoryOpen)}
                            className="w-full flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-100 shadow-sm hover:border-blue-200 transition-all focus:ring-2 focus:ring-blue-100 outline-none group"
                        >
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-100 transition-colors">
                                    <activeCategory.icon size={20} />
                                </div>
                                <span className="font-bold text-slate-700 text-sm">{activeCategory.name}</span>
                            </div>
                            <ChevronDown size={20} className={`text-slate-400 transition-transform ${isCategoryOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Dropdown Options */}
                        {isCategoryOpen && (
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-100 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                {categories.map((cat) => (
                                    <button
                                        key={cat.id}
                                        onClick={() => {
                                            setSelectedCategory(cat.id);
                                            setIsCategoryOpen(false);
                                        }}
                                        className={`w-full flex items-center gap-3 p-3 hover:bg-blue-50 transition-colors ${selectedCategory === cat.id ? 'bg-blue-50/50 text-blue-700' : 'text-slate-600'}`}
                                    >
                                        <div className={`p-2 rounded-lg ${selectedCategory === cat.id ? 'bg-blue-100 text-blue-600' : 'bg-slate-50 text-slate-400'}`}>
                                            <cat.icon size={16} />
                                        </div>
                                        <span className={`text-sm ${selectedCategory === cat.id ? 'font-bold' : 'font-medium'}`}>{cat.name}</span>
                                        {selectedCategory === cat.id && <Check size={16} className="ml-auto text-blue-600" />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 3. Detail Input Section */}
                    <div className="space-y-4">
                        {/* Tanggal */}
                        <div className="group bg-white p-1 rounded-2xl border border-slate-100 shadow-sm focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                            <div className="flex items-center px-4 py-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl mr-4 group-focus-within:bg-blue-600 group-focus-within:text-white transition-colors">
                                    <Calendar size={20} />
                                </div>
                                <div className="flex-1">
                                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tanggal Terima</label>
                                    <input
                                        type="date"
                                        value={date}
                                        onChange={(e) => setDate(e.target.value)}
                                        className="w-full text-sm font-bold text-slate-700 focus:outline-none bg-transparent mt-0.5"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Memo Note */}
                        <div className="group bg-white p-1 rounded-2xl border border-slate-100 shadow-sm focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                            <div className="flex items-start px-4 py-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl mr-4 mt-1 group-focus-within:bg-blue-600 group-focus-within:text-white transition-colors">
                                    <FileText size={20} />
                                </div>
                                <div className="flex-1">
                                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Memo / Catatan</label>
                                    <textarea
                                        rows="2"
                                        value={note}
                                        onChange={(e) => setNote(e.target.value)}
                                        placeholder="Tulis detail pemasukan di sini..."
                                        className="w-full text-sm font-medium text-slate-700 focus:outline-none bg-transparent mt-1 placeholder:text-slate-300 resize-none"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Upload Gambar / Bukti */}
                        <div className="relative">
                            <input
                                type="file"
                                ref={fileInputRef}
                                accept="image/*"
                                onChange={handleImageUpload}
                                className="hidden"
                            />

                            {!selectedImage ? (
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full flex items-center justify-center gap-3 p-4 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50/30 transition-all group"
                                >
                                    <div className="p-2 bg-slate-100 rounded-full group-hover:bg-blue-100 transition-colors">
                                        <Camera size={20} />
                                    </div>
                                    <span className="text-sm font-bold">Upload Bukti / Foto</span>
                                </button>
                            ) : (
                                <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-sm group">
                                    <img src={selectedImage} alt="Bukti" className="w-full h-48 object-cover" />
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                        <button
                                            onClick={removeImage}
                                            className="bg-white/20 backdrop-blur text-white p-2 rounded-full hover:bg-rose-500 transition-colors"
                                        >
                                            <X size={24} />
                                        </button>
                                    </div>
                                    <div className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] px-2 py-1 rounded-md flex items-center gap-1">
                                        <ImageIcon size={10} />
                                        Bukti Terlampir
                                    </div>
                                </div>
                            )}
                        </div>

                    </div>

                </div>

                {/* --- Bottom Action Button --- */}
                <div className="absolute bottom-0 left-0 right-0 p-6 bg-white border-t border-slate-50 z-40">
                    <button className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-2xl shadow-xl shadow-blue-500/30 flex items-center justify-center gap-2 transition-transform active:scale-95">
                        <Check size={20} strokeWidth={3} />
                        Simpan Pemasukan
                    </button>
                </div>

            </div>
        </div>
    );
}