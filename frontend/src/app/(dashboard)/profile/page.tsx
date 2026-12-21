'use client';

import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { userApi } from '@/api/services';
import { getApiErrorMessage } from '@/api/client';
import { Avatar } from '@/components/ui/Primitives';

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const [name, setName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [bio, setBio] = useState('');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setJobTitle(user.profile?.jobTitle ?? '');
    setBio(user.profile?.bio ?? '');
    setEmailNotifications(user.profile?.emailNotificationsEnabled ?? true);
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error('Name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await userApi.updateMe({
        name: name.trim(),
        jobTitle: jobTitle.trim() || null,
        bio: bio.trim() || null,
        emailNotificationsEnabled: emailNotifications,
      });
      await refreshUser();
      toast.success('Profile updated successfully');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profile Settings</h1>
        <p className="text-sm text-slate-500">Manage your account details and email preferences.</p>
      </div>

      <div className="card p-6 space-y-6">
        <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
          <Avatar name={user.name} size="lg" />
          <div>
            <p className="text-lg font-semibold text-slate-900">{user.name}</p>
            <p className="text-sm text-slate-500">{user.email}</p>
            <span className="mt-1 inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700">
              {user.role}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
            <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Job Title</label>
            <input
              className="input-field"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g., Full Stack Developer"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Bio</label>
            <textarea
              className="input-field min-h-[100px]"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell your team a bit about what you work on..."
            />
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              className="mt-1 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
            />
            <div>
              <p className="text-sm font-medium text-slate-900">Email notifications</p>
              <p className="text-xs text-slate-500">
                Receive emails when tasks are assigned to you or approaching their due date.
              </p>
            </div>
          </label>

          <div className="pt-2 flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
