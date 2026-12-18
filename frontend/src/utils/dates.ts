import type { TaskDTO, TaskPriority, TaskSort } from '../types/api.ts';

export type DueMetaKind = 'none' | 'completed' | 'overdue' | 'today' | 'tomorrow' | 'upcoming';

export interface DueMeta {
  kind: DueMetaKind;
  label: string;
  formatted: string;
  shortTime: string;
}

export interface DeviceTimeZoneInfo {
  timeZone: string;
  shortName: string;
  tzOffsetMinutes: number;
}

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

export function getDeviceTimeZoneInfo(): DeviceTimeZoneInfo {
  const now = new Date();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time';
  let shortName = '';
  try {
    const parts = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(now);
    shortName = parts.find((p) => p.type === 'timeZoneName')?.value || '';
  } catch {
    shortName = '';
  }
  return {
    timeZone,
    shortName: shortName || timeZone,
    tzOffsetMinutes: now.getTimezoneOffset(),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateInputValue(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function toTimeInputValue(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function toLocalDayKey(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function fromLocalDayKey(dayKey: string): Date {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * Returns the 7 local calendar dates (Mon..Sun) for the week containing anchorDate.
 */
export function getWeekDays(anchor: Date): Date[] {
  const base = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 0, 0, 0, 0);
  const mondayOffset = (base.getDay() + 6) % 7;
  base.setDate(base.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(base);
    day.setDate(base.getDate() + i);
    return day;
  });
}

export function getLocalDayRangeBounds(startDate: Date, numDays: number): { fromIso: string; toIso: string } {
  const start = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate(),
    0,
    0,
    0,
    0
  );
  const end = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate() + Math.max(0, numDays - 1),
    23,
    59,
    59,
    999
  );
  return {
    fromIso: start.toISOString(),
    toIso: end.toISOString(),
  };
}

export function formatFriendlyDateLabel(dateStr: string): string {
  if (!dateStr) return 'Select date';
  const d = fromLocalDayKey(dateStr);
  if (Number.isNaN(d.getTime())) return 'Select date';
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatFriendlyTimeLabel(timeStr: string): string {
  if (!timeStr) return '5:00 PM';
  const [h, m] = timeStr.split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

export function combineDateAndTimeToIso(
  dateStr: string,
  timeStr: string,
  isAllDay = false
): string | null {
  if (!dateStr || !dateStr.trim()) return null;
  if (isAllDay) {
    // Anchor all-day tasks to local 23:59:59.999 so today's all-day tasks do not turn overdue mid-day.
    const d = fromLocalDayKey(dateStr.trim());
    if (Number.isNaN(d.getTime())) return null;
    d.setHours(23, 59, 59, 999);
    return d.toISOString();
  }
  const normalizedTime = timeStr && timeStr.trim() ? timeStr.trim() : '17:00';
  const combined = new Date(`${dateStr.trim()}T${normalizedTime}`);
  if (Number.isNaN(combined.getTime())) return null;
  return combined.toISOString();
}

export function buildQuickDuePreset(preset: 'today' | 'tomorrow' | 'nextWeek'): {
  dateStr: string;
  timeStr: string;
} {
  const now = new Date();
  const target = new Date(now);

  if (preset === 'today') {
    if (now.getHours() < 18) {
      target.setHours(18, 0, 0, 0);
    } else {
      target.setHours(23, 59, 0, 0);
    }
  } else if (preset === 'tomorrow') {
    target.setDate(target.getDate() + 1);
    target.setHours(9, 0, 0, 0);
  } else {
    target.setDate(target.getDate() + 7);
    target.setHours(9, 0, 0, 0);
  }

  return {
    dateStr: `${target.getFullYear()}-${pad2(target.getMonth() + 1)}-${pad2(target.getDate())}`,
    timeStr: `${pad2(target.getHours())}:${pad2(target.getMinutes())}`,
  };
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Formats due dates in friendly local phrasing ("Today at 5:30 PM", "Tomorrow at 9:00 AM", or Overdue).
 */
export function getDueMeta(
  task: Pick<TaskDTO, 'dueAt' | 'isAllDay' | 'status'>,
  nowMs = Date.now()
): DueMeta {
  if (!task?.dueAt) {
    return { kind: 'none', label: 'No due date', formatted: '', shortTime: '' };
  }
  const dueDate = new Date(task.dueAt);
  const dueMs = dueDate.getTime();
  if (Number.isNaN(dueMs)) {
    return { kind: 'none', label: 'No due date', formatted: '', shortTime: '' };
  }

  const now = new Date(nowMs);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const timeFormatted = task.isAllDay
    ? 'All day'
    : new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(dueDate);

  const dateFormatted = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(dueDate);

  const fullFormatted = task.isAllDay ? `${dateFormatted} · All day` : `${dateFormatted} at ${timeFormatted}`;
  const friendlyDay = isSameLocalDay(dueDate, now)
    ? task.isAllDay
      ? 'Today · All day'
      : `Today at ${timeFormatted}`
    : isSameLocalDay(dueDate, tomorrow)
    ? task.isAllDay
      ? 'Tomorrow · All day'
      : `Tomorrow at ${timeFormatted}`
    : fullFormatted;

  if (task.status === 'completed') {
    return { kind: 'completed', label: friendlyDay, formatted: friendlyDay, shortTime: timeFormatted };
  }

  if (dueMs < nowMs) {
    return {
      kind: 'overdue',
      label: `Overdue · ${friendlyDay}`,
      formatted: friendlyDay,
      shortTime: timeFormatted,
    };
  }

  if (isSameLocalDay(dueDate, now)) {
    return { kind: 'today', label: friendlyDay, formatted: friendlyDay, shortTime: timeFormatted };
  }

  if (isSameLocalDay(dueDate, tomorrow)) {
    return { kind: 'tomorrow', label: friendlyDay, formatted: friendlyDay, shortTime: timeFormatted };
  }

  return { kind: 'upcoming', label: friendlyDay, formatted: friendlyDay, shortTime: timeFormatted };
}

/**
 * Deterministic client-side sort matching optimistic updates so rows never jump randomly.
 */
export function comparePendingTasks(a: TaskDTO, b: TaskDTO, sort: TaskSort): number {
  if (sort === 'createdAt') {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  }

  const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY;
  const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY;

  if (sort === 'dueAt') {
    if (aDue !== bDue) return aDue - bDue;
    return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
  }

  // Default: Priority (High -> Medium -> Low -> None), then Due Date (earliest first), then Newest
  const priDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
  if (priDiff !== 0) return priDiff;
  if (aDue !== bDue) return aDue - bDue;
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}
