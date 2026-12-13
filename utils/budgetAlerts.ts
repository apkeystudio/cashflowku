import AsyncStorage from '@react-native-async-storage/async-storage';
import { BudgetAlertPlan } from './budget';
import { getPermissionsAsync, notifyBudgetAlert } from './notifications';

const KEY = 'budgetAlertsEnabled';

export async function isBudgetAlertsEnabled(): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(KEY);
    return value !== 'false';
  } catch {
    return true;
  }
}

export async function setBudgetAlertsEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, enabled ? 'true' : 'false');
  } catch {
    // A settings storage failure must not affect transaction recording.
  }
}

export async function canSendBudgetAlerts(): Promise<boolean> {
  try {
    return (await isBudgetAlertsEnabled()) && (await getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function notifyBudgetAlertIfEnabled(plan: BudgetAlertPlan): Promise<void> {
  try {
    if (await isBudgetAlertsEnabled()) await notifyBudgetAlert(plan);
  } catch {
    // Notification failures never affect saved financial data.
  }
}
