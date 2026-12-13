import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');

const slides = [
    {
        id: '1',
        title: 'Mulai Jejakmu',
        desc: 'Setiap keputusan finansial adalah satu langkah dalam perjalanan hidup. Rekam jejaknya mulai hari ini.',
        color: '#3B82F6',
        lightColor: '#DBEAFE',
        emoji: '👣',
    },
    {
        id: '2',
        title: 'Intip Masa Depan',
        desc: 'Jangan hanya menebak. Tetapkan target tahun depan dan lihat estimasi posisi keuanganmu.',
        color: '#14B8A6',
        lightColor: '#CCFBF1',
        emoji: '🚩',
    },
    {
        id: '3',
        title: 'Pahami Masa Lalu',
        desc: 'Arsip otomatis tahun-tahun sebelumnya membantumu belajar dari pola pengeluaran lama.',
        color: '#64748B',
        lightColor: '#E2E8F0',
        emoji: '📍',
    },
];

export default function OnboardingScreen() {
    const [currentIndex, setCurrentIndex] = useState(0);
    const scrollX = useRef(new Animated.Value(0)).current;
    const slidesRef = useRef<FlatList>(null);
    const router = useRouter();
    const insets = useSafeAreaInsets();

    const viewableItemsChanged = useRef(({ viewableItems }: any) => {
        if (viewableItems.length > 0) {
            setCurrentIndex(viewableItems[0].index);
        }
    }).current;

    const viewConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

    const scrollTo = () => {
        if (currentIndex < slides.length - 1) {
            slidesRef.current?.scrollToIndex({ index: currentIndex + 1 });
        } else {
            completeOnboarding();
        }
    };

    const completeOnboarding = async () => {
        try {
            await AsyncStorage.setItem('hasCompletedOnboarding', 'true');
            router.replace('/home');
        } catch (error) {
            console.error('Error saving onboarding status:', error);
        }
    };

    const skipOnboarding = async () => {
        await completeOnboarding();
    };

    const renderItem = ({ item, index }: any) => {
        return (
            <View style={[styles.slide, { width }]}>
                <View style={styles.iconContainer}>
                    <View
                        style={[
                            styles.iconCircle,
                            { backgroundColor: item.lightColor },
                        ]}
                    >
                        <Text style={styles.emoji}>{item.emoji}</Text>
                        <View style={[styles.badge, { backgroundColor: item.color }]}>
                            <Text style={styles.badgeText}>✨ Langkah {index + 1}</Text>
                        </View>
                    </View>
                </View>

                <View style={styles.textContainer}>
                    <Text style={styles.title}>{item.title}</Text>
                    <Text style={styles.description}>{item.desc}</Text>
                </View>
            </View>
        );
    };

    const Paginator = () => {
        return (
            <View style={styles.paginatorContainer}>
                {slides.map((_, i) => {
                    const inputRange = [(i - 1) * width, i * width, (i + 1) * width];

                    const dotWidth = scrollX.interpolate({
                        inputRange,
                        outputRange: [8, 32, 8],
                        extrapolate: 'clamp',
                    });

                    const opacity = scrollX.interpolate({
                        inputRange,
                        outputRange: [0.3, 1, 0.3],
                        extrapolate: 'clamp',
                    });

                    return (
                        <Animated.View
                            style={[
                                styles.dot,
                                {
                                    width: dotWidth,
                                    opacity,
                                    backgroundColor: slides[currentIndex].color,
                                },
                            ]}
                            key={i.toString()}
                        />
                    );
                })}
            </View>
        );
    };

    return (
        <View style={styles.container}>
            {/* Background Pattern */}
            <View style={styles.backgroundPattern} />

            {/* Skip Button */}
            <TouchableOpacity
                style={[styles.skipButton, { top: 24 + insets.top }]}
                onPress={skipOnboarding}
            >
                <Text style={styles.skipText}>Lewati</Text>
            </TouchableOpacity>

            {/* Slides */}
            <FlatList
                data={slides}
                renderItem={renderItem}
                horizontal
                showsHorizontalScrollIndicator={false}
                pagingEnabled
                bounces={false}
                keyExtractor={(item) => item.id}
                onScroll={Animated.event(
                    [{ nativeEvent: { contentOffset: { x: scrollX } } }],
                    { useNativeDriver: false }
                )}
                onViewableItemsChanged={viewableItemsChanged}
                viewabilityConfig={viewConfig}
                ref={slidesRef}
            />

            {/* Bottom Navigation */}
            <View style={[styles.bottomContainer, { bottom: 48 + insets.bottom }]}>
                <Paginator />
                <TouchableOpacity
                    style={[
                        styles.nextButton,
                        { backgroundColor: slides[currentIndex].color },
                    ]}
                    onPress={scrollTo}
                >
                    <Text style={styles.nextButtonText}>
                        {currentIndex === slides.length - 1 ? '✓' : '→'}
                    </Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        justifyContent: 'center',
        alignItems: 'center',
    },
    backgroundPattern: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        opacity: 0.03,
    },
    skipButton: {
        position: 'absolute',
        right: 24,
        zIndex: 10,
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    skipText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#94A3B8',
    },
    slide: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 32,
    },
    iconContainer: {
        marginBottom: 48,
        alignItems: 'center',
    },
    iconCircle: {
        width: 160,
        height: 160,
        borderRadius: 40,
        justifyContent: 'center',
        alignItems: 'center',
        transform: [{ rotate: '12deg' }],
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 10,
    },
    emoji: {
        fontSize: 64,
        transform: [{ rotate: '-12deg' }],
    },
    badge: {
        position: 'absolute',
        bottom: -16,
        right: -16,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 5,
    },
    badgeText: {
        color: '#FFFFFF',
        fontSize: 10,
        fontWeight: '700',
    },
    textContainer: {
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    title: {
        fontSize: 32,
        fontWeight: '900',
        color: '#1E293B',
        marginBottom: 16,
        textAlign: 'center',
        letterSpacing: -0.5,
    },
    description: {
        fontSize: 16,
        color: '#64748B',
        textAlign: 'center',
        lineHeight: 24,
        fontWeight: '500',
    },
    bottomContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 32,
    },
    paginatorContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    dot: {
        height: 8,
        borderRadius: 4,
    },
    nextButton: {
        width: 64,
        height: 64,
        borderRadius: 32,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
        elevation: 10,
    },
    nextButtonText: {
        color: '#FFFFFF',
        fontSize: 28,
        fontWeight: '700',
    },
});
