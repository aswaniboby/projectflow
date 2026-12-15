import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import {
  Activity,
  AlignLeft,
  ArrowLeft,
  Calendar,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { io } from 'socket.io-client';
import TaskModal from '../components/TaskModal';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const COLUMNS = [
  { id: 'todo', title: 'To Do' },
  { id: 'in_progress', title: 'In Progress' },
  { id: 'done', title: 'Done' },
];

const PRIORITY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

const PRIORITY_STYLES = {
  low: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  high: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

const ACTION_BADGES = {
  task_created: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  task_moved: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  task_updated: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  member_invited: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

function getDueBadge(dueDate, status) {
  if (!dueDate) return null;
  const parsed = new Date(dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const isOverdue = parsed < today && status !== 'done';
  const label = parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return {
    label,
    className: isOverdue
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
      : 'bg-slate-700/70 text-slate-300 border-slate-600/60',
  };
}

function formatTimeAgo(dateString) {
  if (!dateString) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateString).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export default function ProjectBoard() {
  const { id } = useParams();
  const projectId = Number(id);
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activities, setActivities] = useState([]);

  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFeedback, setInviteFeedback] = useState({ type: '', text: '' });
  const [inviting, setInviting] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [loading, setLoading] = useState(true);

  const socketRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    api
      .get(`/projects/${projectId}`)
      .then((res) => {
        setProject(res.data.project);
        setMembers(res.data.members || []);
        setTasks(res.data.tasks || []);
        setMessages(res.data.messages || []);
        setActivities(res.data.activities || []);
      })
      .finally(() => setLoading(false));
  }, [projectId]);

  useEffect(() => {
    if (user?.id && !assigneeId) {
      setAssigneeId(String(user.id));
    }
  }, [user, assigneeId]);

  useEffect(() => {
    const socketUrl = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
    const socket = io(socketUrl, { withCredentials: true });
    socketRef.current = socket;

    socket.emit('join_project', projectId);

    socket.on('task_created', (newTask) => {
      setTasks((prev) => (prev.some((t) => t.id === newTask.id) ? prev : [...prev, newTask]));
    });

    socket.on('task_updated', (updatedTask) => {
      setTasks((prev) => prev.map((t) => (t.id === updatedTask.id ? updatedTask : t)));
    });

    socket.on('task_deleted', ({ id: deletedId }) => {
      setTasks((prev) => prev.filter((t) => t.id !== deletedId));
    });

    const handleIncomingMessage = (msg) => {
      const normalized = msg?.message || msg;
      if (!normalized) return;
      setMessages((prev) =>
        normalized.id && prev.some((m) => m.id === normalized.id) ? prev : [...prev, normalized]
      );
    };

    socket.on('receive_message', handleIncomingMessage);
    socket.on('new_message', handleIncomingMessage);

    socket.on('activity_logged', (activity) => {
      setActivities((prev) =>
        prev.some((a) => a.id === activity.id) ? prev : [activity, ...prev].slice(0, 40)
      );
    });

    return () => {
      socket.emit('leave_project', projectId);
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [projectId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      const matchesPriority = priorityFilter === 'all' || t.priority === priorityFilter;
      if (!matchesPriority) return false;
      if (!q) return true;

      const inTitle = (t.title || '').toLowerCase().includes(q);
      const inDesc = (t.description || '').toLowerCase().includes(q);
      const inAssignee = (t.assignee_name || '').toLowerCase().includes(q);
      return inTitle || inDesc || inAssignee;
    });
  }, [tasks, searchQuery, priorityFilter]);

  const hasActiveFilters = searchQuery.trim() !== '' || priorityFilter !== 'all';

  const handleInviteMember = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setInviteFeedback({ type: '', text: '' });

    try {
      const res = await api.post(`/projects/${projectId}/members`, {
        email: inviteEmail.trim(),
      });
      setMembers(res.data.members);
      setInviteEmail('');
      setInviteFeedback({
        type: 'success',
        text: `Added ${res.data.member.name} to the project.`,
      });
    } catch (err) {
      setInviteFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Could not invite member.',
      });
    } finally {
      setInviting(false);
    }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await api.post('/tasks', {
      project_id: projectId,
      title,
      priority,
      due_date: dueDate || null,
      assignee_id: assigneeId ? Number(assigneeId) : null,
      status: 'todo',
    });
    setTasks((prev) =>
      prev.some((t) => t.id === res.data.task.id) ? prev : [...prev, res.data.task]
    );
    setTitle('');
    setPriority('medium');
    setDueDate('');
  };

  const handleSaveTask = async (taskId, updates) => {
    const res = await api.patch(`/tasks/${taskId}`, updates);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? res.data.task : t)));
  };

  const handleDeleteTask = async (e, taskId) => {
    e.stopPropagation();
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    await api.delete(`/tasks/${taskId}`);
  };

  const handleDragEnd = async (result) => {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    const taskId = Number(draggableId);
    const nextStatus = destination.droppableId;

    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, status: nextStatus, position: destination.index } : t
      )
    );

    await api.patch(`/tasks/${taskId}`, {
      status: nextStatus,
      position: destination.index,
    });
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !socketRef.current) return;
    socketRef.current.emit('send_message', {
      projectId,
      userId: user?.id,
      content: trimmed,
    });
    setChatInput('');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Loading workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-900/70 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Projects
          </Link>
          <div>
            <h1 className="text-lg font-bold text-white">{project?.name}</h1>
            {project?.description && (
              <p className="text-xs text-slate-400">{project.description}</p>
            )}
          </div>
        </div>

        {/* Quick Add Task */}
        <form onSubmit={handleAddTask} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New task title..."
            className="w-44 md:w-56 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
          />
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            title="Assign task to member"
            className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-sm text-slate-200 focus:outline-none"
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={String(m.id)}>
                {m.name}
              </option>
            ))}
          </select>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-sm text-slate-200 focus:outline-none"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            title="Optional due date"
            className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-sm font-semibold text-white transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>
      </header>

      {/* Team Members & Invite Bar */}
      <section className="border-b border-slate-800/80 bg-slate-900/40 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 mr-1">
            <Users className="w-3.5 h-3.5 text-indigo-400" />
            Members ({members.length}):
          </span>
          {members.map((m) => (
            <span
              key={m.id}
              className="rounded-full bg-slate-800 border border-slate-700 px-2.5 py-1 text-xs text-slate-200"
              title={m.email}
            >
              {m.name}
              {m.role === 'owner' && (
                <span className="ml-1 text-[10px] text-indigo-400">(owner)</span>
              )}
            </span>
          ))}
        </div>

        <form onSubmit={handleInviteMember} className="flex items-center gap-2">
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="Invite teammate by email..."
            className="w-52 sm:w-64 rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={inviting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 border border-slate-700 hover:border-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {inviting ? 'Inviting...' : 'Invite'}
          </button>
        </form>
      </section>

      {inviteFeedback.text && (
        <div
          className={`px-6 py-2 text-xs border-b border-slate-800 ${
            inviteFeedback.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-300'
              : 'bg-rose-500/10 text-rose-300'
          }`}
        >
          {inviteFeedback.text}
        </div>
      )}

      {/* Main Board + Right Sidebar (Activity Feed + Live Chat) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-6 p-6">
        {/* Search/Filter Bar + Kanban Columns (3 cols) */}
        <div className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, notes, or assignee..."
                className="w-full rounded-lg bg-slate-800 border border-slate-700 pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {PRIORITY_FILTERS.map((pf) => {
                const active = priorityFilter === pf.id;
                return (
                  <button
                    key={pf.id}
                    type="button"
                    onClick={() => setPriorityFilter(pf.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {pf.label}
                  </button>
                );
              })}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPriorityFilter('all');
                  }}
                  className="ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:text-white transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>

          <DragDropContext onDragEnd={handleDragEnd}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {COLUMNS.map((col) => {
                const colTasks = filteredTasks.filter((t) => t.status === col.id);
                return (
                  <Droppable key={col.id} droppableId={col.id}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`rounded-2xl border p-4 min-h-[28rem] transition ${
                          snapshot.isDraggingOver
                            ? 'bg-slate-900 border-indigo-500/60'
                            : 'bg-slate-900/60 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-4">
                          <h2 className="text-sm font-semibold text-slate-200">{col.title}</h2>
                          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-400">
                            {colTasks.length}
                          </span>
                        </div>

                        <div className="space-y-3">
                          {colTasks.map((task, index) => {
                            const dueBadge = getDueBadge(task.due_date, task.status);
                            return (
                              <Draggable
                                key={task.id}
                                draggableId={String(task.id)}
                                index={index}
                              >
                                {(dragProvided) => (
                                  <div
                                    ref={dragProvided.innerRef}
                                    {...dragProvided.draggableProps}
                                    {...dragProvided.dragHandleProps}
                                    onClick={() => setSelectedTask(task)}
                                    className="rounded-xl bg-slate-800/90 border border-slate-700/80 p-3.5 shadow-sm hover:border-indigo-500/60 transition cursor-pointer"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="text-sm font-medium text-white">{task.title}</p>
                                      <button
                                        onClick={(e) => handleDeleteTask(e, task.id)}
                                        className="text-slate-500 hover:text-rose-400 transition cursor-pointer"
                                        title="Delete task"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>

                                    {task.description && (
                                      <p className="mt-1.5 text-xs text-slate-400 line-clamp-2">
                                        {task.description}
                                      </p>
                                    )}

                                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${
                                            PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.medium
                                          }`}
                                        >
                                          {task.priority}
                                        </span>

                                        {dueBadge && (
                                          <span
                                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${dueBadge.className}`}
                                          >
                                            <Calendar className="w-3 h-3" />
                                            {dueBadge.label}
                                          </span>
                                        )}

                                        {task.assignee_name && (
                                          <span className="rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                                            @{task.assignee_name}
                                          </span>
                                        )}
                                      </div>

                                      {task.description && (
                                        <AlignLeft
                                          className="w-3.5 h-3.5 text-slate-500"
                                          title="Has description"
                                        />
                                      )}
                                    </div>
                                  </div>
                                )}
                              </Draggable>
                            );
                          })}
                          {provided.placeholder}
                        </div>
                      </div>
                    )}
                  </Droppable>
                );
              })}
            </div>
          </DragDropContext>
        </div>

        {/* Right Sidebar: Live Activity Feed + Team Chat (1 col) */}
        <aside className="flex flex-col gap-6">
          {/* Activity Feed */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 flex flex-col max-h-72">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-semibold text-white">Activity Feed</h2>
              </div>
              <span className="text-[11px] text-slate-500">{activities.length}</span>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {activities.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Task changes and invites will appear here live.
                </p>
              ) : (
                activities.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-slate-800/70 border border-slate-700/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="font-semibold text-white">{item.actor_name}</span>
                      <span className="text-[10px] text-slate-500">
                        {formatTimeAgo(item.created_at)}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{item.summary}</p>
                    <span
                      className={`mt-1.5 inline-block rounded border px-1.5 py-0.2 text-[10px] font-medium ${
                        ACTION_BADGES[item.action_type] ||
                        'bg-slate-700/60 text-slate-300 border-slate-600'
                      }`}
                    >
                      {item.action_type.replace('_', ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Real-Time Project Chat */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 flex flex-col h-[24rem] flex-1">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">Team Chat</h2>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center mt-8">
                  No messages yet. Say hello to your team!
                </p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="rounded-xl bg-slate-800/80 px-3 py-2 text-xs">
                    <div className="font-semibold text-indigo-300 mb-0.5">{m.sender_name}</div>
                    <p className="text-slate-200 break-words">{m.content}</p>
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendMessage}
              className="p-3 border-t border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 p-2 text-white transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </aside>
      </div>

      {/* Task Edit Modal */}
      {selectedTask && (
        <TaskModal
          task={selectedTask}
          members={members}
          onClose={() => setSelectedTask(null)}
          onSave={handleSaveTask}
        />
      )}
    </div>
  );
}