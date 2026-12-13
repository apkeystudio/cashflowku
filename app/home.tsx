import { useAnalytics, useDatabase } from '@/database';
import { useRouter, useFocusEffect } from 'expo-router';
import {
    CheckCircle2,
    Flag,
    Footprints,
    Lock,
    MapPin,
    Plus
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    Easing,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

const { width, height } = Dimensions.get('window');

// --- KONFIGURASI SIMULASI WAKTU ---
const MOCK_TODAY = new Date();

const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const AnimatedPath = Animated.createAnimatedComponent(Path);

// Bezier Calculation Helper
const getCubicBezierPosition = (t: number, p0: any, p1: any, p2: any, p3: any) => {
    const k = 1 - t;
    const x = k * k * k * p0.x + 3 * k * k * t * p1.x + 3 * k * t * t * p2.x + t * t * t * p3.x;
    const y = k * k * k * p0.y + 3 * k * k * t * p1.y + 3 * k * t * t * p2.y + t * t * t * p3.y;
    return { x, y };
};

// Simple Shoe/Foot Shape Component
const FootIcon = ({ color }: { color: string }) => (
    <View style={{
        width: 14,
        height: 28,
        backgroundColor: color,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: 'white',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
        elevation: 5,
    }} />
);

const Walker = ({ width, height }: { width: number, height: number }) => {
    const animatedValue = useRef(new Animated.Value(0)).current;

    // State for Position and Angle
    const [pos, setPos] = useState({ x: width * 0.25, y: height });
    const [angle, setAngle] = useState('0rad');
    const prevPos = useRef({ x: width * 0.25, y: height });

    // Step Animations (Left and Right)
    const leftStep = useRef(new Animated.Value(0)).current;
    const rightStep = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        // Main movement loop (Walk up the path)
        const loop = Animated.loop(
            Animated.timing(animatedValue, {
                toValue: 1,
                duration: 20000,
                easing: Easing.linear,
                useNativeDriver: false,
            })
        );
        loop.start();

        // Alternating Step Animation loop
        const stepLoop = Animated.loop(
            Animated.sequence([
                // Left Step
                Animated.parallel([
                    Animated.timing(leftStep, { toValue: 1, duration: 400, useNativeDriver: false }),
                    Animated.timing(rightStep, { toValue: 0, duration: 400, useNativeDriver: false })
                ]),
                // Right Step
                Animated.parallel([
                    Animated.timing(leftStep, { toValue: 0, duration: 400, useNativeDriver: false }),
                    Animated.timing(rightStep, { toValue: 1, duration: 400, useNativeDriver: false })
                ])
            ])
        );
        stepLoop.start();

        const listener = animatedValue.addListener(({ value }) => {
            const t = value;
            let currentPos = { x: 0, y: 0 };

            // Define Control Points (Must match SVG path)
            const p0 = { x: width * 0.25, y: height };
            const p1 = { x: width * 0.25, y: height * 0.8 };
            const p2 = { x: width * 0.75, y: height * 0.8 };
            const p3 = { x: width * 0.75, y: height * 0.5 };

            const p4 = { x: width * 0.75, y: height * 0.2 };
            const p5 = { x: width * 0.25, y: height * 0.2 };
            const p6 = { x: width * 0.25, y: -50 };

            if (t <= 0.5) {
                const localT = t * 2;
                currentPos = getCubicBezierPosition(localT, p0, p1, p2, p3);
            } else {
                const localT = (t - 0.5) * 2;
                currentPos = getCubicBezierPosition(localT, p3, p4, p5, p6);
            }

            // Calculate Rotation Angle
            const dx = currentPos.x - prevPos.current.x;
            const dy = currentPos.y - prevPos.current.y;

            if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
                // Determine angle. 
                // atan2(y, x) -> +90 deg offset because feet point "Up" naturally
                const rot = Math.atan2(dy, dx) + Math.PI / 2;
                setAngle(`${rot}rad`);
                prevPos.current = currentPos;
            }

            setPos(currentPos);
        });

        return () => {
            animatedValue.removeAllListeners();
            loop.stop();
            stepLoop.stop();
        };
    }, [width, height]);

    return (
        <View
            style={{
                position: 'absolute',
                left: pos.x,
                top: pos.y,
                width: 0,
                height: 0,
                alignItems: 'center',
                justifyContent: 'center',
                transform: [{ rotate: angle }],
                zIndex: 10,
            }}
        >
            {/* Feet Container (Offset from center) */}
            <View style={{ flexDirection: 'row', width: 40, justifyContent: 'space-between', marginLeft: -20, marginTop: -15 }}>
                {/* Left Foot */}
                <Animated.View style={{
                    opacity: leftStep.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
                    transform: [
                        { scale: leftStep.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) },
                        { translateY: leftStep.interpolate({ inputRange: [0, 1], outputRange: [10, -10] }) } // Move forward relative to center
                    ]
                }}>
                    <FootIcon color="#3B82F6" />
                </Animated.View>

                {/* Right Foot */}
                <Animated.View style={{
                    opacity: rightStep.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
                    transform: [
                        { scale: rightStep.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) },
                        { translateY: rightStep.interpolate({ inputRange: [0, 1], outputRange: [10, -10] }) } // Move forward relative to center
                    ]
                }}>
                    <FootIcon color="#3B82F6" />
                </Animated.View>
            </View>
        </View>
    );
};

export default function HomeScreen() {
    const [activeYear, setActiveYear] = useState<number | null>(null);
    const [currentDate] = useState(MOCK_TODAY);
    const router = useRouter();
    const insets = useSafeAreaInsets();

    const { isReady } = useDatabase();
    const { getYearlySummary, getAvailableYears, getForecast } = useAnalytics();

    // Dynamic data state
    const [availableYears, setAvailableYears] = useState<number[]>([]);
    const [database, setDatabase] = useState<Record<number, any[]>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [showYearPicker, setShowYearPicker] = useState(false);
    const [forecast, setForecast] = useState<Awaited<ReturnType<typeof getForecast>>>(null);

    // Generate years that can be added (not already in roadmap)
    const getYearsToAdd = () => {
        const currentYear = new Date().getFullYear();
        // Generate range: 5 years back and 2 years forward
        const possibleYears: number[] = [];
        for (let y = currentYear - 10; y <= currentYear + 2; y++) {
            if (!availableYears.includes(y)) {
                possibleYears.push(y);
            }
        }
        return possibleYears.sort((a, b) => b - a); // Sorted descending
    };

    // Add year to roadmap
    const handleAddYear = (year: number) => {
        setShowYearPicker(false);
        // Add the year to available years
        const newYears = [...availableYears, year].sort((a, b) => b - a);
        setAvailableYears(newYears);
        // Initialize empty data for the year
        setDatabase(prev => ({
            ...prev,
            [year]: MONTH_NAMES.map((name, idx) => ({
                id: idx,
                monthName: name,
                income: 0,
                expense: 0,
                balance: 0,
                note: ''
            }))
        }));
    };

    // Initial Data Fetch
    useFocusEffect(
        React.useCallback(() => {
            const loadData = async () => {
                if (!isReady) return;

                try {
                    // 1. Get years
                    const years = await getAvailableYears();
                    const currentYear = new Date().getFullYear();
                    const now = new Date();
                    setForecast(await getForecast(now.getMonth() + 1, now.getFullYear()));

                    // Ensure current year and next year are always present for "Future" context
                    const yearSet = new Set(years);
                    yearSet.add(currentYear);
                    yearSet.add(currentYear + 1);

                    // Filter out unrealistic future years (e.g. 2048 or anything beyond next year)
                    const sortedYears = Array.from(yearSet)
                        .filter(y => y <= currentYear + 1)
                        .sort((a, b) => b - a);

                    setAvailableYears(sortedYears);

                    // 2. Get summaries for each year
                    const dbData: Record<number, any[]> = {};

                    for (const year of sortedYears) {
                        const yearlySummary = await getYearlySummary(year);

                        // Transform to match UI needs
                        dbData[year] = yearlySummary.map((item) => ({
                            id: item.month - 1, // 0-indexed
                            monthName: MONTH_NAMES[item.month - 1],
                            income: item.income,
                            expense: item.expense,
                            balance: item.balance,
                            note: '' // Note fetching could be added if needed
                        }));
                    }

                    setDatabase(dbData);
                    setIsLoading(false);
                } catch (error) {
                    console.error("Failed to load timeline data", error);
                    setIsLoading(false);
                }
            };
            loadData();
        }, [isReady, getYearlySummary, getAvailableYears, getForecast])
    );

    // Animations
    const pathDrawAnim = useRef(new Animated.Value(2000)).current;
    const floatAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        // Path drawing animation
        Animated.timing(pathDrawAnim, {
            toValue: 0,
            duration: 2500,
            easing: Easing.out(Easing.ease),
            useNativeDriver: false, // SVG props often don't support native driver
        }).start();

        // Float animation loop
        Animated.loop(
            Animated.sequence([
                Animated.timing(floatAnim, {
                    toValue: -10,
                    duration: 2000,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(floatAnim, {
                    toValue: 0,
                    duration: 2000,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, []);

    const toggleYear = (year: number) => {
        setActiveYear(activeYear === year ? null : year);
    };

    const navigateToCashflow = (year: number, month: any) => {
        router.push({
            pathname: '/cashflow',
            params: {
                year: year,
                month: month.id + 1,
                monthName: month.monthName,
            },
        });
    };

    const getVisibleMonths = (year: number, allMonthsData: any[]) => {
        if (!allMonthsData) return [];

        const currentYear = currentDate.getFullYear();
        const currentMonthIndex = currentDate.getMonth();
        const currentDay = currentDate.getDate();

        let months: any[] = [];

        if (year < currentYear) {
            months = [...allMonthsData];
        } else if (year > currentYear) {
            if (currentMonthIndex === 11 && currentDay > 25 && year === currentYear + 1) {
                months = [allMonthsData[0]];
            } else {
                months = [];
            }
        } else if (year === currentYear) {
            let visibleLimit = currentMonthIndex;
            if (currentDay > 25) visibleLimit += 1;
            months = allMonthsData.filter((_, index) => index <= visibleLimit);
        }

        return months.reverse();
    };

    const formatRupiah = (val: number) => {
        if (!val) return '0';
        return (val / 1000000).toFixed(1) + 'Jt';
    };

    // Calculate dynamic height for SVG based on number of years
    const roadmapHeight = Math.max(height * 1.5, availableYears.length * 300);

    return (
        <View style={styles.container}>
            <View style={styles.backgroundPattern} />

            {/* Dynamic Roadmap Line */}
            <Svg
                style={styles.svgBackground}
                width={width}
                height={roadmapHeight}
            >
                <AnimatedPath
                    d={`M ${width * 0.25} ${roadmapHeight} 
                        C ${width * 0.25} ${roadmapHeight * 0.8}, ${width * 0.75} ${roadmapHeight * 0.8}, ${width * 0.75} ${roadmapHeight * 0.5} 
                        C ${width * 0.75} ${roadmapHeight * 0.2}, ${width * 0.25} ${roadmapHeight * 0.2}, ${width * 0.25} -50`}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth={40}
                    strokeLinecap="round"
                    strokeDasharray={roadmapHeight * 2}
                    strokeDashoffset={pathDrawAnim.interpolate({
                        inputRange: [0, 2000],
                        outputRange: [0, roadmapHeight * 2]
                    })}
                />
            </Svg>

            {/* Animated Walker */}
            {!isLoading && availableYears.length > 0 && (
                <Walker width={width} height={roadmapHeight} />
            )}

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={[
                    styles.scrollContent,
                    {
                        paddingTop: 48 + insets.top,
                        paddingBottom: 100 + insets.bottom
                    }
                ]}
                showsVerticalScrollIndicator={false}
            >
                <View style={[styles.headerStatus, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                    <Text style={styles.headerStatusText}>
                        Perjalananku: <Text style={styles.headerStatusBold}>
                            {currentDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                        </Text>
                    </Text>
                    <TouchableOpacity
                        onPress={() => setShowYearPicker(true)}
                        style={{ padding: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 12 }}
                    >
                        <Plus size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>

                {forecast && (
                    <TouchableOpacity style={styles.forecastCard} onPress={() => router.push('/rekap')}>
                        <Text style={styles.forecastLabel}>Perkiraan saldo akhir bulan</Text>
                        <Text style={styles.forecastValue}>
                            {new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(forecast.projectedBalance)}
                        </Text>
                        <Text style={styles.forecastLink}>Lihat detail →</Text>
                    </TouchableOpacity>
                )}

                {availableYears.map((year, idx) => {
                    const isFuture = year > currentDate.getFullYear();
                    const isPast = year < currentDate.getFullYear();
                    const isCurrent = year === currentDate.getFullYear();
                    const isActive = activeYear === year;

                    const visibleMonths = getVisibleMonths(year, database[year]);

                    // Theme colors
                    let theme = {
                        text: '#3B82F6',
                        bg: '#3B82F6',
                        light: '#DBEAFE',
                        label: 'Posisi Anda',
                        Icon: MapPin
                    };

                    if (isFuture) {
                        theme = {
                            text: '#14B8A6',
                            bg: '#14B8A6',
                            light: '#CCFBF1',
                            label: 'Masa Depan',
                            Icon: Flag
                        };
                    }

                    if (isPast) {
                        theme = {
                            text: '#64748B',
                            bg: '#64748B',
                            light: '#E2E8F0',
                            label: 'Arsip',
                            Icon: CheckCircle2
                        };
                    }

                    const IconComponent = theme.Icon;
                    const alignment = isCurrent ? 'right' : (idx % 2 === 0 ? 'left' : 'right');
                    const containerStyle = alignment === 'right' ? styles.yearContainerRight : styles.yearContainerLeft;
                    const buttonStyle = alignment === 'right' ? styles.yearButtonRight : styles.yearButtonLeft;

                    return (
                        <Animated.View
                            key={year}
                            style={[
                                styles.yearContainer,
                                containerStyle,
                                { opacity: 1 }
                            ]}
                        >
                            <TouchableOpacity
                                style={[styles.yearButton, buttonStyle]}
                                onPress={() => toggleYear(year)}
                                activeOpacity={0.9}
                            >
                                {isCurrent && (
                                    <View style={[styles.glowEffect, { opacity: 0.2 }]} />
                                )}

                                <Animated.View
                                    style={[
                                        styles.iconWrapper,
                                        isActive && { transform: [{ translateY: floatAnim }] }
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.iconContainer,
                                            {
                                                backgroundColor: isPast ? '#E2E8F0' : isFuture ? theme.light : theme.bg,
                                                transform: [{ rotate: alignment === 'right' ? '12deg' : '-12deg' }],
                                            },
                                            isCurrent && styles.iconContainerShadow,
                                            isActive && { transform: [{ rotate: alignment === 'right' ? '12deg' : '-12deg' }, { scale: 1.1 }] }
                                        ]}
                                    >
                                        <View style={{ transform: [{ rotate: alignment === 'right' ? '-12deg' : '12deg' }] }}>
                                            <Footprints
                                                size={48}
                                                color={isPast ? '#94A3B8' : isFuture ? '#5EEAD4' : '#FFFFFF'}
                                                fill={isCurrent ? '#FFFFFF' : 'none'}
                                                fillOpacity={0.2}
                                            />
                                        </View>
                                    </View>

                                    <View
                                        style={[
                                            styles.badge,
                                            alignment === 'right' ? styles.badgeLeft : styles.badgeRight,
                                            {
                                                backgroundColor: isCurrent ? theme.bg : '#FFFFFF',
                                                borderColor: isCurrent ? '#FFFFFF' : '#E2E8F0',
                                            }
                                        ]}
                                    >
                                        <IconComponent size={10} color={isCurrent ? '#FFFFFF' : theme.text} fill={isCurrent ? '#FFFFFF' : theme.text} />
                                        <Text style={[styles.badgeText, { color: isCurrent ? '#FFFFFF' : theme.text }]}>
                                            {theme.label}
                                        </Text>
                                    </View>
                                </Animated.View>

                                <Text style={[styles.yearText, { color: theme.text }]}>
                                    {year}
                                </Text>
                            </TouchableOpacity>

                            {isActive && (
                                <View style={styles.monthListContainer}>
                                    <View style={styles.monthListHeader}>
                                        <Text style={styles.monthListTitle}>Timeline {year}</Text>
                                        <View style={styles.monthCountBadge}>
                                            <Text style={styles.monthCountText}>{visibleMonths.length} Bulan</Text>
                                        </View>
                                    </View>

                                    {visibleMonths.length > 0 ? (
                                        visibleMonths.map((data: any, mIdx: number) => {
                                            const isThisMonth = year === currentDate.getFullYear() && data.id === currentDate.getMonth();
                                            const net = (data.income || 0) - (data.expense || 0);

                                            return (
                                                <TouchableOpacity
                                                    key={mIdx}
                                                    style={[styles.monthItem, isThisMonth && styles.monthItemActive]}
                                                    onPress={() => navigateToCashflow(year, data)}
                                                >
                                                    {isThisMonth && <View style={styles.monthIndicator} />}

                                                    <View style={[styles.monthIcon, isThisMonth && styles.monthIconActive]}>
                                                        <Text style={[styles.monthIconLabel, isThisMonth && styles.monthIconLabelActive]}>
                                                            {data.monthName.substring(0, 3).toUpperCase()}
                                                        </Text>
                                                        <Text style={[styles.monthIconNumber, isThisMonth && styles.monthIconNumberActive]}>
                                                            {data.id + 1}
                                                        </Text>
                                                    </View>

                                                    <View style={styles.monthInfo}>
                                                        <View style={styles.monthInfoRow}>
                                                            <View style={{ flex: 1 }}>
                                                                <Text style={[styles.monthName, isThisMonth && styles.monthNameActive]}>
                                                                    {data.monthName}
                                                                </Text>
                                                                {data.note && (
                                                                    <Text style={styles.monthNote}>{data.note}</Text>
                                                                )}
                                                            </View>

                                                            {isFuture ? (
                                                                <View style={styles.planBadge}>
                                                                    <Text style={styles.planBadgeText}>Rencana</Text>
                                                                </View>
                                                            ) : (
                                                                <Text style={[styles.netAmount, { color: net > 0 ? '#10B981' : '#F43F5E' }]}>
                                                                    {net >= 0 ? '+' : ''} {formatRupiah(net)}
                                                                </Text>
                                                            )}
                                                        </View>

                                                        {!isFuture && (
                                                            <View style={styles.progressBar}>
                                                                <View style={[styles.progressIncome, { width: '100%', position: 'absolute', opacity: 0.3 }]} />
                                                                <View
                                                                    style={[
                                                                        styles.progressExpense,
                                                                        {
                                                                            width: (data.income > 0)
                                                                                ? `${Math.min((data.expense / data.income) * 100, 100)}%`
                                                                                : (data.expense > 0 ? '100%' : '0%')
                                                                        }
                                                                    ]}
                                                                />
                                                            </View>
                                                        )}
                                                    </View>
                                                </TouchableOpacity>
                                            );
                                        })
                                    ) : (
                                        <View style={styles.emptyState}>
                                            <View style={styles.emptyIconBg}>
                                                <Lock size={24} color="#94A3B8" />
                                            </View>
                                            <Text style={styles.emptyTitle}>Belum Terbuka</Text>
                                            <Text style={styles.emptyDesc}>
                                                Jejak masa depan akan terbuka seiring berjalannya waktu.
                                            </Text>
                                        </View>
                                    )}
                                </View>
                            )}
                        </Animated.View>
                    );
                })}

                <View style={{ height: 50 }} />
            </ScrollView>

            {/* Year Picker Modal */}
            <Modal
                visible={showYearPicker}
                transparent
                animationType="fade"
                onRequestClose={() => setShowYearPicker(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Tambah Tahun</Text>
                        <Text style={styles.modalSubtitle}>Pilih tahun yang ingin ditambahkan ke roadmap</Text>

                        <ScrollView style={styles.yearList} showsVerticalScrollIndicator={false}>
                            {getYearsToAdd().length > 0 ? (
                                getYearsToAdd().map(year => (
                                    <TouchableOpacity
                                        key={year}
                                        style={styles.yearItem}
                                        onPress={() => handleAddYear(year)}
                                    >
                                        <Text style={styles.yearItemText}>{year}</Text>
                                        <View style={styles.yearItemBadge}>
                                            <Plus size={14} color="#3B82F6" />
                                        </View>
                                    </TouchableOpacity>
                                ))
                            ) : (
                                <View style={styles.emptyYearState}>
                                    <Text style={styles.emptyYearText}>Semua tahun sudah ada di roadmap</Text>
                                </View>
                            )}
                        </ScrollView>

                        <TouchableOpacity
                            style={styles.modalCloseButton}
                            onPress={() => setShowYearPicker(false)}
                        >
                            <Text style={styles.modalCloseText}>Tutup</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    backgroundPattern: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        opacity: 0.03,
    },
    svgBackground: {
        position: 'absolute',
        top: 0,
        left: 0,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 24,
    },
    headerStatus: {
        backgroundColor: 'rgba(15, 23, 42, 0.9)',
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        alignSelf: 'center',
        marginBottom: 48,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 5,
    },
    forecastCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginTop: -30, marginBottom: 24, borderWidth: 1, borderColor: '#DBEAFE' },
    forecastLabel: { color: '#64748B', fontSize: 12, fontWeight: '600' },
    forecastValue: { color: '#1E293B', fontSize: 20, fontWeight: '800', marginTop: 5 },
    forecastLink: { color: '#2563EB', fontSize: 12, fontWeight: '700', marginTop: 7, textAlign: 'right' },
    headerStatusText: {
        fontSize: 10,
        color: '#94A3B8',
    },
    headerStatusBold: {
        color: '#FFFFFF',
        fontWeight: '700',
    },
    yearContainer: {
        marginBottom: 64,
    },
    yearContainerLeft: {
        alignItems: 'flex-start',
        marginRight: 16,
    },
    yearContainerRight: {
        alignItems: 'flex-end',
        marginLeft: 16,
    },
    yearButton: {
        position: 'relative',
    },
    yearButtonLeft: {
        alignItems: 'flex-start',
    },
    yearButtonRight: {
        alignItems: 'flex-end',
    },
    glowEffect: {
        position: 'absolute',
        width: 112,
        height: 112,
        backgroundColor: '#60A5FA',
        borderRadius: 56,
        top: -8,
        right: -8,
    },
    iconWrapper: {
        position: 'relative',
    },
    iconContainer: {
        width: 96,
        height: 96,
        borderRadius: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    iconContainerShadow: {
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
        elevation: 10,
    },
    badge: {
        position: 'absolute',
        top: -8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    badgeLeft: {
        left: -32,
    },
    badgeRight: {
        right: -32,
    },
    badgeText: {
        fontSize: 10,
        fontWeight: '700',
    },
    yearText: {
        fontSize: 48,
        fontWeight: '900',
        marginTop: 12,
        letterSpacing: -2,
        opacity: 0.9,
    },
    monthListContainer: {
        marginTop: 16,
        width: width * 0.85,
        maxWidth: 320,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 30,
        elevation: 5,
        overflow: 'hidden',
        marginBottom: 32,
    },
    monthListHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 12,
        backgroundColor: 'rgba(248, 250, 252, 0.8)',
        borderBottomWidth: 1,
        borderBottomColor: '#F8FAFC',
    },
    monthListTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#94A3B8',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    monthCountBadge: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
    },
    monthCountText: {
        fontSize: 10,
        color: '#64748B',
        fontWeight: '500',
    },
    monthItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#F8FAFC',
    },
    monthItemActive: {
        backgroundColor: 'rgba(59, 130, 246, 0.03)',
    },
    monthIndicator: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: 4,
        backgroundColor: '#3B82F6',
    },
    monthIcon: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    monthIconActive: {
        backgroundColor: '#3B82F6',
        borderColor: '#3B82F6',
        shadowColor: '#3B82F6',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 5,
        transform: [{ scale: 1.05 }],
    },
    monthIconLabel: {
        fontSize: 9,
        fontWeight: '700',
        color: '#94A3B8',
        opacity: 0.8,
    },
    monthIconLabelActive: {
        color: 'rgba(255, 255, 255, 0.8)',
    },
    monthIconNumber: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
    },
    monthIconNumberActive: {
        color: '#FFFFFF',
    },
    monthInfo: {
        flex: 1,
    },
    monthInfoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 4,
    },
    monthName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155',
    },
    monthNameActive: {
        color: '#1E40AF',
    },
    monthNote: {
        fontSize: 10,
        color: '#94A3B8',
        fontStyle: 'italic',
        marginTop: 2,
    },
    planBadge: {
        backgroundColor: '#CCFBF1',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    planBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#14B8A6',
    },
    netAmount: {
        fontSize: 12,
        fontWeight: '700',
    },
    progressBar: {
        flexDirection: 'row',
        height: 6,
        backgroundColor: '#F1F5F9',
        borderRadius: 3,
        overflow: 'hidden',
        marginTop: 8,
    },
    progressIncome: {
        backgroundColor: '#86EFAC',
    },
    progressExpense: {
        backgroundColor: '#FCA5A5',
    },
    emptyState: {
        paddingVertical: 40,
        alignItems: 'center',
    },
    emptyIconBg: {
        backgroundColor: '#F8FAFC',
        padding: 12,
        borderRadius: 24,
        marginBottom: 12,
    },
    emptyTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#94A3B8',
    },
    emptyDesc: {
        fontSize: 10,
        color: '#CBD5E1',
        textAlign: 'center',
        maxWidth: 180,
        marginTop: 4,
        lineHeight: 16,
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        padding: 24,
        width: '85%',
        maxHeight: '60%',
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#1E293B',
        textAlign: 'center',
    },
    modalSubtitle: {
        fontSize: 13,
        color: '#64748B',
        textAlign: 'center',
        marginTop: 4,
        marginBottom: 16,
    },
    yearList: {
        maxHeight: 250,
    },
    yearItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 16,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        marginBottom: 8,
    },
    yearItemText: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1E293B',
    },
    yearItemBadge: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#DBEAFE',
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyYearState: {
        paddingVertical: 32,
        alignItems: 'center',
    },
    emptyYearText: {
        fontSize: 14,
        color: '#94A3B8',
        textAlign: 'center',
    },
    modalCloseButton: {
        marginTop: 16,
        paddingVertical: 14,
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        alignItems: 'center',
    },
    modalCloseText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#64748B',
    },
});
