import { useDatabase } from '@/database';
import { db } from '@/database/service';
import { canSendBudgetAlerts, notifyBudgetAlertIfEnabled } from '@/utils/budgetAlerts';
import { AppState, AppStateStatus } from 'react-native';
import React, { useEffect } from 'react';

let running: Promise<void> | null = null;

export function RecurringTransactionProcessor() {
  const { isReady } = useDatabase();

  useEffect(() => {
    if (!isReady) return;
    const run = () => {
      if (running) return running;
      running = (async () => {
        try {
          const alertsEnabled = await canSendBudgetAlerts();
          const result = await db.processDueRecurringTransactions(undefined, alertsEnabled);
          if (alertsEnabled) {
            const latestByCategory = new Map<number, (typeof result.alerts)[number]>();
            for (const plan of result.alerts) {
              const current = latestByCategory.get(plan.categoryId);
              if (!current || plan.year * 100 + plan.month > current.year * 100 + current.month) {
                latestByCategory.set(plan.categoryId, plan);
              }
            }
            for (const plan of latestByCategory.values()) await notifyBudgetAlertIfEnabled(plan);
          }
          console.log(`[Recurring] generated ${result.generated}`);
        } catch {
          console.warn('[Recurring] processing failed');
        }
      })().finally(() => { running = null; });
      return running;
    };
    void run();
    const listener = (state: AppStateStatus) => {
      if (state === 'active') void run();
    };
    const subscription = AppState.addEventListener('change', listener);
    return () => subscription.remove();
  }, [isReady]);

  return null;
}
