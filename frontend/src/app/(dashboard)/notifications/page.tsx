'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { notificationApi, taskApi } from '@/api/services';
import { getApiErrorMessage } from '@/api/client';
import { NotificationItem } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { useToast } from '@/context/ToastContext';
import { EmptyState, ErrorBanner, Spinner, formatDateTime } from '@/components/ui/Primitives';

export default function NotificationsPage() {
  const { user } = useAuth();
  const { setUnreadCount: setGlobalUnreadCount } = useNotifications();
  const toast = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await notificationApi.list({ unreadOnly, limit: 50 });
      setItems(res.items);
      setUnreadCount(res.unreadCount);
      setGlobalUnreadCount(res.unreadCount);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, setGlobalUnreadCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkRead = async (id: string) => {
    try {
      await notificationApi.markRead(id);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationApi.markAllRead();
      toast.success('All notifications marked as read');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleRunDueScan = async () => {
    try {
      const res = await taskApi.triggerDueReminders();
      toast.success(`Due-date scan finished: ${res.scanned} scanned, ${res.emitted} emitted.`);
      setTimeout(() => void load(), 1000);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">
            Async task assignment and due-date alerts ({unreadCount} unread).
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {user?.role === 'ADMIN' && (
            <button type="button" onClick={handleRunDueScan} className="btn-secondary">
              <RefreshCw className="w-4 h-4" /> Scan Due Tasks
            </button>
          )}
          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            className="btn-secondary"
          >
            {unreadOnly ? 'Show All' : 'Unread Only'}
          </button>
          {unreadCount > 0 && (
            <button type="button" onClick={handleMarkAllRead} className="btn-primary">
              <CheckCheck className="w-4 h-4" /> Mark All Read
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading notifications..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          title="All caught up!"
          description="You have no notifications matching the current filter."
        />
      ) : (
        <div className="card divide-y divide-slate-100 overflow-hidden">
          {items.map((item) => (
            <div
              key={item.id}
              className={`px-5 py-4 flex items-start justify-between gap-4 transition ${
                item.isRead ? 'bg-white' : 'bg-brand-50/40'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`mt-0.5 p-2 rounded-lg shrink-0 ${
                    item.type === 'TASK_OVERDUE'
                      ? 'bg-rose-100 text-rose-600'
                      : item.type === 'TASK_DUE_SOON'
                        ? 'bg-amber-100 text-amber-600'
                        : 'bg-brand-100 text-brand-600'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    {!item.isRead && (
                      <span className="w-2 h-2 rounded-full bg-brand-600 shrink-0" />
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-slate-600">{item.message}</p>
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-400">
                    <span>{formatDateTime(item.createdAt)}</span>
                    {item.taskId && (
                      <Link
                        href={`/tasks/${item.taskId}`}
                        className="text-brand-600 font-medium hover:underline"
                      >
                        View task
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              {!item.isRead && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(item.id)}
                  className="text-xs font-medium text-brand-600 hover:text-brand-700 shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
