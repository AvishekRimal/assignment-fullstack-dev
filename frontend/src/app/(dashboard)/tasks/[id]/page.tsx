'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, History, Trash2, Save } from 'lucide-react';
import { projectApi, taskApi } from '@/api/services';
import { getApiErrorMessage } from '@/api/client';
import { ProjectMember, TaskDetails, TaskPriority, TaskStatus } from '@/types';
import { useToast } from '@/context/ToastContext';
import {
  Avatar,
  ErrorBanner,
  PriorityBadge,
  Spinner,
  StatusBadge,
  formatDateTime,
} from '@/components/ui/Primitives';

export default function TaskDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const toast = useToast();

  const [task, setTask] = useState<TaskDetails | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');

  const loadTask = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const details = await taskApi.getDetails(id);
      setTask(details);
      setTitle(details.title);
      setDescription(details.description ?? '');
      setStatus(details.status);
      setPriority(details.priority);
      setAssigneeId(details.assigneeId ?? '');
      setDueDate(details.dueDate ? details.dueDate.slice(0, 10) : '');

      const proj = await projectApi.getById(details.projectId);
      setMembers(proj.members);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadTask();
  }, [loadTask]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || title.trim().length < 2) {
      toast.error('Task title must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const updated = await taskApi.update(id, {
        title: title.trim(),
        description: description.trim() || null,
        status,
        priority,
        assigneeId: assigneeId || null,
        dueDate: dueDate ? `${dueDate}T23:59:59.000Z` : null,
      });
      setTask(updated);
      toast.success('Task saved. Activity history updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!task || !window.confirm('Delete this task permanently?')) return;
    try {
      await taskApi.delete(task.id);
      toast.success('Task deleted');
      router.push(`/projects/${task.projectId}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (loading) return <Spinner label="Loading task details..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadTask} />;
  if (!task) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <Link
            href={task.project ? `/projects/${task.project.id}` : '/tasks'}
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            {task.project ? `Back to ${task.project.name}` : 'Back to tasks'}
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900">{task.title}</h1>
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Created by {task.creator?.name ?? 'Unknown'} • Last updated {formatDateTime(task.updatedAt)}
          </p>
        </div>
        <button type="button" onClick={handleDelete} className="btn-danger self-start">
          <Trash2 className="w-4 h-4" /> Delete
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSave} className="card p-6 space-y-4 lg:col-span-2 h-fit">
          <h2 className="text-base font-semibold text-slate-900">Task Details</h2>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
            <input className="input-field" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea
              className="input-field min-h-[120px]"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the acceptance criteria and context..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select className="input-field" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
              <select className="input-field" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Assigned Member</label>
              <select className="input-field" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} ({m.email})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Due Date</label>
              <input type="date" className="input-field" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        <div className="card overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <History className="w-4 h-4 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Activity History ({task.activities.length})
            </h2>
          </div>

          {task.activities.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {task.activities.map((activity) => (
                <div key={activity.id} className="px-5 py-3.5 text-sm">
                  <div className="flex items-start gap-2.5">
                    <Avatar name={activity.actor?.name ?? 'User'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-slate-900">
                        <span className="font-medium">{activity.actor?.name ?? 'Unknown'}</span>{' '}
                        <span className="inline-block text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 ml-1">
                          {activity.action.replace('_', ' ')}
                        </span>
                      </p>
                      <p className="mt-0.5 text-slate-600 text-xs">{activity.description}</p>
                      {(activity.previousValue || activity.newValue) && (
                        <div className="mt-1.5 rounded bg-slate-50 border border-slate-100 px-2 py-1 text-[11px] font-mono text-slate-600 space-y-0.5 overflow-x-auto">
                          {activity.previousValue && (
                            <p>
                              <span className="text-rose-600">-</span> {JSON.stringify(activity.previousValue)}
                            </p>
                          )}
                          {activity.newValue && (
                            <p>
                              <span className="text-emerald-600">+</span> {JSON.stringify(activity.newValue)}
                            </p>
                          )}
                        </div>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatDateTime(activity.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
