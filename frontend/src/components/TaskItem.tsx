import { useState } from 'react';
import { Calendar, Check, ChevronDown, ChevronRight, Hash, ListChecks, Pencil, Trash2 } from 'lucide-react';
import type { TaskDTO, TaskPriority } from '../types/api.ts';
import { getDueMeta, type DueMetaKind } from '../utils/dates.ts';

const PRIORITY_BADGES: Record<Exclude<TaskPriority, 'none'>, { label: string; dot: string; cls: string }> = {
  high: {
    label: 'High',
    dot: 'bg-rose-500',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60',
  },
  medium: {
    label: 'Medium',
    dot: 'bg-amber-500',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60',
  },
  low: {
    label: 'Low',
    dot: 'bg-sky-500',
    cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
};

const DUE_STYLES: Record<Exclude<DueMetaKind, 'none'>, string> = {
  overdue:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60',
  today:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900/60',
  tomorrow:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60',
  upcoming:
    'bg-slate-50 text-slate-600 border-slate-200 dark:bg-zinc-800/70 dark:text-zinc-300 dark:border-zinc-700',
  completed:
    'bg-slate-50 text-slate-400 border-slate-200 dark:bg-zinc-800/50 dark:text-zinc-500 dark:border-zinc-800',
};

interface TaskItemProps {
  task: TaskDTO;
  busy?: boolean;
  onToggle: (task: TaskDTO) => void;
  onToggleSubtask: (task: TaskDTO, subtaskId: string) => void;
  onSelectTag?: (tag: string) => void;
  onEdit: (task: TaskDTO) => void;
  onDelete: (task: TaskDTO) => void;
}

export function TaskItem({
  task,
  busy = false,
  onToggle,
  onToggleSubtask,
  onSelectTag,
  onEdit,
  onDelete,
}: TaskItemProps) {
  const [expanded, setExpanded] = useState(false);

  const isCompleted = task.status === 'completed';
  const dueMeta = getDueMeta(task);
  const subtasks = task.subtasks || [];
  const tags = task.tags || [];
  const completedSteps = subtasks.filter((s) => s.completed).length;
  const hasExpandableDetails = Boolean(task.description) || subtasks.length > 0;
  const priorityInfo = task.priority !== 'none' ? PRIORITY_BADGES[task.priority] : null;

  return (
    <article
      className={`group rounded-xl border p-3 transition-colors sm:p-4 ${
        isCompleted
          ? 'border-slate-200/80 bg-white/75 dark:border-zinc-800/80 dark:bg-zinc-900/60'
          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700'
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Stable 44x44px hit target so checkbox never jumps across states */}
        <button
          type="button"
          onClick={() => onToggle(task)}
          disabled={busy}
          aria-label={isCompleted ? `Reopen "${task.title}"` : `Mark "${task.title}" complete`}
          aria-pressed={isCompleted}
          className="-m-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60"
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

        {/* Main Content */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start gap-2">
            <h3
              className={`min-w-0 flex-1 break-words text-sm font-medium leading-snug [overflow-wrap:anywhere] sm:text-base ${
                isCompleted
                  ? 'text-slate-400 line-through dark:text-zinc-500'
                  : 'text-slate-900 dark:text-zinc-100'
              }`}
            >
              {task.title}
            </h3>
          </div>

          {!expanded && task.description && (
            <p
              className={`line-clamp-1 break-words text-sm [overflow-wrap:anywhere] ${
                isCompleted
                  ? 'text-slate-400 dark:text-zinc-500'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              {task.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {priorityInfo && (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${priorityInfo.cls}`}
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${priorityInfo.dot}`} aria-hidden="true" />
                <span>{priorityInfo.label}</span>
              </span>
            )}

            {dueMeta.kind !== 'none' && (
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${
                  DUE_STYLES[dueMeta.kind]
                }`}
              >
                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{dueMeta.label}</span>
              </span>
            )}

            {subtasks.length > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                <ListChecks className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  {completedSteps}/{subtasks.length}
                </span>
              </button>
            )}

            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectTag?.(tag)}
                className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-indigo-700 dark:hover:text-indigo-300"
              >
                <Hash className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{tag}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-0.5">
          {hasExpandableDetails && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              aria-label={expanded ? `Collapse details for "${task.title}"` : `Expand details for "${task.title}"`}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              {expanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            <button
              type="button"
              onClick={() => onEdit(task)}
              disabled={busy}
              aria-label={`Edit "${task.title}"`}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(task)}
              disabled={busy}
              aria-label={`Delete "${task.title}"`}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Notes & Interactive Checklist */}
      {expanded && hasExpandableDetails && (
        <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 pl-9 sm:pl-11 dark:border-zinc-800">
          {task.description && (
            <p className="break-words whitespace-pre-wrap text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-300">
              {task.description}
            </p>
          )}

          {subtasks.length > 0 && (
            <ul className="space-y-1">
              {subtasks.map((st) => (
                <li key={st.id} className="flex items-start gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleSubtask(task, st.id)}
                    aria-label={st.completed ? `Uncheck step "${st.title}"` : `Complete step "${st.title}"`}
                    className="-my-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                        st.completed
                          ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                          : 'border-slate-300 bg-white dark:border-zinc-600 dark:bg-zinc-950'
                      }`}
                    >
                      {st.completed && <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />}
                    </span>
                  </button>
                  <span
                    className={`min-w-0 flex-1 py-2 text-sm break-words [overflow-wrap:anywhere] ${
                      st.completed
                        ? 'text-slate-400 line-through dark:text-zinc-500'
                        : 'text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    {st.title}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
