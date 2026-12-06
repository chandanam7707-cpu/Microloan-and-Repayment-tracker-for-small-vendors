import { useApi } from './useApi.js';

/** Overdue + due-soon installments. `count` is 0 while loading or if the endpoint is unavailable. */
export function useReminders() {
  const r = useApi('/reminders', { optional: true });
  return { ...r, count: r.data?.count || 0, overdueCount: r.data?.overdue?.length || 0 };
}
