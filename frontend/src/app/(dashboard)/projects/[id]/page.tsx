'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Trash2, UserPlus, UserMinus, Edit3 } from 'lucide-react';
import { projectApi, taskApi, userApi } from '@/api/services';
import { getApiErrorMessage } from '@/api/client';
import {
  ProjectDetails,
  ProjectStatus,
  Task,
  TaskPriority,
  TaskStatus,
  UserSummary,
} from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  Avatar,
  ErrorBanner,
  Modal,
  PriorityBadge,
  ProjectStatusBadge,
  Spinner,
  StatusBadge,
  formatDate,
} from '@/components/ui/Primitives';

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();

  const [project, setProject] = useState<ProjectDetails | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');
  const [assigneeFilter, setAssigneeFilter] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStatus, setEditStatus] = useState<ProjectStatus>('ACTIVE');

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<UserSummary[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('MEDIUM');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('TODO');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [projData, taskRes] = await Promise.all([
        projectApi.getById(id),
        taskApi.list({
          projectId: id,
          limit: 50,
          status: statusFilter,
          priority: priorityFilter,
          assigneeId: assigneeFilter || undefined,
        }),
      ]);
      setProject(projData);
      setTasks(taskRes.items);
      setEditName(projData.name);
      setEditDesc(projData.description ?? '');
      setEditStatus(projData.status);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, statusFilter, priorityFilter, assigneeFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const canManage = Boolean(project && user && (user.role === 'ADMIN' || project.createdBy === user.id));

  const openMemberModal = async () => {
    try {
      const list = await userApi.listUsers();
      setAllUsers(list);
      setSelectedUserId('');
      setMemberModalOpen(true);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleUpdateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await projectApi.update(id, {
        name: editName.trim(),
        description: editDesc.trim() || null,
        status: editStatus,
      });
      toast.success('Project updated');
      setEditOpen(false);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteProject = async () => {
    if (!id || !window.confirm('Delete this project and all of its tasks permanently?')) return;
    try {
      await projectApi.delete(id);
      toast.success('Project deleted');
      router.push('/projects');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !selectedUserId) return;
    try {
      await projectApi.addMembers(id, [selectedUserId]);
      toast.success('Member added to project');
      setMemberModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!id || !window.confirm('Remove this member from the project?')) return;
    try {
      await projectApi.removeMember(id, userId);
      toast.success('Member removed');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || taskTitle.trim().length < 2) {
      toast.error('Task title must be at least 2 characters.');
      return;
    }
    try {
      await taskApi.createUnderProject(id, {
        title: taskTitle.trim(),
        description: taskDesc.trim() || null,
        priority: taskPriority,
        status: taskStatus,
        assigneeId: taskAssigneeId || null,
        dueDate: taskDueDate ? `${taskDueDate}T23:59:59.000Z` : null,
      });
      toast.success('Task created');
      setTaskTitle('');
      setTaskDesc('');
      setTaskPriority('MEDIUM');
      setTaskStatus('TODO');
      setTaskAssigneeId('');
      setTaskDueDate('');
      setTaskModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (loading) return <Spinner label="Loading project..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadData} />;
  if (!project) return null;

  const existingMemberIds = new Set(project.members.map((m) => m.userId));
  const availableUsers = allUsers.filter((u) => !existingMemberIds.has(u.id));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 mb-3">
          <ArrowLeft className="w-4 h-4" /> Back to projects
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-slate-900">{project.name}</h1>
              <ProjectStatusBadge status={project.status} />
            </div>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              {project.description || 'No description provided.'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Created by {project.creator?.name ?? 'Unknown'} on {formatDate(project.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={() => setTaskModalOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> New Task
            </button>
            {canManage && (
              <>
                <button type="button" onClick={() => setEditOpen(true)} className="btn-secondary">
                  <Edit3 className="w-4 h-4" /> Edit
                </button>
                <button type="button" onClick={handleDeleteProject} className="btn-danger">
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Tasks', value: project.taskSummary.total },
          { label: 'To Do', value: project.taskSummary.todo },
          { label: 'In Progress', value: project.taskSummary.inProgress },
          { label: 'Completed', value: project.taskSummary.completed },
        ].map((stat) => (
          <div key={stat.label} className="card p-4">
            <p className="text-xs text-slate-500 font-medium">{stat.label}</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="card p-4 flex flex-col sm:flex-row gap-3">
            <select className="input-field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as TaskStatus | '')}>
              <option value="">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>
            <select className="input-field" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | '')}>
              <option value="">All Priorities</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <select className="input-field" value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)}>
              <option value="">All Assignees</option>
              {project.members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
              Project Tasks ({tasks.length})
            </div>
            {tasks.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No tasks match the current filters.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {tasks.map((task) => (
                  <Link
                    key={task.id}
                    href={`/tasks/${task.id}`}
                    className="block px-5 py-4 hover:bg-slate-50 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-sm text-slate-900">{task.title}</p>
                      <PriorityBadge priority={task.priority} />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3 flex-wrap text-xs text-slate-500">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={task.status} />
                        {task.assignee ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Avatar name={task.assignee.name} size="sm" />
                            {task.assignee.name}
                          </span>
                        ) : (
                          <span>Unassigned</span>
                        )}
                      </div>
                      <span>Due: {formatDate(task.dueDate)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card overflow-hidden h-fit">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-sm text-slate-900">
              Members ({project.members.length})
            </h2>
            {canManage && (
              <button
                type="button"
                onClick={openMemberModal}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {project.members.map((member) => (
              <div key={member.userId} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={member.name} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{member.name}</p>
                    <p className="text-xs text-slate-500 truncate">{member.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      member.projectRole === 'OWNER'
                        ? 'bg-brand-50 text-brand-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {member.projectRole}
                  </span>
                  {canManage && member.projectRole !== 'OWNER' && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.userId)}
                      className="text-slate-400 hover:text-rose-600"
                      title="Remove member"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal isOpen={editOpen} title="Edit Project" onClose={() => setEditOpen(false)}>
        <form onSubmit={handleUpdateProject} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
            <input className="input-field" value={editName} onChange={(e) => setEditName(e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea className="input-field min-h-[80px]" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
            <select className="input-field" value={editStatus} onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Save Changes</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={memberModalOpen} title="Add Project Member" onClose={() => setMemberModalOpen(false)}>
        <form onSubmit={handleAddMember} className="space-y-4">
          {availableUsers.length === 0 ? (
            <p className="text-sm text-slate-500">All existing users are already members of this project.</p>
          ) : (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Select User</label>
              <select
                className="input-field"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                required
              >
                <option value="">Choose a user...</option>
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setMemberModalOpen(false)}>Cancel</button>
            {availableUsers.length > 0 && (
              <button type="submit" className="btn-primary">Add Member</button>
            )}
          </div>
        </form>
      </Modal>

      <Modal isOpen={taskModalOpen} title="Create Task" onClose={() => setTaskModalOpen(false)}>
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
            <input className="input-field" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required placeholder="What needs to be done?" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea className="input-field min-h-[80px]" value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} placeholder="Add details..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select className="input-field" value={taskStatus} onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}>
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
              <select className="input-field" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Assignee</label>
              <select className="input-field" value={taskAssigneeId} onChange={(e) => setTaskAssigneeId(e.target.value)}>
                <option value="">Unassigned</option>
                {project.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Due Date</label>
              <input type="date" className="input-field" value={taskDueDate} onChange={(e) => setTaskDueDate(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setTaskModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Create Task</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
