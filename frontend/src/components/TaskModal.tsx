import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { Calendar, Check, Clock, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { CreateTaskPayload, SubtaskDTO, TaskDTO, TaskPriority } from '../types/api.ts';
import {
  buildQuickDuePreset,
  combineDateAndTimeToIso,
  formatFriendlyDateLabel,
  formatFriendlyTimeLabel,
  getDeviceTimeZoneInfo,
  toDateInputValue,
  toLocalDayKey,
  toTimeInputValue,
} from '../utils/dates.ts';

interface PriorityOption {
  value: TaskPriority;
  label: string;
  dotClass: string;
}

const PRIORITY_OPTIONS: PriorityOption[] = [
  { value: 'high', label: 'High', dotClass: 'bg-rose-500' },
  { value: 'medium', label: 'Medium', dotClass: 'bg-amber-500' },
  { value: 'low', label: 'Low', dotClass: 'bg-sky-500' },
  { value: 'none', label: 'None', dotClass: 'bg-slate-400 dark:bg-zinc-500' },
];

interface TaskModalProps {
  open: boolean;
  mode?: 'create' | 'edit';
  initialTask?: TaskDTO | null;
  defaultDueDate?: string | null;
  submitting?: boolean;
  conflictError?: string;
  error?: string;
  onReloadLatest?: () => void;
  onDelete?: (task: TaskDTO) => void;
  onClose: () => void;
  onSubmit: (payload: CreateTaskPayload) => void;
}

export function TaskModal({
  open,
  mode = 'create',
  initialTask = null,
  defaultDueDate = null,
  submitting = false,
  conflictError = '',
  error = '',
  onReloadLatest,
  onDelete,
  onClose,
  onSubmit,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [isAllDay, setIsAllDay] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [subtasks, setSubtasks] = useState<SubtaskDTO[]>([]);
  const [subtaskDraft, setSubtaskDraft] = useState('');

  const tzInfo = useMemo(() => getDeviceTimeZoneInfo(), []);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialTask) {
      setTitle(initialTask.title || '');
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority || 'medium');
      setDueDate(toDateInputValue(initialTask.dueAt));
      setIsAllDay(Boolean(initialTask.isAllDay && initialTask.dueAt));
      setDueTime(initialTask.isAllDay ? '' : toTimeInputValue(initialTask.dueAt));
      setTags(initialTask.tags || []);
      setSubtasks(initialTask.subtasks || []);
    } else {
      setTitle('');
      setDescription('');
      setPriority('medium');
      setDueDate(defaultDueDate || '');
      setDueTime('');
      setIsAllDay(Boolean(defaultDueDate));
      setTags([]);
      setSubtasks([]);
    }
    setTagDraft('');
    setSubtaskDraft('');
  }, [open, mode, initialTask, defaultDueDate]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  function applyQuickPreset(preset: 'today' | 'tomorrow' | 'nextWeek') {
    const next = buildQuickDuePreset(preset);
    setDueDate(next.dateStr);
    if (!isAllDay) {
      setDueTime(next.timeStr);
    }
  }

  function handleAllDayToggle() {
    const nextAllDay = !isAllDay;
    setIsAllDay(nextAllDay);
    if (nextAllDay && !dueDate) {
      setDueDate(toLocalDayKey(new Date()));
    }
    if (!nextAllDay && dueDate && !dueTime) {
      setDueTime('17:00');
    }
  }

  function addTagFromDraft() {
    const cleaned = tagDraft.replace(/,/g, '').trim().toLowerCase().slice(0, 24);
    if (!cleaned || tags.includes(cleaned) || tags.length >= 5) {
      setTagDraft('');
      return;
    }
    setTags((prev) => [...prev, cleaned]);
    setTagDraft('');
  }

  function handleTagKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTagFromDraft();
    }
  }

  function addSubtaskFromDraft() {
    const cleaned = subtaskDraft.trim().slice(0, 160);
    if (!cleaned || subtasks.length >= 20) return;
    const id = `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setSubtasks((prev) => [...prev, { id, title: cleaned, completed: false }]);
    setSubtaskDraft('');
  }

  function handleSubtaskKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSubtaskFromDraft();
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanDate = dueDate.trim();
    const normalizedAllDay = Boolean(cleanDate && isAllDay);
    const dueAtIso = combineDateAndTimeToIso(cleanDate, dueTime, normalizedAllDay);

    onSubmit({
      title: title.trim(),
      description: description.trim(),
      priority,
      dueAt: dueAtIso,
      isAllDay: dueAtIso !== null ? normalizedAllDay : false,
      tags,
      subtasks,
    });
  }

  const scheduleSummary = dueDate
    ? isAllDay
      ? `${formatFriendlyDateLabel(dueDate)} · All day`
      : `${formatFriendlyDateLabel(dueDate)} at ${formatFriendlyTimeLabel(dueTime || '17:00')}`
    : 'No due date set';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
        onClick={() => !submitting && onClose()}
      />

      <div className="relative z-10 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl dark:border-zinc-800 dark:bg-zinc-900">
        {/* Top bar inspired by clean mobile task sheet: close left, title centered, quick save right */}
        <div className="mb-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>

          <h2
            id="task-modal-title"
            className="truncate text-base font-semibold text-slate-900 dark:text-zinc-100"
          >
            {mode === 'edit' ? 'Edit Task' : 'New Task'}
          </h2>

          <button
            type="submit"
            form="task-modal-form"
            disabled={submitting || !title.trim()}
            aria-label={mode === 'edit' ? 'Save task changes' : 'Save new task'}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-800 disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        {conflictError && (
          <div className="mb-4 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <p>{conflictError}</p>
            {onReloadLatest && (
              <button
                type="button"
                onClick={onReloadLatest}
                className="inline-flex min-h-10 w-fit items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload latest task
              </button>
            )}
          </div>
        )}

        {error && !conflictError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <form id="task-modal-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Task Title */}
          <div>
            <label
              htmlFor="task-title-input"
              className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400"
            >
              Task Title
            </label>
            <input
              id="task-title-input"
              name="title"
              type="text"
              required
              maxLength={160}
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Prepare sprint review slides"
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
          </div>

          {/* Notes / Description (preserved!) */}
          <div>
            <label
              htmlFor="task-desc-input"
              className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400"
            >
              Description <span className="font-normal normal-case text-slate-400">(optional)</span>
            </label>
            <textarea
              id="task-desc-input"
              name="description"
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add helpful notes, details, or links..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
          </div>

          {/* Card-style Schedule / Due Date & Time + All-day Toggle */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400">
                  Schedule
                </span>
                <span className="mt-0.5 block truncate text-xs font-medium text-slate-700 dark:text-zinc-200">
                  {scheduleSummary}
                </span>
              </div>
              <span className="shrink-0 rounded-md bg-white px-2 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-400 dark:ring-zinc-700">
                {tzInfo.shortName} · {tzInfo.timeZone}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block rounded-xl border border-slate-200 bg-white p-2.5 transition-colors focus-within:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-900">
                <span className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Date</span>
                </span>
                <input
                  id="task-due-date"
                  aria-label="Due date"
                  type="date"
                  value={dueDate}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDueDate(nextVal);
                    if (!nextVal) {
                      setDueTime('');
                      setIsAllDay(false);
                    }
                  }}
                  className="min-h-8 w-full cursor-pointer bg-transparent text-sm font-medium text-slate-900 focus:outline-none dark:text-zinc-100 dark:[color-scheme:dark]"
                />
              </label>

              <label
                className={`block rounded-xl border border-slate-200 bg-white p-2.5 transition-colors focus-within:border-indigo-500 dark:border-zinc-800 dark:bg-zinc-900 ${
                  !dueDate || isAllDay ? 'opacity-60' : ''
                }`}
              >
                <span className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Time</span>
                </span>
                {isAllDay ? (
                  <div className="flex min-h-8 items-center text-sm font-medium text-slate-500 dark:text-zinc-400">
                    All day
                  </div>
                ) : (
                  <input
                    id="task-due-time"
                    aria-label="Due time"
                    type="time"
                    value={dueTime}
                    disabled={!dueDate}
                    onClick={(e) => e.currentTarget.showPicker?.()}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="min-h-8 w-full cursor-pointer bg-transparent text-sm font-medium text-slate-900 focus:outline-none disabled:cursor-not-allowed dark:text-zinc-100 dark:[color-scheme:dark]"
                  />
                )}
              </label>
            </div>

            {/* All-day Switch Row */}
            <div className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200 dark:bg-zinc-900 dark:ring-zinc-800">
              <span className="text-sm font-medium text-slate-700 dark:text-zinc-200">
                All-day task
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={isAllDay}
                aria-label="Toggle all-day task"
                onClick={handleAllDayToggle}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isAllDay ? 'bg-slate-900 dark:bg-indigo-600' : 'bg-slate-200 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    isAllDay ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyQuickPreset('today')}
                className="min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => applyQuickPreset('tomorrow')}
                className="min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => applyQuickPreset('nextWeek')}
                className="min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Next Week
              </button>
              {(dueDate || dueTime || isAllDay) && (
                <button
                  type="button"
                  onClick={() => {
                    setDueDate('');
                    setDueTime('');
                    setIsAllDay(false);
                  }}
                  className="min-h-9 rounded-lg px-2.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Visual Priority Color-Dot Pills */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400">
              Priority
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Task priority">
              {PRIORITY_OPTIONS.map((opt) => {
                const selected = priority === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPriority(opt.value)}
                    className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-600 dark:text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${opt.dotClass}`} aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <label
              htmlFor="task-tag-input"
              className="block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400"
            >
              Tags <span className="font-normal normal-case text-slate-400">(optional, up to 5)</span>
            </label>
            <div className="flex gap-2">
              <input
                id="task-tag-input"
                type="text"
                maxLength={24}
                disabled={tags.length >= 5}
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={handleTagKeyDown}
                placeholder={tags.length >= 5 ? 'Max 5 tags reached' : 'Add a tag and press Enter'}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={addTagFromDraft}
                disabled={!tagDraft.trim() || tags.length >= 5}
                className="min-h-11 shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                Add
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      aria-label={`Remove tag ${tag}`}
                      className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-zinc-700"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Checklist Steps */}
          <div className="space-y-2">
            <label
              htmlFor="task-subtask-input"
              className="block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-zinc-400"
            >
              Checklist Steps <span className="font-normal normal-case text-slate-400">(optional)</span>
            </label>
            <div className="flex gap-2">
              <input
                id="task-subtask-input"
                type="text"
                maxLength={160}
                disabled={subtasks.length >= 20}
                value={subtaskDraft}
                onChange={(e) => setSubtaskDraft(e.target.value)}
                onKeyDown={handleSubtaskKeyDown}
                placeholder="Add a step and press Enter"
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={addSubtaskFromDraft}
                disabled={!subtaskDraft.trim() || subtasks.length >= 20}
                aria-label="Add checklist step"
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {subtasks.length > 0 && (
              <ul className="space-y-1.5 rounded-xl border border-slate-200 p-2.5 dark:border-zinc-800">
                {subtasks.map((st) => (
                  <li key={st.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSubtasks((prev) =>
                          prev.map((item) =>
                            item.id === st.id ? { ...item, completed: !item.completed } : item
                          )
                        )
                      }
                      aria-label={`Toggle step ${st.title}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded"
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          st.completed
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-300 dark:border-zinc-600'
                        }`}
                      >
                        {st.completed && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                    <span
                      className={`min-w-0 flex-1 break-words text-sm [overflow-wrap:anywhere] ${
                        st.completed
                          ? 'text-slate-400 line-through dark:text-zinc-500'
                          : 'text-slate-700 dark:text-zinc-200'
                      }`}
                    >
                      {st.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((item) => item.id !== st.id))}
                      aria-label={`Remove step ${st.title}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-slate-400 hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Primary Save / Cancel + Soft Rose In-Modal Delete */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:flex-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="min-h-11 flex-1 rounded-xl bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 sm:flex-none dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                {submitting ? 'Saving...' : mode === 'edit' ? 'Save changes' : 'Create task'}
              </button>
            </div>

            {mode === 'edit' && initialTask && onDelete && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => onDelete(initialTask)}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-rose-50 px-4 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950/80"
              >
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Delete task</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
