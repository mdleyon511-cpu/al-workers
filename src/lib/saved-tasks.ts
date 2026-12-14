const STORAGE_KEY = 'al-workers:saved-task-ids';
const CHANGE_EVENT = 'al-saved-tasks-changed';

export function readSavedTaskIds(): string[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const values = parsed.filter((value): value is string => typeof value === 'string' && value.length > 0);
    return values.filter((value, index) => values.indexOf(value) === index);
  } catch (error) {
    console.warn('[saved-tasks] could not read saved task ids:', error);
    return [];
  }
}

export function toggleSavedTaskId(taskId: string): string[] {
  if (typeof window === 'undefined' || !taskId) return [];

  const current = readSavedTaskIds();
  const next = current.includes(taskId)
    ? current.filter((id) => id !== taskId)
    : [...current, taskId];

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch (error) {
    console.warn('[saved-tasks] could not save task id:', error);
  }

  return next;
}
