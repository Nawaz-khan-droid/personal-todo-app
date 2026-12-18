import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PublicHeader } from './PublicHeader.tsx';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footerPrompt: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footerPrompt }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden bg-slate-50 dark:bg-zinc-950">
      <PublicHeader />

      <div className="flex flex-1 flex-col justify-between px-[clamp(1rem,3vw,1.5rem)] py-[clamp(1.75rem,4vw,2.75rem)]">
        <main className="mx-auto my-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-[clamp(1.25rem,3vw,1.75rem)] shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
              {title}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">{subtitle}</p>
          </div>
          {children}
          {footerPrompt}
        </main>

        <footer className="mx-auto mt-8 w-full max-w-md text-center text-xs text-slate-500 dark:text-zinc-400">
          <p className="break-words">
            By creating an account, you agree to our{' '}
            <Link
              to="/privacy-terms"
              className="font-medium text-indigo-600 underline-offset-2 hover:underline dark:text-indigo-400"
            >
              Privacy &amp; Terms
            </Link>
            .
          </p>
        </footer>
      </div>
    </div>
  );
}
