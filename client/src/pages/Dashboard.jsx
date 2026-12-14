import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, LogOut, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [projects, setProjects] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/projects')
      .then((res) => setProjects(res.data.projects))
      .catch(() => setError('Failed to load projects.'))
      .finally(() => setLoading(false));
  }, []);

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError('');
    try {
      const res = await api.post('/projects', { name, description });
      setProjects((prev) => [res.data.project, ...prev]);
      setName('');
      setDescription('');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not create project.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteProject = async (e, project) => {
    e.preventDefault();
    e.stopPropagation();

    const confirmed = window.confirm(
      `Delete "${project.name}" and all of its tasks and chat messages?`
    );
    if (!confirmed) return;

    setDeletingId(project.id);
    setError('');
    try {
      await api.delete(`/projects/${project.id}`);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
    } catch (err) {
      setError(err.response?.data?.error || 'Could not delete project.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="w-6 h-6 text-indigo-400" />
            <span className="text-lg font-bold tracking-tight text-white">ProjectFlow</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-300">Hi, {user?.name}</span>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* New Project Form */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-white mb-4">Create a New Project</h2>
          {error && <p className="text-sm text-red-400 mb-3">{error}</p>}
          <form onSubmit={handleCreateProject} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project name (e.g. Website Redesign)"
              className="rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description (optional)"
              className="rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {creating ? 'Creating...' : 'Create Project'}
            </button>
          </form>
        </section>

        {/* Project Cards */}
        <section>
          <h2 className="text-lg font-semibold text-white mb-4">Your Projects</h2>
          {loading ? (
            <p className="text-sm text-slate-400">Loading projects...</p>
          ) : projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center text-slate-400 text-sm">
              No projects yet. Create your first project above to open its Kanban board.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((project) => {
                const pct =
                  project.total_tasks > 0
                    ? Math.round((project.completed_tasks / project.total_tasks) * 100)
                    : 0;
                const isOwner = project.owner_id === user?.id;

                return (
                  <Link
                    key={project.id}
                    to={`/projects/${project.id}`}
                    className="group block rounded-2xl bg-slate-900 border border-slate-800 hover:border-indigo-500/60 p-5 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-white group-hover:text-indigo-400 transition">
                        {project.name}
                      </h3>
                      {isOwner && (
                        <button
                          type="button"
                          disabled={deletingId === project.id}
                          onClick={(e) => handleDeleteProject(e, project)}
                          title="Delete project"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-50 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-400 line-clamp-2 min-h-[2.5rem]">
                      {project.description || 'No description provided.'}
                    </p>

                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                        <span>
                          {project.completed_tasks} / {project.total_tasks} tasks done
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}