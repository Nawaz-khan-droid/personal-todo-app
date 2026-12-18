import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Hash,
  Home,
  Info,
  ListTodo,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  UserCog,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type { TaskSummary, TaskView } from '../types/api.ts';

interface BucketNavItem {
  key: TaskView;
  label: string;
  icon: LucideIcon;
  getCount?: (summary: TaskSummary) => number;
}

const BUCKET_NAV: BucketNavItem[] = [
  {
    key: 'today',
    label: 'Today',
    icon: Sun,
    getCount: (s) => s.overdue + s.dueTodayPending,
  },
  {
    key: 'upcoming',
    label: 'Upcoming',
    icon: CalendarClock,
    getCount: (s) => s.upcoming,
  },
  {
    key: 'calendar',
    label: 'Calendar',
    icon: CalendarDays,
  },
  {
    key: 'all',
    label: 'All Tasks',
    icon: ListTodo,
    getCount: (s) => s.total,
  },
  {
    key: 'completed',
    label: 'Completed',
    icon: CheckCircle2,
    getCount: (s) => s.completed,
  },
];

interface AppShellProps {
  activeView?: TaskView;
  activeTag?: string;
  onSelectView?: (view: TaskView) => void;
  onSelectTag?: (tag: string) => void;
  summary?: TaskSummary | null;
  pageTitle?: string;
  children: ReactNode;
}

export function AppShell({
  activeView = 'today',
  activeTag = '',
  onSelectView,
  onSelectTag,
  summary = null,
  pageTitle = 'Tasks',
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, activeView, activeTag]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    await logout();
    navigate('/login', { replace: true });
  }

  const isDashboard =
    location.pathname === '/dashboard' || location.pathname === '/calendar';
  const isProfile = location.pathname === '/profile';

  function handleBucketClick(viewKey: TaskView) {
    if (viewKey === 'calendar') {
      navigate('/calendar');
    } else if (onSelectView && location.pathname === '/dashboard') {
      onSelectView(viewKey);
    } else {
      navigate(viewKey === 'today' ? '/dashboard' : `/dashboard?view=${viewKey}`);
    }
    setDrawerOpen(false);
  }

  function handleTagClick(tag: string) {
    const nextTag = activeTag === tag ? '' : tag;
    if (onSelectTag && location.pathname === '/dashboard') {
      onSelectTag(nextTag);
    } else {
      navigate(
        nextTag ? `/dashboard?view=all&tag=${encodeURIComponent(nextTag)}` : '/dashboard?view=all'
      );
    }
    setDrawerOpen(false);
  }

  const tags = summary?.tags ?? [];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2 px-2">
          <Link
            to="/dashboard"
            className="flex min-w-0 items-center gap-2.5 text-slate-900 dark:text-zinc-100"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-indigo-600">
              <CheckSquare className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="truncate text-sm font-semibold tracking-tight">Personal To-Do</span>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation menu"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 md:hidden dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Task views" className="space-y-1">
          <p className="px-3 pb-1 text-xs font-medium tracking-wide text-slate-400 uppercase dark:text-zinc-500">
            Views
          </p>
          {BUCKET_NAV.map((item) => {
            const Icon = item.icon;
            const selected = isDashboard && !activeTag && activeView === item.key;
            const count = summary && item.getCount ? item.getCount(summary) : null;
            const hasTodayAlert =
              item.key === 'today' && summary !== null && summary.overdue > 0;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleBucketClick(item.key)}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors ${
                  selected
                    ? 'bg-slate-900 text-white dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      hasTodayAlert && !selected ? 'text-rose-500 dark:text-rose-400' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {count !== null && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs tabular-nums ${
                      selected
                        ? 'bg-white/15 text-white dark:bg-zinc-700'
                        : hasTodayAlert
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {tags.length > 0 && (
          <nav aria-label="Task tags" className="space-y-1">
            <p className="px-3 pb-1 text-xs font-medium tracking-wide text-slate-400 uppercase dark:text-zinc-500">
              Tags
            </p>
            <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
              {tags.map((tag) => {
                const selected = isDashboard && activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleTagClick(tag)}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium transition-colors ${
                      selected
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Hash className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{tag}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        <nav aria-label="Account navigation" className="space-y-1">
          <p className="px-3 pb-1 text-xs font-medium tracking-wide text-slate-400 uppercase dark:text-zinc-500">
            Account
          </p>
          <Link
            to="/profile"
            className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors ${
              isProfile
                ? 'bg-slate-900 text-white dark:bg-zinc-800 dark:text-zinc-100'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
            }`}
          >
            <UserCog className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Profile & Account</span>
          </Link>
          <Link
            to="/"
            className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
          >
            <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Home</span>
          </Link>
          <Link
            to="/about"
            className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors ${
              location.pathname === '/about'
                ? 'bg-slate-900 text-white dark:bg-zinc-800 dark:text-zinc-100'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
            }`}
          >
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">About</span>
          </Link>
          <Link
            to="/privacy-terms"
            className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors ${
              location.pathname === '/privacy-terms' || location.pathname === '/privacy'
                ? 'bg-slate-900 text-white dark:bg-zinc-800 dark:text-zinc-100'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Privacy &amp; Terms</span>
          </Link>
        </nav>
      </div>

      <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-zinc-800">
        {user && (
          <div className="px-3 py-1">
            <p className="truncate text-sm font-medium text-slate-900 dark:text-zinc-100">
              {user.name}
            </p>
            <p className="break-words text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-zinc-400">
              {user.email}
            </p>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {isDark ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label="Sign out"
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{loggingOut ? '...' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white md:block dark:border-zinc-800 dark:bg-zinc-900">
        <div className="sticky top-0 h-dvh overflow-y-auto">{sidebarContent}</div>
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] overflow-y-auto border-r border-slate-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-base font-semibold text-slate-900 dark:text-zinc-100">
              {pageTitle}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
        </header>

        <main className="flex-1 px-3 py-4 sm:px-6 sm:py-6">
          <div className="mx-auto max-w-3xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
