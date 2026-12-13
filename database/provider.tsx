/**
 * Database Context Provider
 * Mengelola koneksi database di seluruh aplikasi
 */

import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { db } from './service';

interface DatabaseContextType {
    isReady: boolean;
    isLoading: boolean;
    error: string | null;
}

const DatabaseContext = createContext<DatabaseContextType>({
    isReady: false,
    isLoading: true,
    error: null,
});

export const useDatabase = () => useContext(DatabaseContext);

interface DatabaseProviderProps {
    children: ReactNode;
}

export const DatabaseProvider: React.FC<DatabaseProviderProps> = ({ children }) => {
    const [isReady, setIsReady] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        const initDatabase = async () => {
            try {
                setIsLoading(true);
                await db.open();
                setIsReady(true);
                setError(null);
                console.log('SQLite database ready');
            } catch (err) {
                console.error('Error initializing SQLite database:', err);
                setError(err instanceof Error ? err.message : 'Gagal membuka database lokal');
                setIsReady(false);
            } finally {
                setIsLoading(false);
            }
        };

        initDatabase();
    }, [retry]);

    return (
        <DatabaseContext.Provider value={{ isReady, isLoading, error }}>
            {error && !isReady ? (
                <View style={styles.errorScreen}>
                    <Text style={styles.errorTitle}>Database tidak dapat dibuka</Text>
                    <Text style={styles.errorMessage}>
                        Data Anda tidak dihapus. Tutup lalu buka kembali aplikasi. Jika masalah berlanjut, pulihkan dari file backup.
                    </Text>
                    <TouchableOpacity
                        style={styles.retryButton}
                        onPress={() => {
                            setRetry((value) => value + 1);
                        }}
                        disabled={isLoading}
                    >
                        {isLoading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.retryText}>Coba lagi</Text>}
                    </TouchableOpacity>
                </View>
            ) : children}
        </DatabaseContext.Provider>
    );
};

const styles = StyleSheet.create({
    errorScreen: { flex: 1, justifyContent: 'center', padding: 28, backgroundColor: '#F8FAFC' },
    errorTitle: { fontSize: 22, fontWeight: '700', color: '#1E293B', marginBottom: 12 },
    errorMessage: { fontSize: 15, lineHeight: 22, color: '#64748B', marginBottom: 24 },
    retryButton: { backgroundColor: '#3B82F6', borderRadius: 12, padding: 14, alignItems: 'center' },
    retryText: { color: '#FFFFFF', fontWeight: '700' },
});

export default DatabaseProvider;
