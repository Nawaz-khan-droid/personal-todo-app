import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Plus,
} from 'lucide-react';
import type { TaskDTO, TaskPriority } from '../types/api.ts';
import { getDueMeta, getWeekDays, toLocalDayKey } from '../utils/dates.ts';

const PRIORITY_DOTS: Record<TaskPriority, string> = {
  high: 'bg-rose-500',
  medium: 'bg-amber-500',
  low: 'bg-sky-500',
  none: 'bg-slate-400 dark:bg-zinc-500',
};

const PRIORITY_BARS: Record<TaskPriority, string> = {
  high: 'border-l-rose-500',
  medium: 'border-l-amber-500',
  low: 'border-l-sky-500',
  none: 'border-l-slate-300 dark:border-l-zinc-600',
};

export type CalendarDisplayMode = 'week' | 'day';

interface CalendarAgendaViewProps {
  tasks: TaskDTO[];
  overdueTasks: TaskDTO[];
  weekAnchor: Date;
  selectedDateKey: string;
  mode: CalendarDisplayMode;
  loading?: boolean;
  onChangeMode: (mode: CalendarDisplayMode) => void;
  onSelectDate: (dateKey: string) => void;
  onShiftWeek: (deltaWeeks: number) => void;
  onJumpToday: () => void;
  onCreateForDay: (dateKey: string) => void;
  onToggleTask: (task: TaskDTO) => void;
  onEditTask: (task: TaskDTO) => void;
}

function sortDayTasks(list: TaskDTO[]): TaskDTO[] {
  return [...list].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
    if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
    const aMs = a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY;
    const bMs = b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY;
    if (aMs !== bMs) return aMs - bMs;
    return a.title.localeCompare(b.title);
  });
}

function formatDaySectionTitle(day: Date, todayKey: string): string {
  const key = toLocalDayKey(day);
  const full = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(day);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (key === todayKey) return `Today · ${full}`;
  if (key === toLocalDayKey(tomorrow)) return `Tomorrow · ${full}`;
  return full;
}

export function CalendarAgendaView({
  tasks,
  overdueTasks,
  weekAnchor,
  selectedDateKey,
  mode,
  loading = false,
  onChangeMode,
  onSelectDate,
  onShiftWeek,
  onJumpToday,
  onCreateForDay,
  onToggleTask,
  onEditTask,
}: CalendarAgendaViewProps) {
  const [overdueExpanded, setOverdueExpanded] = useState(true);

  const todayKey = useMemo(() => toLocalDayKey(new Date()), []);
  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);

  const monthHeading = useMemo(() => {
    const first = weekDays[0];
    const last = weekDays[6];
    const sameMonth = first.getMonth() === last.getMonth();
    if (sameMonth) {
      return new Intl.DateTimeFormat(undefined, {
        month: 'long',
        year: 'numeric',
      }).format(first);
    }
    const startLabel = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(first);
    const endLabel = new Intl.DateTimeFormat(undefined, {
      month: 'short',
      year: 'numeric',
    }).format(last);
    return `${startLabel} – ${endLabel}`;
  }, [weekDays]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, TaskDTO[]>();
    for (const day of weekDays) {
      map.set(toLocalDayKey(day), []);
    }
    for (const task of tasks) {
      if (!task.dueAt) continue;
      const key = toLocalDayKey(task.dueAt);
      const bucket = map.get(key);
      if (bucket) bucket.push(task);
    }
    for (const [key, list] of map.entries()) {
      map.set(key, sortDayTasks(list));
    }
    return map;
  }, [tasks, weekDays]);

  const visibleOverdue = useMemo(() => {
    const weekTaskIds = new Set(tasks.map((t) => t.id));
    return overdueTasks.filter((t) => !weekTaskIds.has(t.id));
  }, [tasks, overdueTasks]);

  const selectedDayDate = useMemo(() => {
    return weekDays.find((d) => toLocalDayKey(d) === selectedDateKey) ?? weekDays[0];
  }, [weekDays, selectedDateKey]);

  const selectedDayTasks = useMemo(
    () => tasksByDay.get(toLocalDayKey(selectedDayDate)) ?? [],
    [tasksByDay, selectedDayDate]
  );

  const selectedAllDayTasks = useMemo(
    () => selectedDayTasks.filter((t) => t.isAllDay),
    [selectedDayTasks]
  );

  const selectedTimedTasks = useMemo(
    () => selectedDayTasks.filter((t) => !t.isAllDay),
    [selectedDayTasks]
  );

  function renderAgendaRow(task: TaskDTO, accentBar = false) {
    const isCompleted = task.status === 'completed';
    const dueMeta = getDueMeta(task);
    const subtasks = task.subtasks || [];
    const doneSteps = subtasks.filter((s) => s.completed).length;

    return (
      <div
        key={task.id}
        className={`group flex items-center gap-2 rounded-xl border bg-white p-2.5 transition-colors dark:bg-zinc-900 ${
          accentBar ? `border-l-4 ${PRIORITY_BARS[task.priority]}` : ''
        } ${
          isCompleted
            ? 'border-slate-200/75 opacity-75 dark:border-zinc-800/80'
            : 'border-slate-200 hover:border-slate-300 dark:border-zinc-800 dark:hover:border-zinc-700'
        }`}
      >
        {/* 44x44 completion button */}
        <button
          type="button"
          onClick={() => onToggleTask(task)}
          aria-label={isCompleted ? `Reopen "${task.title}"` : `Mark "${task.title}" complete`}
          aria-pressed={isCompleted}
          className="-my-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span
            className={`flex h-5 w-5 items-center justify-center rounded-full border transition-colors ${
              isCompleted
                ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                : 'border-slate-300 bg-white group-hover:border-slate-400 dark:border-zinc-600 dark:bg-zinc-950'
            }`}
          >
            {isCompleted && <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />}
          </span>
        </button>

        {/* Priority dot + Clickable Row Body */}
        <button
          type="button"
          onClick={() => onEditTask(task)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${PRIORITY_DOTS[task.priority]}`}
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              {dueMeta.shortTime && (
                <span
                  className={`shrink-0 text-xs font-medium tabular-nums ${
                    dueMeta.kind === 'overdue'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {dueMeta.shortTime}
                </span>
              )}
              <span
                className={`min-w-0 break-words text-sm font-medium [overflow-wrap:anywhere] ${
                  isCompleted
                    ? 'text-slate-400 line-through dark:text-zinc-500'
                    : 'text-slate-900 dark:text-zinc-100'
                }`}
              >
                {task.title}
              </span>
            </div>

            {task.description && (
              <p className="mt-0.5 line-clamp-1 break-words text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-zinc-400">
                {task.description}
              </p>
            )}
          </div>

          {subtasks.length > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              <ListChecks className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {doneSteps}/{subtasks.length}
              </span>
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Calendar Header: Month/Year + Week Controls + Week/Day Segmented Switcher */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-base font-semibold text-slate-900 sm:text-lg dark:text-zinc-100">
              {monthHeading}
            </h2>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onShiftWeek(-1)}
                aria-label="Previous week"
                className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onJumpToday}
                className="min-h-10 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => onShiftWeek(1)}
                aria-label="Next week"
                className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Calendar display mode"
            className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'week'}
              onClick={() => onChangeMode('week')}
              className={`min-h-9 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                mode === 'week'
                  ? 'bg-slate-900 text-white shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              Week
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'day'}
              onClick={() => onChangeMode('day')}
              className={`min-h-9 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                mode === 'day'
                  ? 'bg-slate-900 text-white shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              Day
            </button>
          </div>
        </div>

        {/* 7-Day Horizontal Strip (inspired by bottom-left calendar screen) */}
        <div
          className="mt-4 grid grid-cols-7 gap-1 sm:gap-2"
          role="group"
          aria-label="Select a day in this week"
        >
          {weekDays.map((day) => {
            const key = toLocalDayKey(day);
            const isSelected = key === selectedDateKey;
            const isToday = key === todayKey;
            const dayTasks = tasksByDay.get(key) ?? [];
            const activeDots = dayTasks.filter((t) => t.status === 'pending').slice(0, 3);
            const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(day);

            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDate(key)}
                aria-pressed={isSelected}
                aria-label={`${weekdayShort} ${day.getDate()}, ${dayTasks.length} tasks`}
                className={`flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 transition-colors ${
                  isSelected
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-600'
                    : isToday
                    ? 'border-indigo-300 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-transparent bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:bg-zinc-950/60 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                <span
                  className={`truncate text-[11px] font-medium ${
                    isSelected
                      ? 'text-white/80'
                      : isToday
                      ? 'text-indigo-600 dark:text-indigo-300'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {weekdayShort}
                </span>
                <span className="text-sm font-semibold tabular-nums">{day.getDate()}</span>
                <div className="flex h-1.5 items-center gap-0.5">
                  {activeDots.map((t) => (
                    <span
                      key={t.id}
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-white/90' : PRIORITY_DOTS[t.priority]
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Earlier Overdue Section (never silently drops overdue items) */}
      {visibleOverdue.length > 0 && (
        <section
          aria-label="Earlier overdue tasks"
          className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/20"
        >
          <button
            type="button"
            onClick={() => setOverdueExpanded((prev) => !prev)}
            className="flex min-h-9 w-full items-center justify-between gap-2 text-left text-xs font-semibold tracking-wide text-rose-700 uppercase dark:text-rose-300"
          >
            <span>Overdue from earlier ({visibleOverdue.length})</span>
            {overdueExpanded ? (
              <ChevronDown className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0" />
            )}
          </button>

          {overdueExpanded && (
            <div className="mt-2.5 space-y-2">{visibleOverdue.map((t) => renderAgendaRow(t))}</div>
          )}
        </section>
      )}

      {loading ? (
        <div className="space-y-3" aria-label="Loading schedule">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      ) : mode === 'week' ? (
        /* Mode 1: Day-Wise Grouped Agenda List (inspired by top-right mockup screen) */
        <div className="space-y-4">
          {weekDays.map((day) => {
            const key = toLocalDayKey(day);
            const dayTasks = tasksByDay.get(key) ?? [];
            const isSelected = key === selectedDateKey;
            const isToday = key === todayKey;

            return (
              <section
                key={key}
                aria-label={formatDaySectionTitle(day, todayKey)}
                className={`rounded-2xl border bg-white p-3.5 transition-colors sm:p-4 dark:bg-zinc-900 ${
                  isSelected
                    ? 'border-indigo-300 ring-1 ring-indigo-500/20 dark:border-indigo-800'
                    : 'border-slate-200 dark:border-zinc-800'
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDate(key);
                      onChangeMode('day');
                    }}
                    className="flex min-h-9 min-w-0 items-center gap-2 text-left"
                  >
                    <h3
                      className={`truncate text-sm font-semibold ${
                        isToday
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-900 dark:text-zinc-100'
                      }`}
                    >
                      {formatDaySectionTitle(day, todayKey)}
                    </h3>
                    {dayTasks.length > 0 && (
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums dark:bg-zinc-800 dark:text-zinc-300">
                        {dayTasks.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onCreateForDay(key)}
                    aria-label={`Add task for ${formatDaySectionTitle(day, todayKey)}`}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </div>

                {dayTasks.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-zinc-500">No tasks scheduled</p>
                ) : (
                  <div className="space-y-2">{dayTasks.map((t) => renderAgendaRow(t))}</div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        /* Mode 2: Focused Day View (inspired by bottom-left mockup screen) */
        <section
          aria-label={formatDaySectionTitle(selectedDayDate, todayKey)}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-zinc-800">
            <h3 className="min-w-0 truncate text-base font-semibold text-slate-900 dark:text-zinc-100">
              {formatDaySectionTitle(selectedDayDate, todayKey)}
            </h3>
            <span className="shrink-0 text-xs font-medium text-slate-500 tabular-nums dark:text-zinc-400">
              {selectedDayTasks.length} {selectedDayTasks.length === 1 ? 'task' : 'tasks'}
            </span>
          </div>

          {selectedAllDayTasks.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase dark:text-zinc-500">
                All day
              </p>
              <div className="space-y-2">
                {selectedAllDayTasks.map((t) => renderAgendaRow(t, true))}
              </div>
            </div>
          )}

          {selectedTimedTasks.length > 0 && (
            <div className="space-y-2">
              {selectedAllDayTasks.length > 0 && (
                <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase dark:text-zinc-500">
                  Scheduled
                </p>
              )}
              <div className="space-y-2">
                {selectedTimedTasks.map((t) => renderAgendaRow(t, true))}
              </div>
            </div>
          )}

          {selectedDayTasks.length === 0 && (
            <p className="py-4 text-center text-sm text-slate-500 dark:text-zinc-400">
              No tasks scheduled for this day yet.
            </p>
          )}

          {/* Inline "+ Create new task" slot inspired by Day View mockup */}
          <button
            type="button"
            onClick={() => onCreateForDay(toLocalDayKey(selectedDayDate))}
            className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 text-sm font-medium text-slate-600 transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 hover:text-indigo-700 dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
          >
            <span>Create new task for this day</span>
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </section>
      )}
    </div>
  );
}
