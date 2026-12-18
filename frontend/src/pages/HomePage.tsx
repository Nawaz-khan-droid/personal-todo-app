import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ListChecks,
  Search,
  Zap,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useSeo } from '../utils/seo.ts';

interface FaqItem {
  question: string;
  answer: string;
}

const HOME_FAQS: FaqItem[] = [
  {
    question: 'How do I schedule both timed tasks and all-day tasks?',
    answer:
      'Pick any date inside New Task or Edit Task and toggle All-day task on, or leave it off to choose an exact clock time in your local timezone. All-day tasks stay active through the whole day without turning overdue prematurely.',
  },
  {
    question: 'Can I quickly add a task without opening the full editor?',
    answer:
      'Yes. Use the rapid quick-add bar at the top of your workspace to type a title, pick a priority level, and press Enter immediately, or open the full modal whenever you want notes, tags, checklists, and calendar scheduling.',
  },
  {
    question: 'Can I access my daily task list on both mobile and desktop?',
    answer:
      'Yes. Personal To-Do adapts cleanly across phones, tablets, and desktops with a responsive sidebar drawer, quick-add button, and saved Light or Dark theme synced across every browser you sign in on.',
  },
  {
    question: 'How do I permanently delete my account and task data?',
    answer:
      'Open Profile & Account, choose Delete Account & Data, and confirm your current password. Your profile, all saved tasks, and every active browser sign-in are erased permanently right away.',
  },
];

type PreviewDayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

interface PreviewTask {
  id: string;
  title: string;
  meta: string;
  dotClass: string;
  completed: boolean;
}

interface PreviewDayMeta {
  key: PreviewDayKey;
  shortDay: string;
  dateNum: string;
  heading: string;
}

const PREVIEW_DAYS: PreviewDayMeta[] = [
  { key: 'mon', shortDay: 'Mon', dateNum: '14', heading: 'Monday, Dec 14' },
  { key: 'tue', shortDay: 'Tue', dateNum: '15', heading: 'Tuesday, Dec 15' },
  { key: 'wed', shortDay: 'Wed', dateNum: '16', heading: 'Daily focus & schedule' },
  { key: 'thu', shortDay: 'Thu', dateNum: '17', heading: 'Thursday, Dec 17' },
  { key: 'fri', shortDay: 'Fri', dateNum: '18', heading: 'Friday, Dec 18' },
  { key: 'sat', shortDay: 'Sat', dateNum: '19', heading: 'Saturday, Dec 19' },
  { key: 'sun', shortDay: 'Sun', dateNum: '20', heading: 'Sunday, Dec 20' },
];

const INITIAL_PREVIEW_TASKS: Record<PreviewDayKey, PreviewTask[]> = {
  mon: [
    {
      id: 'mon-1',
      title: 'Outline Monday priorities',
      meta: '9:00 AM · High priority',
      dotClass: 'bg-rose-500',
      completed: true,
    },
    {
      id: 'mon-2',
      title: 'Reply to apartment lease email',
      meta: 'All day · Medium priority',
      dotClass: 'bg-amber-500',
      completed: false,
    },
    {
      id: 'mon-3',
      title: 'Evening 30-minute run',
      meta: '6:30 PM · Low priority',
      dotClass: 'bg-sky-500',
      completed: false,
    },
  ],
  tue: [
    {
      id: 'tue-1',
      title: 'Prepare design walkthrough notes',
      meta: '11:00 AM · High priority',
      dotClass: 'bg-rose-500',
      completed: true,
    },
    {
      id: 'tue-2',
      title: 'Schedule dental checkup',
      meta: 'All day · Low priority',
      dotClass: 'bg-sky-500',
      completed: true,
    },
    {
      id: 'tue-3',
      title: 'Order replacement desk cable',
      meta: '4:00 PM · Medium priority',
      dotClass: 'bg-amber-500',
      completed: false,
    },
  ],
  wed: [
    {
      id: 'wed-1',
      title: 'Review weekly budget notes',
      meta: 'Today at 5:30 PM · High priority',
      dotClass: 'bg-rose-500',
      completed: false,
    },
    {
      id: 'wed-2',
      title: 'Grocery & home errands',
      meta: 'All day · 2/3 checklist steps',
      dotClass: 'bg-amber-500',
      completed: false,
    },
    {
      id: 'wed-3',
      title: 'Send project update summary',
      meta: 'Completed at 11:20 AM',
      dotClass: 'bg-sky-500',
      completed: true,
    },
    {
      id: 'wed-4',
      title: 'Organize sprint reading list',
      meta: 'Completed · All day',
      dotClass: 'bg-slate-400',
      completed: true,
    },
  ],
  thu: [
    {
      id: 'thu-1',
      title: 'Submit monthly expense report',
      meta: '2:00 PM · High priority',
      dotClass: 'bg-rose-500',
      completed: false,
    },
    {
      id: 'thu-2',
      title: 'Pick up prescription',
      meta: '5:45 PM · Medium priority',
      dotClass: 'bg-amber-500',
      completed: false,
    },
  ],
  fri: [
    {
      id: 'fri-1',
      title: 'Wrap up weekly study notes',
      meta: '3:00 PM · Medium priority',
      dotClass: 'bg-amber-500',
      completed: false,
    },
    {
      id: 'fri-2',
      title: 'Clean workspace before weekend',
      meta: 'All day · Low priority',
      dotClass: 'bg-sky-500',
      completed: true,
    },
  ],
  sat: [
    {
      id: 'sat-1',
      title: 'Morning farmers market trip',
      meta: '9:30 AM · 4/4 checklist steps',
      dotClass: 'bg-amber-500',
      completed: true,
    },
    {
      id: 'sat-2',
      title: 'Call family & catch up',
      meta: '7:00 PM · Medium priority',
      dotClass: 'bg-sky-500',
      completed: false,
    },
  ],
  sun: [
    {
      id: 'sun-1',
      title: 'Meal prep for the week',
      meta: '4:00 PM · High priority',
      dotClass: 'bg-rose-500',
      completed: false,
    },
    {
      id: 'sun-2',
      title: 'Plan Monday top 3 tasks',
      meta: 'All day · Low priority',
      dotClass: 'bg-sky-500',
      completed: false,
    },
  ],
};

export function HomePage() {
  const { user } = useAuth();
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [selectedDay, setSelectedDay] = useState<PreviewDayKey>('wed');
  const [previewTasksByDay, setPreviewTasksByDay] =
    useState<Record<PreviewDayKey, PreviewTask[]>>(INITIAL_PREVIEW_TASKS);

  const activeDayMeta = useMemo(
    () => PREVIEW_DAYS.find((d) => d.key === selectedDay) ?? PREVIEW_DAYS[2],
    [selectedDay]
  );
  const activeDayTasks = previewTasksByDay[selectedDay];
  const doneCount = activeDayTasks.filter((t) => t.completed).length;

  function togglePreviewTask(taskId: string) {
    setPreviewTasksByDay((prev) => ({
      ...prev,
      [selectedDay]: prev[selectedDay].map((item) =>
        item.id === taskId ? { ...item, completed: !item.completed } : item
      ),
    }));
  }

  const jsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: 'Personal To-Do',
          url: typeof window !== 'undefined' ? `${window.location.origin}/` : undefined,
          description:
            'A calm personal to-do list app and day-wise calendar for private daily task planning across mobile and desktop.',
        },
        {
          '@type': 'SoftwareApplication',
          name: 'Personal To-Do',
          applicationCategory: 'ProductivityApplication',
          operatingSystem: 'Web',
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
          },
          featureList: [
            'Today, Upcoming, Overdue, and Completed views with live summary counters',
            'Rapid Enter quick-add bar with inline priority selection',
            'Day-wise Calendar and Agenda view with All day scheduling',
            'Instant search across tasks, notes, and tags',
            'Light and Dark mode with private user-owned workspace',
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: HOME_FAQS.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.answer,
            },
          })),
        },
      ],
    }),
    []
  );

  useSeo({
    title: 'Personal To-Do | Private Daily Task & Calendar Planner',
    description:
      'Organize Today, Upcoming, Overdue, and Completed tasks with notes, tags, checklists, and a day-wise calendar in a private workspace.',
    robots: 'index, follow',
    canonicalPath: '/',
    ogType: 'website',
    jsonLd,
  });

  return (
    <PublicLayout>
      <div className="space-y-[clamp(3rem,6vw,4.25rem)]">
        {/* Hero + Interactive Workspace Preview Card */}
        <section
          aria-labelledby="home-hero-title"
          className="grid gap-[clamp(1.75rem,4vw,2.75rem)] lg:grid-cols-12 lg:items-center"
        >
          <div className="min-w-0 space-y-5 lg:col-span-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              Private daily planner &amp; calendar
            </p>
            <h1
              id="home-hero-title"
              className="break-words text-[clamp(1.75rem,3.6vw,2.35rem)] leading-[1.15] font-semibold tracking-tight text-slate-900 dark:text-zinc-100"
            >
              A calm personal to-do list and daily task planner
            </h1>
            <p className="break-words text-[clamp(0.95rem,1.5vw,1.05rem)] leading-relaxed text-slate-600 dark:text-zinc-400">
              Organize Today, Upcoming, Overdue, and Completed work with checklists, notes, tags,
              and a day-wise calendar in one quiet workspace built for mobile and desktop.
            </p>

            {/* Symmetrical Hero CTAs */}
            <div className="flex flex-col items-stretch gap-3 pt-1 sm:flex-row sm:items-center">
              {user ? (
                <>
                  <Link
                    to="/dashboard"
                    className="box-border inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/calendar"
                    className="box-border inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    View Calendar
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="box-border inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
                  >
                    <span>Get started free</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/login"
                    className="box-border inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Interactive Local-State Workspace Preview Card */}
          <div className="min-w-0 lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-[clamp(1rem,2.5vw,1.25rem)] shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-zinc-800">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {selectedDay === 'wed' ? 'Today' : activeDayMeta.shortDay}
                  </p>
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    {activeDayMeta.heading}
                  </p>
                </div>
                <span
                  data-testid="preview-done-badge"
                  className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 tabular-nums transition-colors dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  {doneCount} of {activeDayTasks.length} done
                </span>
              </div>

              {/* Interactive 7-Day Calendar Strip */}
              <div
                className="mt-3 grid grid-cols-7 gap-1 text-center"
                role="group"
                aria-label="Preview week schedule"
              >
                {PREVIEW_DAYS.map((slot) => {
                  const isActive = selectedDay === slot.key;
                  const hasPending = previewTasksByDay[slot.key].some((t) => !t.completed);
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => setSelectedDay(slot.key)}
                      aria-pressed={isActive}
                      aria-label={slot.heading}
                      className={`flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 text-xs transition-colors ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 font-semibold text-white dark:border-indigo-500 dark:bg-indigo-600'
                          : 'border-transparent bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="text-[10px] opacity-80">{slot.shortDay}</span>
                      <span className="tabular-nums">{slot.dateNum}</span>
                      <span
                        className={`h-1 w-1 rounded-full ${
                          hasPending
                            ? isActive
                              ? 'bg-white/90'
                              : 'bg-indigo-500'
                            : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Interactive Sample Task Rows */}
              <div key={selectedDay} className="mt-3 space-y-2 transition-opacity duration-150">
                {activeDayTasks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => togglePreviewTask(item.id)}
                    aria-pressed={item.completed}
                    aria-label={`${item.completed ? 'Reopen' : 'Complete'} sample task ${item.title}`}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                      item.completed
                        ? 'border-slate-200/75 opacity-75 hover:border-slate-300 dark:border-zinc-800/80 dark:hover:border-zinc-700'
                        : 'border-slate-200 hover:border-slate-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        item.completed
                          ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                          : 'border-slate-300 bg-white dark:border-zinc-600 dark:bg-zinc-950'
                      }`}
                    >
                      {item.completed && <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm font-medium transition-colors ${
                          item.completed
                            ? 'text-slate-400 line-through dark:text-zinc-500'
                            : 'text-slate-900 dark:text-zinc-100'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-zinc-400">
                        {item.meta}
                      </p>
                    </div>

                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.dotClass}`} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Intrinsic Fluid Feature Grid (Live Workspace Features Only) */}
        <section aria-labelledby="home-features-heading" className="space-y-6">
          <div className="max-w-2xl">
            <h2
              id="home-features-heading"
              className="text-[clamp(1.35rem,2.4vw,1.65rem)] font-semibold tracking-tight text-slate-900 dark:text-zinc-100"
            >
              Everything included in your workspace
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
              Focused views, fast keyboard entry, flexible day-wise scheduling, and strict privacy
              for your personal tasks.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200">
                <ListChecks className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                Today, Upcoming, Overdue &amp; Completed views
              </h3>
              <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Track what matters right now with live summary counters, clickable bucket filters,
                and a daily completion progress bar.
              </p>
            </article>

            <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200">
                <Zap className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                Rapid Enter quick-add &amp; rich task details
              </h3>
              <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Add tasks directly from the quick-add bar with inline priority selection, or open the
                editor for notes, tags, and checklist steps.
              </p>
            </article>

            <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                Day-wise Calendar &amp; Agenda view
              </h3>
              <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Browse your week by day, plan focused single-day schedules, and pick exact local
                times or All-day scheduling with one toggle.
              </p>
            </article>

            <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200">
                <Search className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                Instant search, priority sorting &amp; private ownership
              </h3>
              <p className="mt-1.5 break-words text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Search tasks, notes, or tags immediately, switch Light or Dark mode, and keep full
                control over your account including instant deletion.
              </p>
            </article>
          </div>
        </section>

        {/* Bottom Frequently Asked Questions */}
        <section aria-labelledby="home-faq-heading" className="space-y-4">
          <div>
            <h2
              id="home-faq-heading"
              className="text-[clamp(1.35rem,2.4vw,1.65rem)] font-semibold tracking-tight text-slate-900 dark:text-zinc-100"
            >
              Frequently Asked Questions
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Clear answers about daily scheduling, fast capture, and account privacy.
            </p>
          </div>

          <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {HOME_FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              const panelId = `faq-panel-${idx}`;
              return (
                <div key={item.question} className="min-w-0 px-4 py-1 sm:px-5">
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 py-3 text-left text-sm font-semibold text-slate-900 sm:text-base dark:text-zinc-100"
                    >
                      <span className="min-w-0 break-words">{item.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>
                  {isOpen && (
                    <div
                      id={panelId}
                      className="pb-4 text-sm leading-relaxed text-slate-600 dark:text-zinc-400"
                    >
                      <p className="break-words">{item.answer}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
