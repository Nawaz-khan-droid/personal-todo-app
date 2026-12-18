import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useSeo } from '../utils/seo.ts';

interface RoadmapItem {
  title: string;
  description: string;
}

const WHATS_NEXT_ITEMS: RoadmapItem[] = [
  {
    title: 'Built-In Focus Timers & Completion Insights',
    description: 'Optional per-task Pomodoro timers and quiet progress streaks.',
  },
  {
    title: 'Two-Way Calendar Time-Blocking',
    description:
      'Viewing tasks alongside external calendar events so you don’t overbook your day.',
  },
  {
    title: 'Voice & Message Review Inbox',
    description:
      'Capturing tasks from voice notes or WhatsApp/Telegram forwards into a staging inbox for verification before scheduling.',
  },
  {
    title: 'Quiet-Hours Digests & Opt-In Shared Lists',
    description:
      'Fine-grained reminder digests without alert fatigue, plus optional household list sharing isolated from private personal tasks.',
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
      'Discover Personal To-Do’s calm, private-by-default design philosophy, engineering attribution, and upcoming additions on our product roadmap.',
    robots: 'index, follow',
    canonicalPath: '/about',
    ogType: 'website',
    jsonLd,
  });

  return (
    <PublicLayout>
      <article className="mx-auto max-w-4xl space-y-8 rounded-2xl border border-slate-200 bg-white p-[clamp(1.25rem,3vw,2rem)] dark:border-zinc-800 dark:bg-zinc-900">
        <header className="min-w-0 space-y-2 border-b border-slate-100 pb-6 dark:border-zinc-800">
          <h1 className="break-words text-[clamp(1.6rem,3.2vw,2.15rem)] leading-tight font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            About Personal To-Do
          </h1>
          <p className="break-words text-sm leading-relaxed text-slate-600 sm:text-base dark:text-zinc-400">
            Personal To-Do is built for calm, private-by-default daily planning—helping you focus
            on real commitments instead of managing noisy feeds or auto-generated subtask busywork.
          </p>
        </header>

        <section className="min-w-0 space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
            Calm &amp; Private by Default
          </h2>
          <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
            Most task apps overwhelm your day with constant notification noise, shared workspaces
            you did not ask for, and bloated sidebars. Personal To-Do stays focused on a single
            account owner: every task, note, tag, and checklist belongs strictly to you, with clean
            light and dark themes that work comfortably from narrow phones to desktop screens.
          </p>
          <p className="break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
            Designed and built by Nawaz Khan using React, TypeScript, Express, and MongoDB. You can
            inspect the source code on{' '}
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

        <section className="min-w-0 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
              What&apos;s Next
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Thoughtful additions planned for future releases while preserving a quiet, private
              core experience.
            </p>
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-4">
            {WHATS_NEXT_ITEMS.map((item) => (
              <div
                key={item.title}
                className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
              >
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  {item.title}
                </h3>
                <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div className="border-t border-slate-100 pt-5 dark:border-zinc-800">
          <Link
            to={user ? '/dashboard' : '/register'}
            className="box-border inline-flex h-11 items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
          >
            {user ? 'Open your workspace' : 'Get started free'}
          </Link>
        </div>
      </article>
    </PublicLayout>
  );
}
