'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  FolderKanban,
  CheckCircle2,
  Clock,
  AlertCircle,
  Bell,
  ArrowRight,
  ListTodo,
} from 'lucide-react';
import { dashboardApi } from '@/api/services';
import { getApiErrorMessage } from '@/api/client';
import { DashboardData } from '@/types';
import {
  ErrorBanner,
  PriorityBadge,
  ProjectStatusBadge,
  Spinner,
  StatusBadge,
  formatDateTime,
} from '@/components/ui/Primitives';

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await dashboardApi.getOverview();
      setData(overview);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Spinner label="Loading dashboard..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  const { taskStats } = data;
  const pct = (count: number) =>
    taskStats.total > 0 ? Math.round((count / taskStats.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">Overview of your projects, tasks, and activity.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/projects" className="btn-secondary">
            View Projects
          </Link>
          <Link href="/tasks" className="btn-primary">
            All Tasks
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wide">Projects</span>
            <FolderKanban className="w-4 h-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{data.projectCount}</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wide">To Do</span>
            <ListTodo className="w-4 h-4 text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{taskStats.byStatus.TODO}</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wide">In Progress</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-700">{taskStats.byStatus.IN_PROGRESS}</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wide">Completed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{taskStats.byStatus.COMPLETED}</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wide">Overdue</span>
            <AlertCircle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-700">{taskStats.overdue}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Tasks by Status</h2>
          <div className="space-y-4">
            {[
              { label: 'To Do', count: taskStats.byStatus.TODO, color: 'bg-slate-500' },
              { label: 'In Progress', count: taskStats.byStatus.IN_PROGRESS, color: 'bg-blue-600' },
              { label: 'Completed', count: taskStats.byStatus.COMPLETED, color: 'bg-emerald-600' },
            ].map((bar) => (
              <div key={bar.label}>
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <span className="font-medium text-slate-700">{bar.label}</span>
                  <span className="text-slate-500">
                    {bar.count} ({pct(bar.count)}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${bar.color}`}
                    style={{ width: `${pct(bar.count)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-slate-900 font-semibold mb-1">
              <Bell className="w-4 h-4 text-brand-600" />
              Notifications
            </div>
            <p className="text-sm text-slate-500">
              You have{' '}
              <strong className="text-slate-900">{data.unreadNotifications}</strong> unread{' '}
              {data.unreadNotifications === 1 ? 'notification' : 'notifications'} delivered asynchronously via RabbitMQ.
            </p>
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>High Priority Tasks</span>
                <strong className="text-rose-700">{taskStats.byPriority.HIGH}</strong>
              </div>
              <div className="flex justify-between">
                <span>Medium Priority Tasks</span>
                <strong className="text-amber-700">{taskStats.byPriority.MEDIUM}</strong>
              </div>
              <div className="flex justify-between">
                <span>Low Priority Tasks</span>
                <strong className="text-slate-700">{taskStats.byPriority.LOW}</strong>
              </div>
            </div>
          </div>
          <Link
            href="/notifications"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            Open notification center <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Your Projects</h2>
            <Link href="/projects" className="text-xs font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {data.projects.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No projects yet. Create one to get started.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.projects.map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50 transition"
                >
                  <div className="min-w-0 pr-3">
                    <p className="text-sm font-medium text-slate-900 truncate">{project.name}</p>
                    <p className="text-xs text-slate-500">
                      {project.memberCount} members • {project.taskCount} tasks
                    </p>
                  </div>
                  <ProjectStatusBadge status={project.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recently Updated Tasks</h2>
            <Link href="/tasks" className="text-xs font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {data.recentTasks.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No tasks updated yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentTasks.map((task) => (
                <Link
                  key={task.id}
                  href={`/tasks/${task.id}`}
                  className="block px-5 py-3.5 hover:bg-slate-50 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 truncate">{task.title}</p>
                    <PriorityBadge priority={task.priority} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={task.status} />
                      <span className="truncate">{task.project?.name}</span>
                    </div>
                    <span>{formatDateTime(task.updatedAt)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
