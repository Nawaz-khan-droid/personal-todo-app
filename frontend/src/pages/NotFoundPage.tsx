import { Link } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useSeo } from '../utils/seo.ts';

export function NotFoundPage() {
  const { user } = useAuth();

  useSeo({
    title: 'Page Not Found | Personal To-Do',
    description: 'The requested page could not be found in Personal To-Do.',
    robots: 'noindex, nofollow',
  });

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase dark:text-zinc-500">
          404 Error
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
          Page not found
        </h1>
        <p className="mt-2 break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
          That link doesn&apos;t exist or may have moved. Head back to the home page or your task
          workspace.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Back to Home
          </Link>
          {user && (
            <Link
              to="/dashboard"
              className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Open workspace
            </Link>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
