import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Hash,
  Inbox,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { ApiError, tasksApi } from '../api/client.ts';
import { AppShell } from '../components/AppShell.tsx';
import {
  CalendarAgendaView,
  type CalendarDisplayMode,
} from '../components/CalendarAgendaView.tsx';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { TaskItem } from '../components/TaskItem.tsx';
import { TaskModal } from '../components/TaskModal.tsx';
import type {
  CreateTaskPayload,
  TaskDTO,
  TaskPagination,
  TaskPriority,
  TaskSort,
  TaskSummary,
  TaskView,
} from '../types/api.ts';
import {
  comparePendingTasks,
  fromLocalDayKey,
  getDeviceTimeZoneInfo,
  getLocalDayRangeBounds,
  getWeekDays,
  toLocalDayKey,
} from '../utils/dates.ts';
import { useSeo } from '../utils/seo.ts';

const VIEW_TITLES: Record<TaskView, string> = {
  today: 'Today',
  upcoming: 'Upcoming',
  calendar: 'Calendar',
  all: 'All Tasks',
  pending: 'Pending',
  overdue: 'Overdue',
  completed: 'Completed',
};

function isTaskView(value: string): value is TaskView {
  return value in VIEW_TITLES;
}

interface KpiCard {
  key: Exclude<TaskView, 'all'>;
  label: string;
  tone: string;
  getCount: (s: TaskSummary) => number;
}

const KPI_CARDS: KpiCard[] = [
  {
    key: 'today',
    label: 'Today',
    tone: 'text-indigo-600 dark:text-indigo-400',
    getCount: (s) => s.overdue + s.dueTodayPending,
  },
  {
    key: 'overdue',
    label: 'Overdue',
    tone: 'text-rose-600 dark:text-rose-400',
    getCount: (s) => s.overdue,
  },
  {
    key: 'upcoming',
    label: 'Upcoming',
    tone: 'text-slate-900 dark:text-zinc-100',
    getCount: (s) => s.upcoming,
  },
  {
    key: 'completed',
    label: 'Completed',
    tone: 'text-emerald-600 dark:text-emerald-400',
    getCount: (s) => s.completed,
  },
];

interface UndoToastState {
  message: string;
  undo: () => Promise<void>;
}

export function DashboardPage({ forcedView }: { forcedView?: TaskView }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const rawView = searchParams.get('view') || 'today';
  const activeView: TaskView = forcedView ?? (isTaskView(rawView) ? rawView : 'today');
  const activeTag = (searchParams.get('tag') || '').trim().toLowerCase();

  useSeo({
    title: activeView === 'calendar' ? 'Calendar | Personal To-Do' : 'Dashboard | Personal To-Do',
    description: 'Private personal task workspace and daily planner.',
    robots: 'noindex, nofollow',
  });

  const tzInfo = useMemo(() => getDeviceTimeZoneInfo(), []);

  const [priority, setPriority] = useState<'all' | TaskPriority>('all');
  const [sort, setSort] = useState<TaskSort>('priority');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [pagination, setPagination] = useState<TaskPagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [summary, setSummary] = useState<TaskSummary | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  const [conflictBanner, setConflictBanner] = useState('');
  const [completedExpanded, setCompletedExpanded] = useState(false);

  // Calendar view state
  const [calendarMode, setCalendarMode] = useState<CalendarDisplayMode>('week');
  const [calendarAnchor, setCalendarAnchor] = useState<Date>(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toLocalDayKey(new Date()));
  const [calendarOverdueTasks, setCalendarOverdueTasks] = useState<TaskDTO[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);

  // Quick capture bar state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('medium');

  // Undo toast state (auto-clears after 4s)
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingTask, setEditingTask] = useState<TaskDTO | null>(null);
  const [modalDefaultDueDate, setModalDefaultDueDate] = useState<string | null>(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalConflict, setModalConflict] = useState('');

  // Delete confirm modal state
  const [deletingTask, setDeletingTask] = useState<TaskDTO | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [reloadTick, setReloadTick] = useState(0);
  const activeListControllerRef = useRef<AbortController | null>(null);
  const hasLoadedOnceRef = useRef(false);

  const showUndoToast = useCallback((toast: UndoToastState) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoToast(toast);
    undoTimerRef.current = setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!searchInput.trim()) {
      setDebouncedSearch('');
      setPage(1);
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const handleSelectView = useCallback(
    (nextView: TaskView) => {
      setPage(1);
      setConflictBanner('');
      if (nextView === 'calendar') {
        navigate('/calendar');
        return;
      }
      if (forcedView) {
        navigate(nextView === 'today' ? '/dashboard' : `/dashboard?view=${nextView}`);
        return;
      }
      const next = new URLSearchParams();
      if (nextView !== 'today') next.set('view', nextView);
      setSearchParams(next, { replace: true });
    },
    [forcedView, navigate, setSearchParams]
  );

  const handleSelectTag = useCallback(
    (tag: string) => {
      setPage(1);
      setConflictBanner('');
      const next = new URLSearchParams();
      if (tag) {
        if (!forcedView) next.set('view', 'all');
        next.set('tag', tag);
      } else if (activeView !== 'today' && !forcedView) {
        next.set('view', activeView);
      }
      setSearchParams(next, { replace: true });
    },
    [activeView, forcedView, setSearchParams]
  );

  const refreshSummary = useCallback(async () => {
    try {
      const res = await tasksApi.summary({ tzOffsetMinutes: tzInfo.tzOffsetMinutes });
      setSummary(res.summary);
    } catch {
      // Quietly skip background summary sync failure.
    }
  }, [tzInfo.tzOffsetMinutes]);

  const triggerReload = useCallback(() => {
    setConflictBanner('');
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchSummary() {
      try {
        const res = await tasksApi.summary({
          tzOffsetMinutes: tzInfo.tzOffsetMinutes,
          signal: controller.signal,
        });
        if (active) setSummary(res.summary);
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
      }
    }

    fetchSummary();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadTick, tzInfo.tzOffsetMinutes]);

  const calendarWeekBounds = useMemo(() => {
    const days = getWeekDays(calendarAnchor);
    return getLocalDayRangeBounds(days[0], 7);
  }, [calendarAnchor]);

  useEffect(() => {
    if (activeListControllerRef.current) {
      activeListControllerRef.current.abort();
    }
    const controller = new AbortController();
    activeListControllerRef.current = controller;

    let active = true;
    // Only show skeleton loading on initial empty load so updates never flash the list.
    if (!hasLoadedOnceRef.current) {
      setInitialLoading(true);
    }
    if (activeView === 'calendar') {
      setCalendarLoading(true);
    }
    setError('');

    async function fetchTasks() {
      try {
        if (activeView === 'calendar') {
          const [weekRes, overdueRes] = await Promise.all([
            tasksApi.list(
              {
                view: 'calendar',
                priority,
                tag: activeTag || undefined,
                search: debouncedSearch || undefined,
                sort: 'dueAt',
                order: 'asc',
                from: calendarWeekBounds.fromIso,
                to: calendarWeekBounds.toIso,
                tzOffsetMinutes: tzInfo.tzOffsetMinutes,
                limit: 200,
              },
              { signal: controller.signal }
            ),
            tasksApi.list(
              {
                view: 'overdue',
                priority,
                tag: activeTag || undefined,
                search: debouncedSearch || undefined,
                sort: 'dueAt',
                order: 'asc',
                tzOffsetMinutes: tzInfo.tzOffsetMinutes,
                limit: 20,
              },
              { signal: controller.signal }
            ),
          ]);

          if (!active) return;
          hasLoadedOnceRef.current = true;
          setTasks(weekRes.tasks);
          setCalendarOverdueTasks(overdueRes.tasks);
          setPagination(weekRes.pagination);
        } else {
          const listRes = await tasksApi.list(
            {
              view: activeView,
              priority,
              tag: activeTag || undefined,
              search: debouncedSearch || undefined,
              sort,
              tzOffsetMinutes: tzInfo.tzOffsetMinutes,
              page,
              limit: 20,
            },
            { signal: controller.signal }
          );

          if (!active) return;
          hasLoadedOnceRef.current = true;
          setTasks(listRes.tasks);
          setPagination(listRes.pagination);
        }
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        setError(err instanceof Error ? err.message : 'Unable to load your tasks.');
      } finally {
        if (active) {
          setInitialLoading(false);
          setCalendarLoading(false);
        }
      }
    }

    fetchTasks();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    activeView,
    activeTag,
    priority,
    debouncedSearch,
    sort,
    page,
    reloadTick,
    tzInfo.tzOffsetMinutes,
    calendarWeekBounds.fromIso,
    calendarWeekBounds.toIso,
  ]);

  function openCreateModal() {
    setModalMode('create');
    setEditingTask(null);
    setModalDefaultDueDate(activeView === 'calendar' ? selectedDateKey : null);
    setModalError('');
    setModalConflict('');
    setModalOpen(true);
  }

  function openCreateModalForDate(dateKey: string) {
    setModalMode('create');
    setEditingTask(null);
    setModalDefaultDueDate(dateKey);
    setModalError('');
    setModalConflict('');
    setModalOpen(true);
  }

  function openEditModal(task: TaskDTO) {
    setModalMode('edit');
    setEditingTask(task);
    setModalDefaultDueDate(null);
    setModalError('');
    setModalConflict('');
    setModalOpen(true);
  }

  async function handleQuickCapture(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanTitle = quickTitle.trim();
    if (!cleanTitle) return;

    const nowIso = new Date().toISOString();
    const tempId = `temp-${Date.now()}`;
    const defaultDue =
      activeView === 'today' ? new Date(new Date().setHours(18, 0, 0, 0)).toISOString() : null;

    const optimisticTask: TaskDTO = {
      id: tempId,
      title: cleanTitle,
      description: '',
      priority: quickPriority,
      status: 'pending',
      dueAt: defaultDue,
      isAllDay: false,
      tags: activeTag ? [activeTag] : [],
      subtasks: [],
      completedAt: null,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setQuickTitle('');
    setTasks((prev) => [optimisticTask, ...prev]);

    try {
      const res = await tasksApi.create({
        title: cleanTitle,
        priority: quickPriority,
        dueAt: defaultDue,
        tags: activeTag ? [activeTag] : [],
      });
      // Reconcile temp item in place by ID with zero list flicker.
      setTasks((prev) => prev.map((t) => (t.id === tempId ? res.task : t)));
      void refreshSummary();
    } catch (err) {
      setTasks((prev) => prev.filter((t) => t.id !== tempId));
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    }
  }

  async function handleModalSubmit(payload: CreateTaskPayload) {
    setModalSubmitting(true);
    setModalError('');
    setModalConflict('');

    try {
      let savedTask: TaskDTO;
      if (modalMode === 'edit' && editingTask) {
        const res = await tasksApi.update(editingTask.id, {
          version: editingTask.version,
          title: payload.title,
          description: payload.description,
          priority: payload.priority,
          dueAt: payload.dueAt,
          isAllDay: payload.isAllDay,
          tags: payload.tags,
          subtasks: payload.subtasks,
        });
        savedTask = res.task;
      } else {
        const res = await tasksApi.create(payload);
        savedTask = res.task;
      }

      if (activeView === 'calendar') {
        const dueMs = savedTask.dueAt ? Date.parse(savedTask.dueAt) : Number.NaN;
        const inWeek =
          !Number.isNaN(dueMs) &&
          dueMs >= Date.parse(calendarWeekBounds.fromIso) &&
          dueMs <= Date.parse(calendarWeekBounds.toIso);
        setTasks((prev) => {
          const exists = prev.some((t) => t.id === savedTask.id);
          if (!inWeek) return prev.filter((t) => t.id !== savedTask.id);
          return exists ? prev.map((t) => (t.id === savedTask.id ? savedTask : t)) : [savedTask, ...prev];
        });
        setCalendarOverdueTasks((prev) => prev.filter((t) => t.id !== savedTask.id));
      } else {
        setTasks((prev) => {
          const exists = prev.some((t) => t.id === savedTask.id);
          return exists ? prev.map((t) => (t.id === savedTask.id ? savedTask : t)) : [savedTask, ...prev];
        });
      }

      setModalOpen(false);
      setEditingTask(null);
      setModalDefaultDueDate(null);
      void refreshSummary();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setModalConflict(
          'This task was updated in another tab or device. Reload to get the latest version.'
        );
      } else {
        setModalError(err instanceof Error ? err.message : 'Could not save task.');
      }
    } finally {
      setModalSubmitting(false);
    }
  }

  function handleReloadEditedTask() {
    setModalOpen(false);
    setEditingTask(null);
    setModalConflict('');
    triggerReload();
  }

  async function handleToggleTask(task: TaskDTO) {
    if (task.id.startsWith('temp-')) return;
    setConflictBanner('');
    const nextStatus = task.status === 'pending' ? 'completed' : 'pending';
    const optimisticCompletedAt = nextStatus === 'completed' ? new Date().toISOString() : null;

    // Optimistically update in place with zero loading skeleton flash.
    setTasks((prev) =>
      prev.map((item) =>
        item.id === task.id
          ? { ...item, status: nextStatus, completedAt: optimisticCompletedAt }
          : item
      )
    );

    try {
      const res = await tasksApi.toggle(task.id, { version: task.version });
      const saved = res.task;
      setTasks((prev) => prev.map((item) => (item.id === saved.id ? saved : item)));
      setCalendarOverdueTasks((prev) =>
        saved.status === 'completed'
          ? prev.filter((item) => item.id !== saved.id)
          : prev.map((item) => (item.id === saved.id ? saved : item))
      );
      void refreshSummary();

      showUndoToast({
        message: nextStatus === 'completed' ? 'Task completed' : 'Task reopened',
        undo: async () => {
          const revertRes = await tasksApi.toggle(saved.id, { version: saved.version });
          setTasks((prev) =>
            prev.map((item) => (item.id === revertRes.task.id ? revertRes.task : item))
          );
          if (activeView === 'calendar') {
            triggerReload();
          }
          void refreshSummary();
        },
      });
    } catch (err) {
      // Revert optimistic toggle cleanly on failure.
      setTasks((prev) => prev.map((item) => (item.id === task.id ? task : item)));
      if (err instanceof ApiError && err.status === 409) {
        setConflictBanner(
          'This item was updated in another tab or device. Reload to get the latest version.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Could not update task.');
      }
    }
  }

  async function handleToggleSubtask(task: TaskDTO, subtaskId: string) {
    if (task.id.startsWith('temp-')) return;
    const nextSubtasks = task.subtasks.map((st) =>
      st.id === subtaskId ? { ...st, completed: !st.completed } : st
    );
    setTasks((prev) =>
      prev.map((item) => (item.id === task.id ? { ...item, subtasks: nextSubtasks } : item))
    );

    try {
      const res = await tasksApi.update(task.id, {
        version: task.version,
        subtasks: nextSubtasks,
      });
      setTasks((prev) => prev.map((item) => (item.id === res.task.id ? res.task : item)));
    } catch (err) {
      setTasks((prev) => prev.map((item) => (item.id === task.id ? task : item)));
      if (err instanceof ApiError && err.status === 409) {
        setConflictBanner(
          'This item was updated in another tab or device. Reload to get the latest version.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Could not update checklist item.');
      }
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTask) return;
    const snapshot = deletingTask;
    setDeleteBusy(true);
    setDeleteError('');

    try {
      await tasksApi.remove(snapshot.id);
      setDeletingTask(null);
      setTasks((prev) => prev.filter((item) => item.id !== snapshot.id));
      setCalendarOverdueTasks((prev) => prev.filter((item) => item.id !== snapshot.id));
      void refreshSummary();

      showUndoToast({
        message: 'Task deleted',
        undo: async () => {
          const recreated = await tasksApi.create({
            title: snapshot.title,
            description: snapshot.description,
            priority: snapshot.priority,
            dueAt: snapshot.dueAt,
            isAllDay: snapshot.isAllDay,
            tags: snapshot.tags,
            subtasks: snapshot.subtasks,
          });
          setTasks((prev) => [recreated.task, ...prev]);
          void refreshSummary();
        },
      });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete task.');
    } finally {
      setDeleteBusy(false);
    }
  }

  const { pendingTasks, overdueTasks, todayOrRegularPending, completedTasks } = useMemo(() => {
    const nowMs = Date.now();
    const pending = tasks
      .filter((t) => t.status === 'pending')
      .sort((a, b) => comparePendingTasks(a, b, sort));
    const completed = tasks.filter((t) => t.status === 'completed');

    if (activeView === 'today') {
      const overdue = pending.filter((t) => t.dueAt && new Date(t.dueAt).getTime() < nowMs);
      const rest = pending.filter((t) => !t.dueAt || new Date(t.dueAt).getTime() >= nowMs);
      return {
        pendingTasks: pending,
        overdueTasks: overdue,
        todayOrRegularPending: rest,
        completedTasks: completed,
      };
    }

    return {
      pendingTasks: pending,
      overdueTasks: [],
      todayOrRegularPending: pending,
      completedTasks: completed,
    };
  }, [tasks, sort, activeView]);

  const dailyTotal = (summary?.completedToday ?? 0) + (summary?.dueTodayPending ?? 0) + (summary?.overdue ?? 0);
  const dailyDone = summary?.completedToday ?? 0;
  const dailyPct = dailyTotal > 0 ? Math.min(100, Math.round((dailyDone / dailyTotal) * 100)) : 0;

  const emptyMessage = useMemo(() => {
    if (debouncedSearch || priority !== 'all' || activeTag) {
      return {
        title: 'No matching tasks',
        body: 'Try clearing your search or switching filters to see more tasks.',
      };
    }
    if (activeView === 'today') {
      return {
        title: 'Nothing scheduled for today',
        body: 'Use the quick entry box above to add a task or schedule something for today.',
      };
    }
    if (activeView === 'overdue') {
      return {
        title: 'All caught up',
        body: 'You have no overdue tasks.',
      };
    }
    if (activeView === 'completed') {
      return {
        title: 'No completed tasks yet',
        body: 'Tasks you check off will collect neatly here.',
      };
    }
    if (activeView === 'upcoming') {
      return {
        title: 'Nothing upcoming yet',
        body: 'Pick a future due date on any task to plan ahead.',
      };
    }
    return {
      title: 'Your task list is clear',
      body: 'Add a task above to organize priorities, checklists, and deadlines.',
    };
  }, [activeView, activeTag, debouncedSearch, priority]);

  const pageTitle = activeTag ? `#${activeTag}` : VIEW_TITLES[activeView];

  return (
    <AppShell
      activeView={activeView}
      activeTag={activeTag}
      onSelectView={handleSelectView}
      onSelectTag={handleSelectTag}
      summary={summary}
      pageTitle={pageTitle}
    >
      <div className="space-y-5 pb-24 md:pb-10">
        {/* Workspace Header + Daily Progress */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-zinc-100">
                {pageTitle}
              </h1>
              {activeTag && (
                <button
                  type="button"
                  onClick={() => handleSelectTag('')}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  <span>Clear tag</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <p className="mt-0.5 hidden text-sm text-slate-500 md:block dark:text-zinc-400">
              Your workspace is completely private. Only you can view or edit your tasks.
            </p>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Task</span>
            </button>
          </div>
        </div>

        {/* Daily Progress Indicator */}
        {dailyTotal > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">
              {dailyDone} of {dailyTotal} completed today
            </span>
            <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${dailyPct}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
              {dailyPct}%
            </span>
          </div>
        )}

        {/* Summary KPI Strip */}
        <section aria-label="Task overview counts" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {KPI_CARDS.map((card) => {
            const count = summary ? card.getCount(summary) : '-';
            const selected = !activeTag && activeView === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => handleSelectView(selected ? 'all' : card.key)}
                className={`flex min-h-11 flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                  selected
                    ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700'
                }`}
              >
                <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  {card.label}
                </span>
                <span className={`mt-1 text-xl font-semibold tabular-nums ${card.tone}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </section>

        {/* Rapid Enter-Key Task Capture */}
        {activeView !== 'completed' && activeView !== 'calendar' && (
          <form
            onSubmit={handleQuickCapture}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <input
              type="text"
              aria-label="Quick add task"
              maxLength={160}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Quick add a task and press Enter..."
              className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            <select
              aria-label="Quick task priority"
              value={quickPriority}
              onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
              className="min-h-10 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="none">None</option>
            </select>
            <button
              type="submit"
              disabled={!quickTitle.trim()}
              className="min-h-10 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Add
            </button>
          </form>
        )}

        {/* Search, Priority Filter, and Sort */}
        <section
          aria-label="Search and filter tasks"
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search tasks"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search tasks, notes, or tags..."
              className="min-h-11 w-full rounded-lg border border-slate-200 bg-white pr-10 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-1 flex min-h-9 min-w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <select
              aria-label="Filter by priority"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value as 'all' | TaskPriority);
                setPage(1);
              }}
              className="min-h-11 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none sm:flex-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <option value="all">All priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="none">No priority</option>
            </select>

            {activeView !== 'calendar' && (
              <select
                aria-label="Sort tasks"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as TaskSort);
                  setPage(1);
                }}
                className="min-h-11 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none sm:flex-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <option value="priority">Sort: Priority</option>
                <option value="dueAt">Sort: Due date</option>
                <option value="createdAt">Sort: Newest</option>
              </select>
            )}
          </div>
        </section>

        {activeTag && (
          <div className="flex items-center gap-2 md:hidden">
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Hash className="h-3 w-3" />
              {activeTag}
            </span>
            <button
              type="button"
              onClick={() => handleSelectTag('')}
              className="text-xs font-medium text-slate-500 hover:underline dark:text-zinc-400"
            >
              Clear filter
            </button>
          </div>
        )}

        {/* Friendly 409 Reload Banner */}
        {conflictBanner && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <p className="min-w-0 flex-1">{conflictBanner}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-amber-900 px-3 text-xs font-medium text-white hover:bg-amber-800 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload tasks
            </button>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <p className="min-w-0 flex-1">{error}</p>
            <button
              type="button"
              onClick={triggerReload}
              className="min-h-10 shrink-0 rounded-lg border border-rose-300 bg-white px-3 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-300"
            >
              Retry
            </button>
          </div>
        )}

        {/* Task List or Day-Wise Calendar View */}
        {activeView === 'calendar' ? (
          <CalendarAgendaView
            tasks={tasks}
            overdueTasks={calendarOverdueTasks}
            weekAnchor={calendarAnchor}
            selectedDateKey={selectedDateKey}
            mode={calendarMode}
            loading={initialLoading || calendarLoading}
            onChangeMode={setCalendarMode}
            onSelectDate={(dayKey) => {
              setSelectedDateKey(dayKey);
              setCalendarAnchor(fromLocalDayKey(dayKey));
            }}
            onShiftWeek={(deltaWeeks) => {
              const next = new Date(calendarAnchor);
              next.setDate(next.getDate() + deltaWeeks * 7);
              setCalendarAnchor(next);
              const nextWeekDays = getWeekDays(next);
              setSelectedDateKey(toLocalDayKey(nextWeekDays[0]));
            }}
            onJumpToday={() => {
              const now = new Date();
              setCalendarAnchor(now);
              setSelectedDateKey(toLocalDayKey(now));
            }}
            onCreateForDay={openCreateModalForDate}
            onToggleTask={handleToggleTask}
            onEditTask={openEditModal}
          />
        ) : initialLoading ? (
          <div className="space-y-3" aria-label="Loading tasks">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              />
            ))}
          </div>
        ) : pendingTasks.length === 0 && completedTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
              {activeView === 'overdue' ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <Inbox className="h-5 w-5" />
              )}
            </span>
            <h2 className="text-base font-medium text-slate-900 dark:text-zinc-100">
              {emptyMessage.title}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-zinc-400">
              {emptyMessage.body}
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              <span>Create a task</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Overdue subsection inside Today view */}
            {activeView === 'today' && overdueTasks.length > 0 && (
              <section aria-label="Overdue tasks" className="space-y-2.5">
                <h2 className="text-xs font-semibold tracking-wide text-rose-600 uppercase dark:text-rose-400">
                  Overdue ({overdueTasks.length})
                </h2>
                <div className="space-y-2.5">
                  {overdueTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      onToggle={handleToggleTask}
                      onToggleSubtask={handleToggleSubtask}
                      onSelectTag={handleSelectTag}
                      onEdit={openEditModal}
                      onDelete={(target) => {
                        setDeleteError('');
                        setDeletingTask(target);
                      }}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Main Incomplete Tasks */}
            {todayOrRegularPending.length > 0 && (
              <section aria-label="Active tasks" className="space-y-2.5">
                {activeView === 'today' && overdueTasks.length > 0 && (
                  <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400">
                    Due Today ({todayOrRegularPending.length})
                  </h2>
                )}
                <div className="space-y-2.5">
                  {todayOrRegularPending.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      onToggle={handleToggleTask}
                      onToggleSubtask={handleToggleSubtask}
                      onSelectTag={handleSelectTag}
                      onEdit={openEditModal}
                      onDelete={(target) => {
                        setDeleteError('');
                        setDeletingTask(target);
                      }}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Smooth Collapsible Completed Section */}
            {completedTasks.length > 0 && (
              <section aria-label="Completed tasks" className="space-y-2.5 pt-1">
                {activeView === 'completed' ? (
                  <div className="space-y-2.5">
                    {completedTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        onToggle={handleToggleTask}
                        onToggleSubtask={handleToggleSubtask}
                        onSelectTag={handleSelectTag}
                        onEdit={openEditModal}
                        onDelete={(target) => {
                          setDeleteError('');
                          setDeletingTask(target);
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setCompletedExpanded((prev) => !prev)}
                      aria-expanded={completedExpanded}
                      className="flex min-h-10 items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                    >
                      {completedExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                      <span>Completed ({completedTasks.length})</span>
                    </button>

                    {completedExpanded && (
                      <div className="space-y-2.5">
                        {completedTasks.map((task) => (
                          <TaskItem
                            key={task.id}
                            task={task}
                            onToggle={handleToggleTask}
                            onToggleSubtask={handleToggleSubtask}
                            onSelectTag={handleSelectTag}
                            onEdit={openEditModal}
                            onDelete={(target) => {
                              setDeleteError('');
                              setDeletingTask(target);
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
          </div>
        )}

        {!initialLoading && activeView !== 'calendar' && pagination.totalPages > 1 && (
          <nav
            aria-label="Task pagination"
            className="flex items-center justify-between gap-2 pt-2 text-sm text-slate-600 dark:text-zinc-400"
          >
            <span className="tabular-nums">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </nav>
        )}
      </div>

      {/* Subtle 4-Second Undo Toast */}
      {undoToast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg dark:border-zinc-700 dark:bg-zinc-800"
        >
          <span>{undoToast.message}</span>
          <button
            type="button"
            onClick={() => {
              const fn = undoToast.undo;
              setUndoToast(null);
              if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
              void fn().catch(() => triggerReload());
            }}
            className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Mobile Floating Action Button */}
      <button
        type="button"
        onClick={openCreateModal}
        aria-label="Create new task"
        className="fixed right-6 bottom-6 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 md:hidden dark:bg-indigo-600 dark:hover:bg-indigo-500"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>

      <TaskModal
        open={modalOpen}
        mode={modalMode}
        initialTask={editingTask}
        defaultDueDate={modalDefaultDueDate}
        submitting={modalSubmitting}
        conflictError={modalConflict}
        error={modalError}
        onReloadLatest={handleReloadEditedTask}
        onDelete={(target) => {
          setModalOpen(false);
          setEditingTask(null);
          setModalDefaultDueDate(null);
          setDeleteError('');
          setDeletingTask(target);
        }}
        onClose={() => {
          if (!modalSubmitting) {
            setModalOpen(false);
            setModalDefaultDueDate(null);
          }
        }}
        onSubmit={handleModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deletingTask)}
        title="Delete task"
        description={
          deletingTask
            ? `Remove "${deletingTask.title}" from your task list?`
            : ''
        }
        confirmLabel="Delete task"
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => !deleteBusy && setDeletingTask(null)}
        onConfirm={handleConfirmDelete}
      />
    </AppShell>
  );
}
