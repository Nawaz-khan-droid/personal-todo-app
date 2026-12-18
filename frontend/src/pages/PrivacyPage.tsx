import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell.tsx';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useSeo } from '../utils/seo.ts';

type LegalTab = 'privacy' | 'terms';

export function PrivacyPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<LegalTab>('privacy');

  const jsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Privacy & Terms | Personal To-Do',
      url:
        typeof window !== 'undefined' ? `${window.location.origin}/privacy-terms` : undefined,
      description:
        'Plain-English privacy policy, essential cookie usage, instant self-service account deletion, and terms of use for Personal To-Do.',
    }),
    []
  );

  useSeo({
    title: 'Privacy & Terms | Personal To-Do Data Ownership & Policy',
    description:
      'Read Personal To-Do privacy policy and terms of use covering minimal data storage, essential login sessions, workspace privacy, and instant erasure.',
    robots: 'index, follow',
    canonicalPath: '/privacy-terms',
    ogType: 'website',
    jsonLd,
  });

  const content = (
    <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            Privacy &amp; Terms
          </h1>
          <p className="mt-1 break-words text-sm text-slate-500 dark:text-zinc-400">
            Clear, simple details on how your privacy is protected and the rules for using Personal
            To-Do.
          </p>
          <p className="mt-1.5 text-xs font-medium text-slate-400 dark:text-zinc-500">
            Last updated: December 2026
          </p>
        </div>
      </div>

      {/* Segmented Tab Switcher */}
      <div
        role="tablist"
        aria-label="Privacy and terms sections"
        className="mt-6 flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <button
          id="tab-privacy"
          type="button"
          role="tab"
          aria-selected={activeTab === 'privacy'}
          aria-controls="panel-privacy"
          onClick={() => setActiveTab('privacy')}
          className={`min-h-[44px] min-w-[120px] flex-1 rounded-lg px-3 text-sm font-medium transition-colors ${
            activeTab === 'privacy'
              ? 'bg-slate-900 text-white shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
              : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          Privacy Policy
        </button>
        <button
          id="tab-terms"
          type="button"
          role="tab"
          aria-selected={activeTab === 'terms'}
          aria-controls="panel-terms"
          onClick={() => setActiveTab('terms')}
          className={`min-h-[44px] min-w-[120px] flex-1 rounded-lg px-3 text-sm font-medium transition-colors ${
            activeTab === 'terms'
              ? 'bg-slate-900 text-white shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
              : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          Terms of Use
        </button>
      </div>

      {activeTab === 'privacy' ? (
        <div
          id="panel-privacy"
          role="tabpanel"
          aria-labelledby="tab-privacy"
          className="mt-6 space-y-6"
        >
          <section className="min-w-0 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              1. What We Collect
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              We save only what is needed for your account to work: your name, email address,
              securely encrypted password, and the tasks, notes, tags, and checklists you create.
            </p>
          </section>

          <section className="min-w-0 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              2. 100% Private Workspace
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              Your workspace is completely private. Only you can view or edit your tasks. There are
              no shared boards, no public feeds, and no admin accounts that can read your lists.
            </p>
          </section>

          <section className="min-w-0 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              3. Essential Login Sessions
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              Signing in stores one essential browser session so you stay signed in for 24 hours,
              or 30 days if you check &ldquo;Keep me signed in&rdquo;. We never use ads, analytics,
              or third-party tracking cookies.
            </p>
          </section>

          <section className="min-w-0 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              4. Instant Account Deletion
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              You can permanently delete your account and every task anytime from{' '}
              <Link
                to={user ? '/profile' : '/login'}
                className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Profile &amp; Account
              </Link>
              . Confirming your current password immediately removes your profile, tasks, and active
              sessions everywhere.
            </p>
          </section>
        </div>
      ) : (
        <div
          id="panel-terms"
          role="tabpanel"
          aria-labelledby="tab-terms"
          className="mt-6 space-y-6"
        >
          <section className="min-w-0 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              1. Your Account &amp; Acceptable Use
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              You are responsible for keeping your password secure and for all activity under your
              account. Please use the app only for lawful personal task management—do not attempt to
              disrupt, overload, or bypass security on our servers.
            </p>
          </section>

          <section className="min-w-0 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              2. Service Availability (&ldquo;As-Is&rdquo;)
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              Personal To-Do is provided on an &lsquo;as-is&rsquo; and &lsquo;as-available&rsquo;
              basis. While we work to keep your tasks accessible and synced reliably, we cannot
              guarantee uninterrupted uptime or that missed reminders will never occur. Please keep
              separate backups of critical information.
            </p>
          </section>

          <section className="min-w-0 space-y-1.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              3. Limitation of Liability &amp; Indemnification
            </h2>
            <p className="break-words text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              To the fullest extent permitted by applicable law, Personal To-Do is not liable for any
              indirect damages, missed deadlines, or data loss resulting from your use of the service.
              You agree to indemnify and hold us harmless from any claims, losses, or legal expenses
              arising out of your misuse of the app, content you store, or violation of these terms.
            </p>
          </section>
        </div>
      )}
    </div>
  );

  if (user) {
    return (
      <AppShell pageTitle="Privacy & Terms">
        <div className="pb-8">{content}</div>
      </AppShell>
    );
  }

  return (
    <PublicLayout>
      <div className="pb-2">{content}</div>
    </PublicLayout>
  );
}
