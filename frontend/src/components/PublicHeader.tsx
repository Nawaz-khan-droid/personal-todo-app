import { Link, useLocation } from 'react-router-dom';
import { CheckSquare, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';

export function PublicHeader() {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { pathname } = useLocation();

  const navLinkCls = (active: boolean) =>
    `inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors ${
      active
        ? 'bg-slate-100 text-slate-900 dark:bg-zinc-800 dark:text-zinc-100'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
    }`;

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-[clamp(1rem,3vw,1.5rem)] py-2">
        <Link
          to="/"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2.5 whitespace-nowrap text-slate-900 transition-opacity hover:opacity-90 dark:text-zinc-100"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-indigo-600">
            <CheckSquare className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold tracking-tight">Personal To-Do</span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-5"
        >
          <Link to="/" className={navLinkCls(pathname === '/')}>
            Home
          </Link>
          <Link to="/about" className={navLinkCls(pathname === '/about')}>
            About
          </Link>
          {user ? (
            <Link
              to="/dashboard"
              className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-lg bg-indigo-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
            >
              Open Workspace
            </Link>
          ) : (
            <Link to="/login" className={navLinkCls(pathname === '/login')}>
              Sign in
            </Link>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </nav>
      </div>
    </header>
  );
}
