// @ts-ignore Expo's legacy file API is kept for the existing app's compatibility.
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const PRE_V2_BACKUP_FLAG = 'cashflowku.db.preMigrationBackup.v2';

export async function backupDatabaseBeforeV2Migration(): Promise<void> {
  try {
    if (await AsyncStorage.getItem(PRE_V2_BACKUP_FLAG)) return;
    const directory = `${FileSystem.documentDirectory}SQLite/`;
    const source = `${directory}cashflowku.db`;
    const destination = `${directory}cashflowku.pre-v2.db`;
    const sourceInfo = await FileSystem.getInfoAsync(source);
    if (!sourceInfo.exists) {
      await AsyncStorage.setItem(PRE_V2_BACKUP_FLAG, '1');
      return;
    }
    const destinationInfo = await FileSystem.getInfoAsync(destination);
    if (destinationInfo.exists) {
      await AsyncStorage.setItem(PRE_V2_BACKUP_FLAG, '1');
      return;
    }

    const temporary = `${destination}.tmp`;
    try {
      await FileSystem.copyAsync({ from: source, to: temporary });
      await FileSystem.moveAsync({ from: temporary, to: destination });
      await AsyncStorage.setItem(PRE_V2_BACKUP_FLAG, '1');
    } catch {
      try { await FileSystem.deleteAsync(temporary, { idempotent: true }); } catch { /* best effort */ }
      console.warn('[Database] Pre-migration backup failed');
      return;
    }

    for (const suffix of ['-wal', '-shm']) {
      try {
        const sidecar = `${source}${suffix}`;
        if ((await FileSystem.getInfoAsync(sidecar)).exists) {
          await FileSystem.copyAsync({ from: sidecar, to: `${destination}${suffix}` });
        }
      } catch {
        console.warn('[Database] Database backup sidecar copy failed');
      }
    }
  } catch {
    console.warn('[Database] Pre-migration backup unavailable; continuing startup');
  }
}
