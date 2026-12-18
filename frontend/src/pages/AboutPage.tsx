import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useSeo } from '../utils/seo.ts';

export function AboutPage() {
  const { user } = useAuth();

  const jsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: 'About Personal To-Do',
      url: typeof window !== 'undefined' ? `${window.location.origin}/about` : undefined,
      description:
        'Calm productivity workflow, task prioritization guide, and creator attribution for Personal To-Do.',
      mainEntity: {
        '@type': 'SoftwareApplication',
        name: 'Personal To-Do',
        author: {
          '@type': 'Person',
          name: 'Nawaz Khan',
        },
      },
    }),
    []
  );

  useSeo({
    title: 'About Personal To-Do | Calm Daily Task Workflow & Design',
    description:
      'Learn how Personal To-Do supports calm productivity, clutter-free daily task prioritization, private task ownership, and transparent web engineering.',
    robots: 'index, follow',
    canonicalPath: '/about',
    ogType: 'website',
    jsonLd,
  });

  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
        <header className="min-w-0 space-y-2 border-b border-slate-100 pb-6 dark:border-zinc-800">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-100">
            Calm productivity and clear daily focus without clutter
          </h1>
          <p className="break-words text-sm leading-relaxed text-slate-600 sm:text-base dark:text-zinc-400">
            Personal To-Do is built around a simple premise: a personal task manager should help you
            finish what matters today instead of demanding time to maintain complex boards.
          </p>
        </header>

        <section className="min-w-0 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
            How to prioritize daily tasks without overwhelm
          </h2>

          <div className="space-y-4">
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                1. Capture tasks quickly before scheduling them
              </h3>
              <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Keep quick thoughts out of your head immediately. Not every task needs an exact
                clock reminder right away—undated tasks stay neatly queued below timed items so
                today&apos;s deadlines remain visible first.
              </p>
            </div>

            <div className="min-w-0 space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                2. Separate timed commitments from all-day goals
              </h3>
              <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Use timed due dates for meetings or strict handoffs, and mark flexible daily tasks
                as All-day so they never trigger distracting afternoon overdue warnings while you
                are still working through your day.
              </p>
            </div>

            <div className="min-w-0 space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                3. Review one day or one week at a time
              </h3>
              <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Start each morning in Today to tackle overdue items first, then use the Calendar
                Week and Day views to balance tomorrow&apos;s workload before it piles up.
              </p>
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
            Core product principles
          </h2>
          <ul className="space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
            <li className="break-words">
              <strong className="font-semibold text-slate-900 dark:text-zinc-100">
                Private by design:
              </strong>{' '}
              Every task, checklist, and tag is isolated to its creator account on the server with
              zero shared workspaces or admin snooping.
            </li>
            <li className="break-words">
              <strong className="font-semibold text-slate-900 dark:text-zinc-100">
                Low eye strain &amp; fast interaction:
              </strong>{' '}
              Muted light and dark color palettes, instant search cancellation, and full keyboard
              and touch accessibility down to 320px screens.
            </li>
            <li className="break-words">
              <strong className="font-semibold text-slate-900 dark:text-zinc-100">
                Complete user ownership:
              </strong>{' '}
              Sign out per browser or delete your entire account and saved data anytime directly
              from your profile settings.
            </li>
          </ul>
        </section>

        <section className="min-w-0 space-y-2 border-t border-slate-100 pt-6 dark:border-zinc-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
            Creator, engineering &amp; transparency
          </h2>
          <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
            Personal To-Do was designed and engineered by Nawaz Khan as an open, verifiable
            full-stack React, TypeScript, Express, and MongoDB application. Inspect the source code
            and architecture documentation on{' '}
            <a
              href="https://github.com/Nawaz-khan-droid/Personal-To-Do-App"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              GitHub
            </a>{' '}
            or read our{' '}
            <Link
              to="/privacy"
              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Privacy &amp; Terms
            </Link>
            .
          </p>

          <div className="pt-3">
            <Link
              to={user ? '/dashboard' : '/register'}
              className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              {user ? 'Go to workspace' : 'Create your free account'}
            </Link>
          </div>
        </section>
      </article>
    </PublicLayout>
  );
}
