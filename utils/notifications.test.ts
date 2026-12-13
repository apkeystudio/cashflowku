import { selectLegacyDailyReminderIds, selectNotificationIds } from './notifications';

const scheduled = [
  { identifier: 'a', content: { data: { kind: 'daily-reminder' } } },
  { identifier: 'b', content: { data: { kind: 'due-date', financingId: 7 } } },
  { identifier: 'c', content: { data: { kind: 'due-date', financingId: 9 } } },
  { identifier: 'd', content: { data: { kind: 'budget-alert', categoryId: 2 } } },
];

test('selects only matching notification kind/entity', () => {
  expect(selectNotificationIds(scheduled, 'daily-reminder')).toEqual(['a']);
  expect(selectNotificationIds(scheduled, 'due-date')).toEqual(['b', 'c']);
  expect(selectNotificationIds(scheduled, 'due-date', 7)).toEqual(['b']);
  expect(selectNotificationIds(scheduled, 'budget-alert', 2)).toEqual(['d']);
  expect(selectNotificationIds(scheduled, 'due-date', 99)).toEqual([]);
});

test('finds legacy untagged daily reminders only', () => {
  const legacy = [
    { identifier: 'old-daily', trigger: { type: 'daily', hour: 20, minute: 0 }, content: { data: null } },
    { identifier: 'old-once', trigger: { type: 'date', date: '2026-12-20T09:00:00' }, content: { data: null } },
  ];
  expect(selectLegacyDailyReminderIds(legacy)).toEqual(['old-daily']);
});
