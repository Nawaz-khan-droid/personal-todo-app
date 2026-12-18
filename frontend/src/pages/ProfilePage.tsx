import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, Trash2 } from 'lucide-react';
import { ApiError, profileApi } from '../api/client.ts';
import { AppShell } from '../components/AppShell.tsx';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useSeo } from '../utils/seo.ts';

export function ProfilePage() {
  useSeo({
    title: 'Profile & Account | Personal To-Do',
    description: 'Manage your Personal To-Do account profile, password, and erasure preferences.',
    robots: 'noindex, nofollow',
  });

  const { user, setUser, refreshUser, clearSessionState } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileConflict, setProfileConflict] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdError, setPwdError] = useState('');

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
    }
  }, [user]);

  async function handleReloadProfile() {
    setProfileConflict('');
    setProfileError('');
    try {
      await refreshUser();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to reload profile.');
    }
  }

  async function handleProfileSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;

    setProfileSaving(true);
    setProfileSuccess('');
    setProfileError('');
    setProfileConflict('');

    try {
      const res = await profileApi.update({
        name: name.trim(),
        email: email.trim(),
        version: user.version,
      });
      setUser(res.user);
      setProfileSuccess('Profile details saved.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === 'VERSION_CONFLICT') {
        setProfileConflict(
          'Your profile was updated in another tab or device. Reload to get the latest details.'
        );
      } else {
        setProfileError(err instanceof Error ? err.message : 'Could not update profile.');
      }
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPwdSaving(true);
    setPwdError('');

    try {
      await profileApi.changePassword({ currentPassword, newPassword });
      clearSessionState('Password updated. Please sign in again.');
      navigate('/login', { replace: true });
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setPwdSaving(false);
    }
  }

  async function handleDeleteAccount(confirmPassword?: string) {
    if (!confirmPassword) return;
    setDeleteBusy(true);
    setDeleteError('');

    try {
      await profileApi.deleteAccount({ currentPassword: confirmPassword });
      setDeleteOpen(false);
      clearSessionState('Your account and all personal tasks have been permanently deleted.');
      navigate('/login', { replace: true });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete account.');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <AppShell pageTitle="Profile & Account">
      <div className="space-y-6 pb-10">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-zinc-100">
            Profile &amp; Account
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
            Update your personal details, password, or account preferences.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
            Basic Details
          </h2>
          <p className="mt-0.5 mb-4 text-sm text-slate-500 dark:text-zinc-400">
            Your tasks and details sync automatically across all your signed-in devices.
          </p>

          {profileConflict && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="min-w-0 flex-1">{profileConflict}</p>
              <button
                type="button"
                onClick={handleReloadProfile}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-amber-900 px-3 text-xs font-medium text-white hover:bg-amber-800 dark:bg-amber-500 dark:text-zinc-950"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload details
              </button>
            </div>
          )}

          {profileError && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {profileError}
            </div>
          )}

          {profileSuccess && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              {profileSuccess}
            </div>
          )}

          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="profile-name"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300"
              >
                Full name
              </label>
              <input
                id="profile-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300"
              >
                Email address
              </label>
              <input
                id="profile-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={profileSaving}
                className="min-h-11 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                {profileSaving ? 'Saving...' : 'Save profile'}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
            Change Password
          </h2>
          <p className="mt-0.5 mb-4 text-sm text-slate-500 dark:text-zinc-400">
            For your security, updating your password signs you out across all devices so you can
            sign in fresh.
          </p>

          {pwdError && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {pwdError}
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300"
              >
                Current password
              </label>
              <input
                id="current-password"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="new-password"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-zinc-300"
              >
                New password
              </label>
              <input
                id="new-password"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="8+ characters with at least 1 letter & 1 number"
                className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={pwdSaving}
                className="min-h-11 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                {pwdSaving ? 'Updating...' : 'Update password'}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-rose-200 bg-white p-5 sm:p-6 dark:border-rose-900/60 dark:bg-zinc-900">
          <h2 className="text-base font-semibold text-rose-700 dark:text-rose-400">
            Delete Account & Data
          </h2>
          <p className="mt-1 mb-4 text-sm text-slate-600 dark:text-zinc-400">
            Permanently deletes your account, tasks, and active sign-ins across all devices. This
            action cannot be undone.
          </p>
          <button
            type="button"
            onClick={() => {
              setDeleteError('');
              setDeleteOpen(true);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-4 text-sm font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete Account & Data</span>
          </button>
        </section>
      </div>

      <ConfirmModal
        open={deleteOpen}
        title="Delete your account permanently?"
        description="Permanently deletes your account, tasks, and active sign-ins across all devices. This action cannot be undone."
        confirmLabel="Erase my account"
        requirePassword
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => !deleteBusy && setDeleteOpen(false)}
        onConfirm={handleDeleteAccount}
      />
    </AppShell>
  );
}
