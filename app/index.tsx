import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { getInitialRoute } from '../utils/routing';

export default function Index() {
    const router = useRouter();

    useEffect(() => {
        checkRouting();
    }, []);

    const checkRouting = async () => {
        try {
            const completed = await AsyncStorage.getItem('hasCompletedOnboarding');
            // Small delay to prevent flash
            setTimeout(() => {
                router.replace(getInitialRoute(completed));
            }, 100);
        } catch (error) {
            console.error('Error checking routing:', error);
            router.replace('/onboarding');
        }
    };

    return (
        <View style={styles.container}>
            <ActivityIndicator size="large" color="#3B82F6" />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
    },
});
