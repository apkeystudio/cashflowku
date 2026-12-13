/**
 * Notification utility wrapper
 * Handles graceful fallback for Expo Go where push notifications aren't supported
 */

let Notifications: any = null;

try {
    // Only import notifications if we're not in Expo Go or if local notifications are needed
    Notifications = require('expo-notifications');

    // Try to set up the notification handler
    try {
        Notifications.setNotificationHandler({
            handleNotification: async () => ({
                shouldShowAlert: true,
                shouldPlaySound: true,
                shouldSetBadge: false,
                shouldShowBanner: true,
                shouldShowList: true,
                priority: Notifications.AndroidNotificationPriority.HIGH,
            }),
        });
    } catch (setupError) {
        console.log('[Notifications] Handler setup skipped');
    }
} catch (importError) {
    console.log('[Notifications] Module not available');
}

export const getPermissionsAsync = async () => {
    if (!Notifications) return { granted: false, status: 'denied' };
    try {
        return await Notifications.getPermissionsAsync();
    } catch (error) {
        return { granted: false, status: 'denied' };
    }
};

export const requestPermissionsAsync = async () => {
    if (!Notifications) return { status: 'denied' };
    try {
        return await Notifications.requestPermissionsAsync();
    } catch (error) {
        return { status: 'denied' };
    }
};

export const scheduleNotificationAsync = async (options: any) => {
    if (!Notifications) throw new Error('Notifications not available');
    try {
        return await Notifications.scheduleNotificationAsync(options);
    } catch (error) {
        throw error;
    }
};

export const cancelAllScheduledNotificationsAsync = async () => {
    if (!Notifications) return;
    try {
        await Notifications.cancelAllScheduledNotificationsAsync();
    } catch (error) {
        console.log('[Notifications] Cancel failed:', error);
    }
};

export const isAvailable = () => !!Notifications;

export type NotificationKind = 'daily-reminder' | 'due-date' | 'budget-alert';
type ScheduledNotification = {
    identifier: string;
    trigger?: { type?: string } | null;
    content?: { data?: Record<string, unknown> | null } | null;
};

export function selectNotificationIds(scheduled: ScheduledNotification[], kind: NotificationKind, entityId?: number): string[] {
    return scheduled.filter((item) => {
        const data = item.content?.data;
        if (data?.kind !== kind) return false;
        if (entityId === undefined) return true;
        return kind === 'due-date' ? data?.financingId === entityId
            : kind === 'budget-alert' ? data?.categoryId === entityId : false;
    }).map((item) => item.identifier);
}

export function selectLegacyDailyReminderIds(scheduled: ScheduledNotification[]): string[] {
    return scheduled
        .filter((item) => !item.content?.data?.kind && item.trigger?.type === 'daily')
        .map((item) => item.identifier);
}

export async function cancelNotificationsByKind(kind: NotificationKind): Promise<void> {
    if (!Notifications) return;
    try {
        const scheduled: ScheduledNotification[] = await Notifications.getAllScheduledNotificationsAsync();
        const ids = selectNotificationIds(scheduled, kind);
        if (kind === 'daily-reminder') ids.push(...selectLegacyDailyReminderIds(scheduled));
        for (const identifier of new Set(ids)) await Notifications.cancelScheduledNotificationAsync(identifier);
    } catch {
        console.warn('[Notifications] Cancellation failed');
    }
}

export async function scheduleDailyReminder(): Promise<string | null> {
    if (!Notifications) return null;
    try {
        await cancelNotificationsByKind('daily-reminder');
        return await Notifications.scheduleNotificationAsync({
            content: {
                title: 'Catat Transaksi Hari Ini 📝',
                body: 'Sudahkah Anda mencatat pengeluaran dan pemasukan hari ini? Yuk update data keuanganmu!',
                data: { kind: 'daily-reminder' },
            },
            trigger: { hour: 20, minute: 0, repeats: true, type: 'daily' } as any,
        });
    } catch {
        console.warn('[Notifications] Daily reminder scheduling failed');
        return null;
    }
}

export async function scheduleDueDateReminder(args: {
    financingId: number;
    title: string;
    body: string;
    dueDate: string | Date;
    daysBefore?: number[];
}): Promise<string[]> {
    if (!Notifications) return [];
    try {
        await cancelDueDateReminder(args.financingId);
        let dueDate: Date;
        if (args.dueDate instanceof Date) {
            dueDate = new Date(args.dueDate);
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(args.dueDate)) {
            const [year, month, day] = args.dueDate.split('-').map(Number);
            dueDate = new Date(year, month - 1, day, 9, 0, 0, 0);
        } else {
            dueDate = new Date(args.dueDate);
        }
        if (Number.isNaN(dueDate.getTime())) return [];
        const identifiers: string[] = [];
        for (const daysBefore of args.daysBefore ?? [3, 1]) {
            if (!Number.isInteger(daysBefore) || daysBefore < 1) continue;
            const targetDate = new Date(dueDate);
            targetDate.setDate(targetDate.getDate() - daysBefore);
            targetDate.setHours(9, 0, 0, 0);
            if (targetDate.getTime() <= Date.now()) continue;
            const when = daysBefore === 1 ? 'besok' : `${daysBefore} hari lagi`;
            const identifier = await Notifications.scheduleNotificationAsync({
                content: {
                    title: args.title,
                    body: args.body.replaceAll('{when}', when),
                    sound: true,
                    data: { kind: 'due-date', financingId: args.financingId, daysBefore },
                },
                trigger: targetDate,
            });
            identifiers.push(identifier);
        }
        return identifiers;
    } catch {
        console.warn('[Notifications] Due date reminder scheduling failed');
        return [];
    }
}

export async function cancelDueDateReminder(financingId: number): Promise<void> {
    if (!Notifications) return;
    try {
        const scheduled: ScheduledNotification[] = await Notifications.getAllScheduledNotificationsAsync();
        for (const identifier of selectNotificationIds(scheduled, 'due-date', financingId)) {
            await Notifications.cancelScheduledNotificationAsync(identifier);
        }
    } catch {
        console.warn('[Notifications] Due date cancellation failed');
    }
}

export async function notifyBudgetAlert(plan: {
    categoryId: number;
    categoryName: string;
    threshold: 80 | 100;
    percent: number;
    spent: number;
    budgetAmount: number;
    remaining: number;
}): Promise<void> {
    if (!Notifications) return;
    try {
        const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
        await Notifications.scheduleNotificationAsync({
            content: {
                title: `Anggaran ${plan.categoryName} ${plan.threshold === 80 ? 'hampir habis' : 'habis'}`,
                body: `Sudah terpakai ${plan.percent}% (${money(plan.spent)} dari ${money(plan.budgetAmount)}). Sisa ${money(plan.remaining)}.`,
                data: { kind: 'budget-alert', categoryId: plan.categoryId, threshold: plan.threshold },
            },
            trigger: null,
        });
    } catch {
        console.warn('[Notifications] Budget alert failed');
    }
}
