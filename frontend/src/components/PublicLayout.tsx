import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PublicHeader } from './PublicHeader.tsx';

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      <PublicHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>

      <footer className="border-t border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6 dark:text-zinc-400">
          <p className="min-w-0 break-words">
            Personal To-Do &middot; Private daily task planner and day-wise calendar.
          </p>
          <nav aria-label="Footer links" className="flex flex-wrap items-center gap-4">
            <Link to="/" className="inline-flex min-h-[44px] items-center hover:text-slate-900 dark:hover:text-zinc-100">
              Home
            </Link>
            <Link to="/about" className="inline-flex min-h-[44px] items-center hover:text-slate-900 dark:hover:text-zinc-100">
              About
            </Link>
            <Link to="/privacy" className="inline-flex min-h-[44px] items-center hover:text-slate-900 dark:hover:text-zinc-100">
              Privacy &amp; Terms
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
