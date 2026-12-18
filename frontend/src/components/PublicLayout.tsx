import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PublicHeader } from './PublicHeader.tsx';

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      <PublicHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-[clamp(1rem,3vw,1.5rem)] py-[clamp(2rem,4vw,3rem)]">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-[clamp(1rem,3vw,1.5rem)] py-5 text-xs text-slate-500 dark:text-zinc-400">
          <p className="min-w-0 break-words">
            Personal To-Do &middot; Private daily task planner and day-wise calendar.
          </p>
          <nav aria-label="Footer links" className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center hover:text-slate-900 dark:hover:text-zinc-100"
            >
              Home
            </Link>
            <Link
              to="/about"
              className="inline-flex min-h-[44px] items-center hover:text-slate-900 dark:hover:text-zinc-100"
            >
              About
            </Link>
            <Link
              to="/privacy-terms"
              className="inline-flex min-h-[44px] items-center hover:text-slate-900 dark:hover:text-zinc-100"
            >
              Privacy &amp; Terms
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
