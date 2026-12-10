import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CloudSun,
  Folder,
  Images,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Plus,
  Save,
  Settings2,
  Shield,
  Trash2,
  Users,
  Video,
  Wind,
} from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  creatorProjectsApi,
  type ProjectCallDto,
  type ProjectCommentDto,
  type ProjectDetail,
  type ProjectLogisticsDto,
  type ProjectStage,
  type ProjectTaskDto,
} from '@cabmora/api-client';
import { Select } from '@cabmora/ui';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useAuth } from '@/shared/auth';
import { FigmaCommentWorkspace } from '@/shared/collaboration/FigmaCommentWorkspace';
import { ProjectCallPanel } from '@/shared/collaboration/ProjectCallPanel';
import { formatLiveCountdown } from '@/shared/collaboration/studioWorkspaceStore';
import { ProjectGalleryStudio } from '../components/ProjectGalleryStudio';

const STAGE_LABEL: Record<ProjectStage, string> = {
  draft: 'Draft',
  booked: 'Booked',
  shooting: 'Shooting',
  editing: 'Editing',
  in_review: 'In Review',
  delivered: 'Delivered',
  closed: 'Closed',
};

const ALL_STAGES: ProjectStage[] = [
  'draft',
  'booked',
  'shooting',
  'editing',
  'in_review',
  'delivered',
  'closed',
];

type SettingsDraft = {
  privacy_level: 'Private' | 'Team Only' | 'Client & Team Only' | 'Password Protected' | 'Public';
  access_password: string;
  expiration_date: string;
  disable_screenshots: boolean;
  enable_watermarks: boolean;
  allow_downloads: boolean;
  download_quality: 'Original High-Res' | 'Web-Optimized (2K)' | 'Both';
  pin_protected: boolean;
  pin_code: string;
  allow_commenting: boolean;
  allow_proofing_notes: boolean;
  require_client_auth: boolean;
  allow_sharing: boolean;
  allow_guest_reshare: boolean;
  show_social_share: boolean;
  assigned_team_member_ids: string[];
};

const EMPTY_SETTINGS: SettingsDraft = {
  privacy_level: 'Client & Team Only',
  access_password: '',
  expiration_date: '',
  disable_screenshots: true,
  enable_watermarks: true,
  allow_downloads: true,
  download_quality: 'Original High-Res',
  pin_protected: false,
  pin_code: '',
  allow_commenting: true,
  allow_proofing_notes: true,
  require_client_auth: true,
  allow_sharing: true,
  allow_guest_reshare: true,
  show_social_share: false,
  assigned_team_member_ids: [],
};

export default function ProjectDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'gallery' | 'tasks' | 'comments' | 'calls' | 'settings'>('overview');

  // Edit overview form
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [priceMajor, setPriceMajor] = useState('');
  const [description, setDescription] = useState('');
  const [savingOverview, setSavingOverview] = useState(false);

  // Tasks, comments, calls, settings, team
  const [tasks, setTasks] = useState<ProjectTaskDto[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [comments, setComments] = useState<ProjectCommentDto[]>([]);
  const [calls, setCalls] = useState<ProjectCallDto[]>([]);
  const [teamMembers, setTeamMembers] = useState<
    { id: string; full_name: string; email: string; role: string; status: string }[]
  >([]);
  const [settings, setSettings] = useState<SettingsDraft>(EMPTY_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);
  const [logistics, setLogistics] = useState<ProjectLogisticsDto | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const loadProject = useCallback(async () => {
    if (!id) return;
    try {
      const [detail, taskRows, commentRows, callRows, settingsDto, teamRows, logDto] =
        await Promise.all([
          creatorProjectsApi.getProject(id),
          collaborationApi.listProjectTasks(id).catch(() => []),
          collaborationApi.listProjectComments(id).catch(() => []),
          collaborationApi.listProjectCalls(id).catch(() => []),
          collaborationApi.getProjectSettings(id).catch(() => null),
          collaborationApi.listCreatorTeamMembers().catch(() => []),
          collaborationApi.getProjectLogistics(id).catch(() => null),
        ]);
      setProject(detail);
      setLogistics(logDto);
      setTick(0);
      setTitle(detail.title);
      setLocation(detail.location || '');
      setEventDate(detail.event_date ? detail.event_date.slice(0, 10) : '');
      setDeadline(detail.deadline ? detail.deadline.slice(0, 10) : '');
      setPriceMajor(detail.price_minor != null ? String(detail.price_minor / 100) : '');
      setDescription(detail.description || '');
      setTasks(taskRows);
      setComments(commentRows);
      setCalls(callRows);
      setTeamMembers(teamRows);
      if (settingsDto) {
        setSettings({
          privacy_level: settingsDto.privacy_level,
          access_password: settingsDto.access_password,
          expiration_date: settingsDto.expiration_date,
          disable_screenshots: settingsDto.disable_screenshots,
          enable_watermarks: settingsDto.enable_watermarks,
          allow_downloads: settingsDto.allow_downloads,
          download_quality: settingsDto.download_quality,
          pin_protected: settingsDto.pin_protected,
          pin_code: settingsDto.pin_code,
          allow_commenting: settingsDto.allow_commenting,
          allow_proofing_notes: settingsDto.allow_proofing_notes,
          require_client_auth: settingsDto.require_client_auth,
          allow_sharing: settingsDto.allow_sharing,
          allow_guest_reshare: settingsDto.allow_guest_reshare,
          show_social_share: settingsDto.show_social_share,
          assigned_team_member_ids: settingsDto.assigned_team_member_ids,
        });
      }
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load project details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  const handleStageChange = async (nextStage: ProjectStage) => {
    if (!project) return;
    try {
      await creatorProjectsApi.changeProjectStage(project.id, nextStage);
      await loadProject();
      showToast(`Stage updated to ${STAGE_LABEL[nextStage]}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update stage.');
    }
  };

  const handleSaveOverview = async (e: FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingOverview(true);
    try {
      await creatorProjectsApi.updateProject(project.id, {
        title: title.trim(),
        location: location.trim(),
        event_date: eventDate || null,
        deadline: deadline || null,
        price_minor: priceMajor ? Math.round(Number(priceMajor) * 100) : null,
        description: description.trim(),
      });
      await loadProject();
      showToast('Project details saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save details.');
    } finally {
      setSavingOverview(false);
    }
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!project || !newTaskTitle.trim()) return;
    try {
      const created = await collaborationApi.createProjectTask(project.id, {
        title: newTaskTitle.trim(),
        priority: 'medium',
      });
      setTasks((prev) => [created, ...prev]);
      setNewTaskTitle('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create task.');
    }
  };

  const handleToggleTask = async (task: ProjectTaskDto) => {
    const nextStatus = task.status === 'completed' ? 'todo' : 'completed';
    try {
      const updated = await collaborationApi.updateProjectTask(task.id, { status: nextStatus });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update task.');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await collaborationApi.deleteProjectTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete task.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingSettings(true);
    try {
      await Promise.all([
        collaborationApi.updateProjectSettings(project.id, settings),
        creatorProjectsApi.updateProject(project.id, {
          watermark_policy: settings.enable_watermarks ? 'until_paid' : 'never',
          allow_downloads: settings.allow_downloads,
          allow_client_sharing: settings.allow_sharing,
        }),
      ]);
      await loadProject();
      showToast('Project privacy, security, and team settings saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title={project?.title ?? 'Project Details'}
            subtitle={project ? `${project.event_type} • ${STAGE_LABEL[project.stage]}` : 'Loading…'}
            icon={Folder}
            onToggleSidebar={toggleSidebar}
          >
            {project && (
              <Link
                to={`/messages?project=${project.id}`}
                className="px-4 py-2 rounded-lg bg-ink text-canvas text-[12px] font-semibold hover:bg-gold hover:text-ink transition-colors flex items-center gap-1.5"
              >
                <MessageSquare size={14} />
                <span>Message Client</span>
              </Link>
            )}
            <PortalBell />
            <PortalAvatar src={user?.avatar_url ?? ''} />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-10 overflow-y-auto">
            <div className={`${activeTab === 'gallery' ? 'max-w-[1480px]' : 'max-w-[1200px]'} mx-auto space-y-6 transition-all`}>
              <Link
                to="/projects"
                className="inline-flex items-center gap-1.5 text-[13px] text-ink/60 hover:text-ink"
              >
                <ArrowLeft size={14} /> Back to Projects
              </Link>

              {toast && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-5 py-3 rounded-xl text-[13.5px] flex items-center gap-2">
                  <CheckCircle2 size={16} />
                  <span>{toast}</span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-800 px-5 py-3 rounded-xl text-[13.5px]"
                >
                  {error}
                </div>
              )}

              {loading ? (
                <div className="bg-white border border-ink/10 rounded-xl p-12 text-center text-ink/50">
                  Loading project from database…
                </div>
              ) : !project ? (
                <div className="bg-white border border-ink/10 rounded-xl p-12 text-center text-ink/60">
                  Project not found.
                </div>
              ) : (
                <>
                  {/* Header Summary Card */}
                  <div className="bg-white border border-ink/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="font-serif text-[28px] text-ink">{project.title}</h1>
                        <span className="text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-gold/15 text-ink border border-gold/30 font-semibold">
                          {project.event_type}
                        </span>
                      </div>
                      <div className="text-[13px] text-ink/60 flex flex-wrap items-center gap-4">
                        <span>Client: {project.customer_name ?? 'Unassigned'}</span>
                        {project.customer_email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail size={12} /> {project.customer_email}
                          </span>
                        )}
                        {project.customer_phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone size={12} /> {project.customer_phone}
                          </span>
                        )}
                        {project.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} /> {project.location}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Select
                        value={project.stage}
                        onChange={(e) => void handleStageChange(e.target.value as ProjectStage)}
                        className="bg-canvas border border-ink/15 rounded-lg pl-3.5 pr-9 py-2 text-[13.5px] font-medium outline-none focus:border-gold"
                      >
                        {ALL_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {STAGE_LABEL[st]}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  {/* Live Weather, Venue Distance & Timeline Deadline Banner */}
                  {logistics && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Weather */}
                      <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-2">
                        <div className="text-[11px] uppercase tracking-[0.14em] text-gold-deep font-semibold flex items-center gap-1.5">
                          <CloudSun size={14} /> Shoot Weather Forecast
                        </div>
                        {logistics.weather ? (
                          <>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-serif text-[26px] text-ink">
                                {logistics.weather.temp_c}°C{' '}
                                <span className="text-[14px] text-ink/55 font-sans">
                                  ({logistics.weather.temp_f}°F)
                                </span>
                              </span>
                              <span className="text-[12.5px] font-medium text-ink/75">
                                {logistics.weather.condition}
                              </span>
                            </div>
                            <div className="text-[12px] text-ink/60 flex flex-wrap items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <Wind size={12} /> {logistics.weather.wind_kmh} km/h
                              </span>
                              <span>• {logistics.weather.drone_status}</span>
                            </div>
                            <div className="text-[11.5px] text-ink/50">
                              Golden Hour: {logistics.weather.golden_hour}
                            </div>
                          </>
                        ) : (
                          <p className="text-[13px] text-ink/50">
                            Add a shoot location in Overview to load live weather &amp; wind data.
                          </p>
                        )}
                      </div>

                      {/* Venue Distance */}
                      <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-2">
                        <div className="text-[11px] uppercase tracking-[0.14em] text-gold-deep font-semibold flex items-center gap-1.5">
                          <Navigation size={14} /> Venue Distance
                        </div>
                        {logistics.location && logistics.location !== 'Location TBD' ? (
                          <>
                            <div className="font-serif text-[26px] text-ink tabular-nums">
                              {logistics.venue_distance_km} km
                            </div>
                            <div className="text-[12.5px] font-medium text-ink/75">
                              {logistics.venue_travel_time} from {logistics.studio_base}
                            </div>
                            <div className="text-[11.5px] text-ink/50 truncate">
                              Destination: {logistics.location}
                            </div>
                          </>
                        ) : (
                          <p className="text-[13px] text-ink/50">
                            Add a venue location to calculate travel distance &amp; drive time.
                          </p>
                        )}
                      </div>

                      {/* Timeline Deadline Countdown */}
                      <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-2">
                        <div className="text-[11px] uppercase tracking-[0.14em] text-gold-deep font-semibold flex items-center gap-1.5">
                          <Clock size={14} /> Timeline Deadline
                        </div>
                        {logistics.hours_remaining != null ? (
                          (() => {
                            const cd = formatLiveCountdown(
                              Math.max(0, logistics.hours_remaining),
                              tick,
                            );
                            const urgent = logistics.deadline_level === 'critical';
                            return (
                              <>
                                <div
                                  className={`font-mono text-[22px] font-bold tabular-nums ${
                                    urgent ? 'text-rose-700' : 'text-ink'
                                  }`}
                                >
                                  {logistics.hours_remaining <= 0 ? 'OVERDUE' : cd.label}
                                </div>
                                <div
                                  className={`text-[12px] flex items-center gap-1.5 font-medium ${
                                    urgent
                                      ? 'text-rose-700'
                                      : logistics.deadline_level === 'warning'
                                        ? 'text-amber-700'
                                        : 'text-emerald-700'
                                  }`}
                                >
                                  {urgent && <AlertTriangle size={12} />}
                                  <span>{logistics.deadline_warning}</span>
                                </div>
                              </>
                            );
                          })()
                        ) : (
                          <p className="text-[13px] text-ink/50">
                            Set a Delivery Deadline or Event Date in Overview to start the live
                            countdown.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tabs */}
                  <div className="flex items-center gap-2 border-b border-ink/10 overflow-x-auto">
                    {(
                      [
                        ['overview', 'Overview & Details', Folder],
                        ['gallery', 'Gallery', Images],
                        ['tasks', `Tasks (${tasks.length})`, CheckCircle2],
                        ['comments', `Comments (${comments.length})`, MessageSquare],
                        ['calls', `Calls (${calls.length})`, Video],
                        ['settings', 'Settings & Team', Settings2],
                      ] as const
                    ).map(([key, label, Icon]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActiveTab(key)}
                        className={`px-4 py-3 text-[13.5px] font-medium border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
                          activeTab === key
                            ? 'border-gold text-ink'
                            : 'border-transparent text-ink/55 hover:text-ink'
                        }`}
                      >
                        <Icon size={15} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Tab 2: Gallery Designer & Delivery Studio */}
                  {activeTab === 'gallery' && (
                    <ProjectGalleryStudio
                      project={project}
                      comments={comments}
                      onProjectUpdated={loadProject}
                      onNotify={showToast}
                    />
                  )}

                  {/* Tab 1: Overview */}
                  {activeTab === 'overview' && (
                    <form
                      onSubmit={handleSaveOverview}
                      className="bg-white border border-ink/10 rounded-2xl p-6 space-y-5"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div>
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Title
                          </label>
                          <input
                            type="text"
                            required
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Location
                          </label>
                          <input
                            type="text"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Event Date
                          </label>
                          <input
                            type="date"
                            value={eventDate}
                            onChange={(e) => setEventDate(e.target.value)}
                            className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Delivery Deadline
                          </label>
                          <input
                            type="date"
                            value={deadline}
                            onChange={(e) => setDeadline(e.target.value)}
                            className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Agreed Price ({project.currency})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={priceMajor}
                            onChange={(e) => setPriceMajor(e.target.value)}
                            className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                          Project Brief & Notes
                        </label>
                        <textarea
                          rows={4}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingOverview}
                          className="px-5 py-2.5 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-60 flex items-center gap-2 cursor-pointer"
                        >
                          <Save size={15} />
                          <span>{savingOverview ? 'Saving…' : 'Save Details'}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Tab 2: Tasks */}
                  {activeTab === 'tasks' && (
                    <div className="bg-white border border-ink/10 rounded-2xl p-6 space-y-5">
                      <form onSubmit={handleAddTask} className="flex gap-3">
                        <input
                          type="text"
                          value={newTaskTitle}
                          onChange={(e) => setNewTaskTitle(e.target.value)}
                          placeholder="Add a production task (saved to Postgres)..."
                          className="flex-1 bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2.5 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus size={15} /> Add Task
                        </button>
                      </form>

                      {tasks.length === 0 ? (
                        <p className="text-[13.5px] text-ink/50 py-6 text-center">
                          No tasks yet for this project.
                        </p>
                      ) : (
                        <div className="divide-y divide-ink/10">
                          {tasks.map((task) => (
                            <div
                              key={task.id}
                              className="py-3 flex items-center justify-between gap-3"
                            >
                              <label className="flex items-center gap-3 cursor-pointer flex-1">
                                <input
                                  type="checkbox"
                                  checked={task.status === 'completed'}
                                  onChange={() => void handleToggleTask(task)}
                                  className="w-4 h-4 accent-gold cursor-pointer"
                                />
                                <span
                                  className={`text-[14px] ${
                                    task.status === 'completed'
                                      ? 'line-through text-ink/40'
                                      : 'text-ink'
                                  }`}
                                >
                                  {task.title}
                                </span>
                              </label>
                              <button
                                type="button"
                                onClick={() => void handleDeleteTask(task.id)}
                                className="p-1.5 text-ink/40 hover:text-red-600 cursor-pointer"
                                aria-label="Delete task"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 3: Comments */}
                  {activeTab === 'comments' && (
                    <div className="bg-white border border-ink/10 rounded-2xl p-6">
                      <FigmaCommentWorkspace
                        assets={[]}
                        comments={comments}
                        currentUserId={user?.id}
                        canResolve
                        onAddComment={async (payload) => {
                          await collaborationApi.addProjectComment(project.id, payload);
                          const rows = await collaborationApi.listProjectComments(project.id);
                          setComments(rows);
                        }}
                        onResolveComment={async (commentId) => {
                          await collaborationApi.resolveComment(commentId);
                          const rows = await collaborationApi.listProjectComments(project.id);
                          setComments(rows);
                        }}
                        onReopenComment={async (commentId) => {
                          await collaborationApi.reopenComment(commentId);
                          const rows = await collaborationApi.listProjectComments(project.id);
                          setComments(rows);
                        }}
                      />
                    </div>
                  )}

                  {/* Tab 4: Calls */}
                  {activeTab === 'calls' && (
                    <div className="bg-white border border-ink/10 rounded-2xl p-6">
                      <ProjectCallPanel
                        calls={calls}
                        currentUserId={user?.id}
                        onRequestCall={async (payload) => {
                          await collaborationApi.requestProjectCall(project.id, payload);
                          const rows = await collaborationApi.listProjectCalls(project.id);
                          setCalls(rows);
                        }}
                        onRespondCall={async (callId, action, proposedAt) => {
                          await collaborationApi.respondToProjectCall(callId, {
                            action,
                            proposed_at: proposedAt,
                          });
                          const rows = await collaborationApi.listProjectCalls(project.id);
                          setCalls(rows);
                        }}
                      />
                    </div>
                  )}

                  {/* Tab 5: Individual Project Settings & Team Assignment */}
                  {activeTab === 'settings' && (
                    <form
                      onSubmit={handleSaveSettings}
                      className="bg-white border border-ink/10 rounded-2xl p-6 space-y-6"
                    >
                      <div>
                        <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-2 flex items-center gap-1.5">
                          <Lock size={13} className="text-gold-deep" /> Project Privacy
                        </label>
                        <Select
                          value={settings.privacy_level}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              privacy_level: e.target.value as SettingsDraft['privacy_level'],
                            }))
                          }
                          className="w-full max-w-md bg-canvas border border-ink/15 rounded-lg pl-3.5 pr-9 py-2.5 text-[14px] outline-none focus:border-gold"
                        >
                          <option value="Private">Private</option>
                          <option value="Team Only">Team Only</option>
                          <option value="Client & Team Only">Client & Team Only</option>
                          <option value="Password Protected">Password Protected</option>
                          <option value="Public">Public</option>
                        </Select>
                      </div>

                      <div className="space-y-3 border-t border-ink/10 pt-5">
                        <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium flex items-center gap-1.5">
                          <Shield size={13} className="text-gold-deep" /> Security & Delivery Controls
                        </div>
                        {(
                          [
                            ['disable_screenshots', 'Disable Screenshots & Screen Capture'],
                            ['enable_watermarks', 'Enable Watermarks Until Paid'],
                            ['allow_downloads', 'Allow High-Res Downloads'],
                            ['allow_sharing', 'Allow Client Gallery Sharing'],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="flex items-center justify-between max-w-lg py-1 cursor-pointer">
                            <span className="text-[14px] text-ink">{label}</span>
                            <input
                              type="checkbox"
                              checked={settings[key]}
                              onChange={(e) =>
                                setSettings((prev) => ({ ...prev, [key]: e.target.checked }))
                              }
                              className="w-4 h-4 accent-gold cursor-pointer"
                            />
                          </label>
                        ))}
                      </div>

                      <div className="space-y-3 border-t border-ink/10 pt-5">
                        <div className="flex items-center justify-between max-w-lg">
                          <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium flex items-center gap-1.5">
                            <Users size={13} className="text-gold-deep" /> Assign Team Members
                          </div>
                          <Link to="/team" className="text-[12px] text-gold-deep hover:underline">
                            Manage Team
                          </Link>
                        </div>

                        {teamMembers.length === 0 ? (
                          <p className="text-[13px] text-ink/50">
                            No studio team members added yet. Add members in Team Management to
                            assign them here.
                          </p>
                        ) : (
                          <div className="space-y-2 max-w-lg">
                            {teamMembers.map((member) => {
                              const checked = settings.assigned_team_member_ids.includes(member.id);
                              return (
                                <label
                                  key={member.id}
                                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-canvas border border-ink/10 cursor-pointer"
                                >
                                  <div>
                                    <div className="text-[14px] font-medium text-ink">
                                      {member.full_name}
                                    </div>
                                    <div className="text-[12px] text-ink/55">
                                      {member.email} • {member.role}
                                    </div>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = e.target.checked
                                        ? [...settings.assigned_team_member_ids, member.id]
                                        : settings.assigned_team_member_ids.filter(
                                            (mid) => mid !== member.id,
                                          );
                                      setSettings((prev) => ({
                                        ...prev,
                                        assigned_team_member_ids: next,
                                      }));
                                    }}
                                    className="w-4 h-4 accent-gold cursor-pointer"
                                  />
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end pt-2">
                        <button
                          type="submit"
                          disabled={savingSettings}
                          className="px-5 py-2.5 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-60 flex items-center gap-2 cursor-pointer"
                        >
                          <Calendar size={14} />
                          <span>{savingSettings ? 'Saving…' : 'Save Project Settings'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </main>
        </>
      )}
    </PortalShell>
  );
}
