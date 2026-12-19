import { useState } from 'react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ApiError, authApi } from '../services/api';
import { auth } from '../lib/firebase';
import { UserAvatar } from '../components/UserAvatar';

export function ProfileSettingsPage() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMINISTRATOR';
  const hasPasswordProvider = Boolean(
    auth.currentUser?.providerData.some((p) => p.providerId === 'password')
  );

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [company, setCompany] = useState(user?.company || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const data = await authApi.updateMe({
        full_name: fullName.trim(),
        company: company.trim(),
        phone: phone.trim(),
      });
      setUser(data.user);
      showToast('Profile saved', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully', 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Could not change password',
        'error'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Dashboard', to: isAdmin ? '/admin/dashboard' : '/dashboard' },
        { label: 'Profile Settings' },
      ]}
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Profile Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your contact information and account password.
          </p>
        </div>

        <section className="rounded-lg border border-porcelain-200 bg-white p-6">
          <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
            {user && (
              <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="lg" />
            )}
            <div>
              <h2 className="text-base font-semibold text-slate-900">{user?.full_name}</h2>
              <p className="text-sm text-slate-500">
                {user?.email} · {isAdmin ? 'Administrator' : 'Customer'}
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-sm font-medium text-slate-700"
                >
                  Full name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm focus:border-violet-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="profile-company"
                  className="block text-sm font-medium text-slate-700"
                >
                  Organization
                </label>
                <input
                  id="profile-company"
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm focus:border-violet-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="max-w-sm">
              <label
                htmlFor="profile-phone"
                className="block text-sm font-medium text-slate-700"
              >
                Phone number
              </label>
              <input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1.5 block w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm focus:border-violet-600 focus:outline-none"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-md bg-electric-400 px-5 py-2 text-sm font-semibold text-midnight-950 hover:bg-electric-500 disabled:opacity-60"
              >
                {savingProfile ? 'Saving...' : 'Save profile'}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-lg border border-porcelain-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
          {hasPasswordProvider ? (
            <>
              <p className="mt-0.5 text-xs text-slate-500">
                Verify your current password to set a new password for your Firebase account.
              </p>

              <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
                <div className="max-w-sm">
                  <label
                    htmlFor="cur-pass"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Current password
                  </label>
                  <input
                    id="cur-pass"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1.5 block w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm focus:border-violet-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="new-pass"
                      className="block text-sm font-medium text-slate-700"
                    >
                      New password
                    </label>
                    <input
                      id="new-pass"
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="mt-1.5 block w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm focus:border-violet-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="conf-pass"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Confirm new password
                    </label>
                    <input
                      id="conf-pass"
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1.5 block w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm focus:border-violet-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="rounded-md bg-midnight-950 px-5 py-2 text-sm font-semibold text-white hover:bg-midnight-900 disabled:opacity-60"
                  >
                    {savingPassword ? 'Updating...' : 'Update password'}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-600">
              You signed in with Google. Password management is handled directly through your Google account settings.
            </p>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
