'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { projectApi, taskApi, userApi } from '@/api/services';
import { getApiErrorMessage } from '@/api/client';
import {
  PaginationMeta,
  ProjectListItem,
  ProjectMember,
  Task,
  TaskPriority,
  TaskStatus,
  UserSummary,
} from '@/types';
import { useToast } from '@/context/ToastContext';
import {
  Avatar,
  EmptyState,
  ErrorBanner,
  Modal,
  Pagination,
  PriorityBadge,
  Spinner,
  StatusBadge,
  formatDate,
} from '@/components/ui/Primitives';

export default function TasksPage() {
  const toast = useToast();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | undefined>();
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newProjectId, setNewProjectId] = useState('');
  const [newProjectMembers, setNewProjectMembers] = useState<ProjectMember[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newStatus, setNewStatus] = useState<TaskStatus>('TODO');
  const [newPriority, setNewPriority] = useState<TaskPriority>('MEDIUM');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [newDueDate, setNewDueDate] = useState('');

  useEffect(() => {
    void Promise.all([projectApi.list({ limit: 100 }), userApi.listUsers()]).then(([pRes, uList]) => {
      setProjects(pRes.items);
      setUsers(uList);
      if (pRes.items[0]) setNewProjectId(pRes.items[0].id);
    });
  }, []);

  useEffect(() => {
    if (!createOpen || !newProjectId) return;
    let active = true;
    void projectApi
      .getById(newProjectId)
      .then((proj) => {
        if (!active) return;
        setNewProjectMembers(proj.members);
        setNewAssigneeId((prev) =>
          proj.members.some((m) => m.userId === prev) ? prev : ''
        );
      })
      .catch(() => {
        if (active) setNewProjectMembers([]);
      });
    return () => {
      active = false;
    };
  }, [createOpen, newProjectId]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await taskApi.list({
        page,
        limit: 15,
        search: search.trim() || undefined,
        status: statusFilter,
        priority: priorityFilter,
        assigneeId: assigneeFilter || undefined,
        projectId: projectFilter || undefined,
        sortBy: 'updatedAt',
        sortOrder: 'DESC',
      });
      setTasks(res.items);
      setMeta(res.meta);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, priorityFilter, assigneeFilter, projectFilter]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const handleQuickStatus = async (taskId: string, nextStatus: TaskStatus) => {
    try {
      await taskApi.update(taskId, { status: nextStatus });
      toast.success('Task status updated');
      await loadTasks();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectId) {
      toast.error('Please select a project first.');
      return;
    }
    try {
      await taskApi.createUnderProject(newProjectId, {
        title: newTitle.trim(),
        description: newDesc.trim() || null,
        status: newStatus,
        priority: newPriority,
        assigneeId: newAssigneeId || null,
        dueDate: newDueDate ? `${newDueDate}T23:59:59.000Z` : null,
      });
      toast.success('Task created');
      setNewTitle('');
      setNewDesc('');
      setNewStatus('TODO');
      setNewPriority('MEDIUM');
      setNewAssigneeId('');
      setNewDueDate('');
      setCreateOpen(false);
      await loadTasks();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tasks</h1>
          <p className="text-sm text-slate-500">Filter and manage tasks across all your projects.</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={projects.length === 0}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" /> New Task
        </button>
      </div>

      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="input-field pl-9"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className="input-field"
          value={projectFilter}
          onChange={(e) => {
            setProjectFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          className="input-field"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as TaskStatus | '');
            setPage(1);
          }}
        >
          <option value="">All Statuses</option>
          <option value="TODO">To Do</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
        </select>
        <select
          className="input-field"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value as TaskPriority | '');
            setPage(1);
          }}
        >
          <option value="">All Priorities</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        <select
          className="input-field"
          value={assigneeFilter}
          onChange={(e) => {
            setAssigneeFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Assignees</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Spinner label="Loading tasks..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadTasks} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No tasks found"
          description="Try clearing a filter or create a new task inside one of your projects."
        />
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Task</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((task) => (
                  <tr key={task.id} className="hover:bg-slate-50 transition">
                    <td className="px-5 py-3.5 max-w-xs">
                      <Link
                        href={`/tasks/${task.id}`}
                        className="font-medium text-slate-900 hover:text-brand-600 line-clamp-1"
                      >
                        {task.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                      {task.project ? (
                        <Link href={`/projects/${task.project.id}`} className="hover:underline">
                          {task.project.name}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <select
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none"
                        value={task.status}
                        onChange={(e) => handleQuickStatus(task.id, e.target.value as TaskStatus)}
                      >
                        <option value="TODO">To Do</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="COMPLETED">Completed</option>
                      </select>
                      <span className="sr-only">
                        <StatusBadge status={task.status} />
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <PriorityBadge priority={task.priority} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {task.assignee ? (
                        <div className="inline-flex items-center gap-2">
                          <Avatar name={task.assignee.name} size="sm" />
                          <span className="text-slate-700">{task.assignee.name}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                      {formatDate(task.dueDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </>
      )}

      <Modal isOpen={createOpen} title="Create Task" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Project</label>
            <select className="input-field" value={newProjectId} onChange={(e) => setNewProjectId(e.target.value)} required>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
            <input className="input-field" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea className="input-field min-h-[80px]" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select className="input-field" value={newStatus} onChange={(e) => setNewStatus(e.target.value as TaskStatus)}>
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
              <select className="input-field" value={newPriority} onChange={(e) => setNewPriority(e.target.value as TaskPriority)}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Assignee</label>
              <select className="input-field" value={newAssigneeId} onChange={(e) => setNewAssigneeId(e.target.value)}>
                <option value="">Unassigned</option>
                {newProjectMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Due Date</label>
              <input type="date" className="input-field" value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Create Task</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
