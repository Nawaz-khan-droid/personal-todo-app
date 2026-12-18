import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useSeo } from '../utils/seo.ts';

interface RoadmapBullet {
  label: string;
  detail: string;
}

const WHATS_NEXT_BULLETS: RoadmapBullet[] = [
  {
    label: 'Focus Timers & Streaks',
    detail: 'Optional per-task Pomodoro timers and quiet daily completion insights.',
  },
  {
    label: 'Calendar Time-Blocking',
    detail: 'View tasks alongside external calendar events to avoid overbooking.',
  },
  {
    label: 'Voice & Message Inbox',
    detail: 'Capture tasks from voice notes or forwarded messages before scheduling.',
  },
  {
    label: 'Quiet-Hours Digests & Shared Lists',
    detail:
      'Fine-grained reminder digests plus optional household lists kept separate from private tasks.',
  },
];

export function AboutPage() {
  const { user } = useAuth();

  const jsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: 'About Personal To-Do',
      url: typeof window !== 'undefined' ? `${window.location.origin}/about` : undefined,
      description:
        'Calm, private-by-default task planning philosophy, creator attribution, and upcoming additions for Personal To-Do.',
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
    title: 'About Personal To-Do | Calm Private Task Planning',
    description:
      'Discover Personal To-Do’s calm, private-by-default design philosophy, engineering attribution, and upcoming additions on our roadmap.',
    robots: 'index, follow',
    canonicalPath: '/about',
    ogType: 'website',
    jsonLd,
  });

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <article className="space-y-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <header className="min-w-0 space-y-2 border-b border-slate-100 pb-6 dark:border-zinc-800">
            <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-100">
              About Personal To-Do
            </h1>
            <p className="break-words text-sm leading-relaxed text-slate-600 sm:text-base dark:text-zinc-400">
              Personal To-Do is built for calm, private-by-default daily planning—helping you focus
              on real commitments instead of managing noisy feeds or auto-generated subtask
              busywork.
            </p>
          </header>

          <section className="min-w-0 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
              Calm &amp; Private by Default
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
              Most task apps crowd your screen with notification noise, unsolicited team spaces,
              and bloated settings. Personal To-Do stays centered on a single account owner: every
              task, note, tag, and checklist belongs strictly to you, with clean light and dark
              themes across mobile and desktop.
            </p>
          </section>

          <section className="min-w-0 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
              How Daily Prioritization Works
            </h2>
            <div className="space-y-3">
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Capture immediately, schedule intentionally
                </h3>
                <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                  Use the rapid quick-add bar for sudden reminders, and keep undated tasks queued
                  neatly below timed deadlines so today&apos;s priorities stay clear.
                </p>
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Separate exact times from All-day goals
                </h3>
                <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                  Assign clock times to hard deadlines and toggle All-day on flexible errands so
                  nothing turns falsely overdue mid-afternoon.
                </p>
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Focus by priority, finish step by step
                </h3>
                <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                  Sort today&apos;s list by high-priority work and break big tasks into simple
                  checklist steps to close out the day cleanly.
                </p>
              </div>
            </div>
          </section>

          <section className="min-w-0 space-y-2 border-t border-slate-100 pt-6 dark:border-zinc-800">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
              Creator &amp; Transparency
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
              Designed and engineered by Nawaz Khan using React, TypeScript, Express, and MongoDB.
              Browse the source repository on{' '}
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
                to="/privacy-terms"
                className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Privacy &amp; Terms
              </Link>
              .
            </p>
          </section>
        </article>

        {/* Google Play Store-style "What's Next" Changelog Card */}
        <section
          aria-labelledby="whats-next-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2
              id="whats-next-heading"
              className="text-lg font-semibold text-slate-900 dark:text-zinc-100"
            >
              What&apos;s Next
            </h2>
            <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              Upcoming
            </span>
          </div>

          <ul className="space-y-3 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
            {WHATS_NEXT_BULLETS.map((item) => (
              <li key={item.label} className="flex min-w-0 items-start gap-2.5">
                <span
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-600 dark:bg-indigo-400"
                  aria-hidden="true"
                />
                <span className="min-w-0 break-words">
                  <strong className="font-semibold text-slate-900 dark:text-zinc-100">
                    {item.label}:
                  </strong>{' '}
                  {item.detail}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div>
          <Link
            to={user ? '/dashboard' : '/register'}
            className="box-border inline-flex h-12 items-center justify-center rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
          >
            {user ? 'Open Workspace' : 'Get started free'}
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
