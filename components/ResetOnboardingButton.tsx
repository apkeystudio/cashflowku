import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

/**
 * DEVELOPMENT ONLY - Reset Onboarding Helper
 * 
 * Gunakan komponen ini untuk testing onboarding flow.
 * Tambahkan di salah satu screen untuk bisa reset onboarding status.
 */
export default function ResetOnboardingButton() {
    const router = useRouter();

    const resetOnboarding = async () => {
        try {
            await AsyncStorage.removeItem('hasCompletedOnboarding');
            Alert.alert(
                'Onboarding Reset',
                'Onboarding status telah direset. Aplikasi akan restart.',
                [
                    {
                        text: 'OK',
                        onPress: () => {
                            router.replace('/');
                        },
                    },
                ]
            );
        } catch (error) {
            console.error('Error resetting onboarding:', error);
            Alert.alert('Error', 'Gagal reset onboarding');
        }
    };

    return (
        <View style={styles.container}>
            <TouchableOpacity style={styles.button} onPress={resetOnboarding}>
                <Text style={styles.buttonText}>🔄 Reset Onboarding</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 20,
    },
    button: {
        backgroundColor: '#EF4444',
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 12,
        alignItems: 'center',
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
    },
});
