import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CloudSun,
  Copy,
  Folder,
  Globe,
  LayoutGrid,
  List,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Plus,
  Search,
  Settings2,
  Share2,
  Shield,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  creatorProjectsApi,
  type CreatorCustomerOption,
  type Project,
  type ProjectLogisticsDto,
  type ProjectStage,
} from '@cabmora/api-client';
import { Modal, Select } from '@cabmora/ui';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { formatLiveCountdown } from '@/shared/collaboration/studioWorkspaceStore';

const STAGE_LABEL: Record<ProjectStage, string> = {
  draft: 'Draft',
  booked: 'Booked',
  shooting: 'Shooting',
  editing: 'Editing',
  in_review: 'In Review',
  delivered: 'Delivered',
  closed: 'Closed',
};

const STAGE_PILL: Record<ProjectStage, string> = {
  draft: 'bg-ink/5 text-ink/70 border-ink/15',
  booked: 'bg-sky-50 text-sky-800 border-sky-200',
  shooting: 'bg-violet-50 text-violet-800 border-violet-200',
  editing: 'bg-amber-50 text-amber-800 border-amber-200',
  in_review: 'bg-gold/15 text-ink border-gold/40',
  delivered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  closed: 'bg-ink/10 text-ink/60 border-ink/20',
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

const KANBAN_GROUPS: { key: string; title: string; stages: ProjectStage[] }[] = [
  { key: 'booked', title: 'Draft & Booked', stages: ['draft', 'booked'] },
  { key: 'production', title: 'Shooting & Editing', stages: ['shooting', 'editing'] },
  { key: 'review', title: 'In Review', stages: ['in_review'] },
  { key: 'done', title: 'Delivered & Closed', stages: ['delivered', 'closed'] },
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

function formatDate(iso: string | null) {
  if (!iso) return 'TBD';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatMoney(minor: number | null, currency: string) {
  if (minor == null) return 'Quote pending';
  const symbol = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
  return `${symbol}${(minor / 100).toLocaleString('en-GB', { maximumFractionDigits: 0 })}`;
}

export default function ProjectsPage() {
  const navigate = useNavigate();

  const [projects, setProjects] = useState<Project[]>([]);
  const [logisticsByProject, setLogisticsByProject] = useState<
    Record<string, ProjectLogisticsDto>
  >({});
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | ProjectStage>('all');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');

  // Create Project modal (3-mode client picker matching Admin Console)
  type ClientMode = 'existing' | 'new' | 'none';
  const [createOpen, setCreateOpen] = useState(false);
  const [clientMode, setClientMode] = useState<ClientMode>('existing');
  const [customers, setCustomers] = useState<CreatorCustomerOption[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [clientSearchLoading, setClientSearchLoading] = useState(false);
  const [clientSearchQueried, setClientSearchQueried] = useState(false);
  const [pickedClient, setPickedClient] = useState<CreatorCustomerOption | null>(null);
  const [newClientFirstName, setNewClientFirstName] = useState('');
  const [newClientLastName, setNewClientLastName] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [createModalError, setCreateModalError] = useState<string | null>(null);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [createdInviteEmail, setCreatedInviteEmail] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newEventType, setNewEventType] = useState('Wedding');
  const [newStage, setNewStage] = useState<ProjectStage>('booked');
  const [newLocation, setNewLocation] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Per-project Settings & Team Assignment modal
  const [teamMembers, setTeamMembers] = useState<
    { id: string; full_name: string; email: string; role: string; status: string }[]
  >([]);
  const [settingsByProject, setSettingsByProject] = useState<Record<string, SettingsDraft>>({});
  const [settingsTarget, setSettingsTarget] = useState<Project | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft>(EMPTY_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadAll = useCallback(async () => {
    try {
      const [page, allSettings, team] = await Promise.all([
        creatorProjectsApi.listProjects({
          limit: 100,
          offset: 0,
          stage: stageFilter === 'all' ? undefined : stageFilter,
          q: debouncedQuery || undefined,
        }),
        collaborationApi.listAllProjectSettings().catch(() => []),
        collaborationApi.listCreatorTeamMembers().catch(() => []),
      ]);
      setProjects(page.items);
      const map: Record<string, SettingsDraft> = {};
      for (const s of allSettings) {
        map[s.project_id] = {
          privacy_level: s.privacy_level,
          access_password: s.access_password,
          expiration_date: s.expiration_date,
          disable_screenshots: s.disable_screenshots,
          enable_watermarks: s.enable_watermarks,
          allow_downloads: s.allow_downloads,
          download_quality: s.download_quality,
          pin_protected: s.pin_protected,
          pin_code: s.pin_code,
          allow_commenting: s.allow_commenting,
          allow_proofing_notes: s.allow_proofing_notes,
          require_client_auth: s.require_client_auth,
          allow_sharing: s.allow_sharing,
          allow_guest_reshare: s.allow_guest_reshare,
          show_social_share: s.show_social_share,
          assigned_team_member_ids: s.assigned_team_member_ids,
        };
      }
      setSettingsByProject(map);
      setTeamMembers(team);
      const logPairs = await Promise.all(
        page.items.map(async (p) => {
          const dto = await collaborationApi.getProjectLogistics(p.id).catch(() => null);
          return [p.id, dto] as const;
        }),
      );
      const logMap: Record<string, ProjectLogisticsDto> = {};
      for (const [pid, dto] of logPairs) {
        if (dto) logMap[pid] = dto;
      }
      setLogisticsByProject(logMap);
      setTick(0);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load projects from the database.');
    } finally {
      setLoading(false);
    }
  }, [stageFilter, debouncedQuery]);

  useEffect(() => {
    void loadAll();
    const interval = window.setInterval(() => {
      void loadAll();
    }, 10000);
    const sec = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      window.clearInterval(interval);
      window.clearInterval(sec);
    };
  }, [loadAll]);

  const resetCreateModal = () => {
    setClientMode('existing');
    setClientSearch('');
    setPickedClient(null);
    setClientSearchQueried(false);
    setNewClientFirstName('');
    setNewClientLastName('');
    setNewClientEmail('');
    setNewClientPhone('');
    setCreateModalError(null);
    setCreatedInviteUrl(null);
    setCreatedInviteEmail(null);
    setCopiedInvite(false);
    setNewTitle('');
    setNewEventType('Wedding');
    setNewStage('booked');
    setNewLocation('');
    setNewEventDate('');
    setNewDeadline('');
    setNewPrice('');
    setNewDescription('');
  };

  const openCreateModal = async () => {
    resetCreateModal();
    setCreateOpen(true);
    try {
      const list = await creatorProjectsApi.listCustomers();
      setCustomers(list);
    } catch {
      setCustomers([]);
    }
  };

  // Debounced live search when in "Existing client" mode
  useEffect(() => {
    if (!createOpen || clientMode !== 'existing') return;
    const q = clientSearch.trim();
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setClientSearchLoading(true);
      creatorProjectsApi
        .listCustomers(q || undefined)
        .then((list) => {
          if (cancelled) return;
          setCustomers(list);
          setClientSearchQueried(q.length >= 2);
          // Auto-prefill inline email/name prompt if searched client is not in database
          if (q.length >= 2 && list.length === 0) {
            if (q.includes('@')) {
              setNewClientEmail((prev) => prev || q);
            } else {
              const parts = q.split(/\s+/).filter(Boolean);
              if (parts.length >= 1) setNewClientFirstName((prev) => prev || parts[0]!);
              if (parts.length >= 2) setNewClientLastName((prev) => prev || parts.slice(1).join(' '));
            }
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCustomers([]);
            setClientSearchQueried(q.length >= 2);
          }
        })
        .finally(() => {
          if (!cancelled) setClientSearchLoading(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [createOpen, clientMode, clientSearch]);

  const existingNotFound =
    clientMode === 'existing' &&
    !pickedClient &&
    clientSearch.trim().length >= 2 &&
    !clientSearchLoading &&
    clientSearchQueried &&
    customers.length === 0;

  const handleCreateProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreateModalError(null);

    const needsNewClientAccount = clientMode === 'new' || existingNotFound;
    if (clientMode === 'existing' && !pickedClient && !existingNotFound) {
      setCreateModalError(
        'Select an existing client, search by name/email, or choose "Create their account" / "Decide later".',
      );
      return;
    }
    if (needsNewClientAccount) {
      if (!newClientEmail.trim() || !newClientEmail.includes('@')) {
        setCreateModalError('Please enter a valid email address for the client.');
        return;
      }
      if (!newClientFirstName.trim() || !newClientLastName.trim()) {
        setCreateModalError('Please enter the client’s first name and last name.');
        return;
      }
    }

    setCreating(true);
    setError(null);
    try {
      let customerId: string | null = null;
      let inviteUrl: string | null = null;
      let invitedEmail: string | null = null;

      if (clientMode === 'existing' && pickedClient) {
        customerId = pickedClient.id;
      } else if (needsNewClientAccount) {
        const provisioned = await creatorProjectsApi.createCustomer({
          first_name: newClientFirstName.trim(),
          last_name: newClientLastName.trim(),
          email: newClientEmail.trim(),
          phone: newClientPhone.trim() || undefined,
        });
        customerId = provisioned.id;
        if (provisioned.invite_url) {
          inviteUrl = provisioned.invite_url;
          invitedEmail = provisioned.email;
        }
      }

      const created = await creatorProjectsApi.createProject({
        title: newTitle.trim(),
        event_type: newEventType.trim() || 'General',
        customer_id: customerId,
        stage: newStage,
        location: newLocation.trim() || undefined,
        event_date: newEventDate || null,
        deadline: newDeadline || null,
        price_minor: newPrice ? Math.round(Number(newPrice) * 100) : null,
        description: newDescription.trim() || undefined,
      });
      setProjects((prev) => [created, ...prev]);

      if (inviteUrl) {
        setCreatedInviteUrl(inviteUrl);
        setCreatedInviteEmail(invitedEmail);
        showToast(`Project "${created.title}" created & client invited via email.`);
      } else {
        setCreateOpen(false);
        resetCreateModal();
        showToast(`Project "${created.title}" created and synced to database.`);
      }
    } catch (err) {
      setCreateModalError(err instanceof ApiError ? err.message : 'Could not create project.');
    } finally {
      setCreating(false);
    }
  };

  const handleStageChange = async (projectId: string, nextStage: ProjectStage) => {
    try {
      const updated = await creatorProjectsApi.changeProjectStage(projectId, nextStage);
      setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
      showToast(`Moved to ${STAGE_LABEL[nextStage]}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not move stage.');
    }
  };

  const openSettings = (project: Project) => {
    const saved = settingsByProject[project.id];
    setSettingsTarget(project);
    setSettingsDraft(
      saved ?? {
        ...EMPTY_SETTINGS,
        enable_watermarks: project.watermark_policy !== 'never',
        allow_downloads: project.allow_downloads,
        allow_sharing: project.allow_client_sharing,
      },
    );
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settingsTarget) return;
    setSavingSettings(true);
    try {
      await Promise.all([
        collaborationApi.updateProjectSettings(settingsTarget.id, settingsDraft),
        creatorProjectsApi.updateProject(settingsTarget.id, {
          watermark_policy: settingsDraft.enable_watermarks ? 'until_paid' : 'never',
          allow_downloads: settingsDraft.allow_downloads,
          allow_client_sharing: settingsDraft.allow_sharing,
        }),
      ]);
      setSettingsByProject((prev) => ({ ...prev, [settingsTarget.id]: settingsDraft }));
      setSettingsTarget(null);
      void loadAll();
      showToast('Project settings & team assignments saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleShareToCommunity = async (project: Project) => {
    try {
      await collaborationApi.shareCompletedJobToCommunity({
        project_id: project.id,
        project_title: project.title,
        project_type: project.event_type || 'Editorial',
        client_name: project.customer_name || 'Studio Client',
        location: project.location || 'Studio Location',
        deliverables_summary: `${project.summary?.photos ?? 0} Photos • ${STAGE_LABEL[project.stage]}`,
        caption: project.description || `Completed ${project.title} (${project.event_type}).`,
        media_urls: [],
      });
      showToast(`Shared "${project.title}" to the Community showcase.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not share to community.');
    }
  };

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Projects"
            subtitle="Live studio projects synced in real time across Customer, Creator, and Admin."
            icon={Folder}
            onToggleSidebar={toggleSidebar}
          >
            <button
              type="button"
              onClick={() => void openCreateModal()}
              className="px-4 py-2 rounded-lg bg-ink text-canvas text-[12px] uppercase tracking-[0.12em] font-semibold hover:bg-gold hover:text-ink transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} />
              <span>New Project</span>
            </button>
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1360px] mx-auto space-y-6">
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

              {/* Search, Stage Filter, View Toggle */}
              <div className="bg-white border border-ink/10 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40"
                  />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search projects by title, location, or event..."
                    className="w-full bg-canvas border border-ink/15 pl-10 pr-4 py-2.5 text-[14px] rounded-lg outline-none focus:border-gold"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Select
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value as 'all' | ProjectStage)}
                    className="bg-canvas border border-ink/15 pl-3.5 pr-9 py-2 text-[13.5px] rounded-lg outline-none focus:border-gold"
                  >
                    <option value="all">All Stages ({projects.length})</option>
                    {ALL_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {STAGE_LABEL[st]}
                      </option>
                    ))}
                  </Select>

                  <div className="inline-flex rounded-lg border border-ink/15 bg-canvas p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer ${
                        viewMode === 'list' ? 'bg-ink text-canvas' : 'text-ink/60 hover:text-ink'
                      }`}
                    >
                      <List size={14} /> List
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('kanban')}
                      className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer ${
                        viewMode === 'kanban' ? 'bg-ink text-canvas' : 'text-ink/60 hover:text-ink'
                      }`}
                    >
                      <LayoutGrid size={14} /> Board
                    </button>
                  </div>
                </div>
              </div>

              {/* Empty / Loading / Data */}
              {loading ? (
                <div className="bg-white border border-ink/10 rounded-xl p-12 text-center text-ink/50 text-[14.5px]">
                  Loading live projects from database…
                </div>
              ) : projects.length === 0 ? (
                <div className="bg-white border border-ink/10 rounded-xl p-12 text-center space-y-4">
                  <Folder size={36} className="mx-auto text-ink/25" strokeWidth={1.3} />
                  <h3 className="font-serif text-[22px] text-ink">No projects yet</h3>
                  <p className="text-[14px] text-ink/55 max-w-md mx-auto">
                    Create a new project directly or convert an incoming client enquiry from{' '}
                    <Link to="/bookings" className="text-gold-deep underline">
                      Client Bookings
                    </Link>
                    . Every project immediately syncs to the Client Portal and Admin Console.
                  </p>
                  <button
                    type="button"
                    onClick={() => void openCreateModal()}
                    className="px-5 py-2.5 rounded-lg bg-ink text-canvas text-[12px] uppercase tracking-[0.14em] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
                  >
                    Create First Project
                  </button>
                </div>
              ) : viewMode === 'list' ? (
                <div className="bg-white border border-ink/10 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-ink/10 text-[11.5px] uppercase tracking-[0.14em] text-ink/50 bg-canvas/50">
                          <th className="py-3.5 px-5 font-medium">Project</th>
                          <th className="py-3.5 px-4 font-medium">Client</th>
                          <th className="py-3.5 px-4 font-medium">Weather &amp; Distance</th>
                          <th className="py-3.5 px-4 font-medium">Timeline Deadline</th>
                          <th className="py-3.5 px-4 font-medium">Stage</th>
                          <th className="py-3.5 px-4 font-medium">Value</th>
                          <th className="py-3.5 px-5 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink/10 text-[14px]">
                        {projects.map((p) => {
                          const assignedCount =
                            settingsByProject[p.id]?.assigned_team_member_ids.length ?? 0;
                          return (
                            <tr
                              key={p.id}
                              onClick={() => navigate(`/projects/${p.id}`)}
                              className="hover:bg-canvas/60 transition-colors cursor-pointer"
                            >
                              <td className="py-4 px-5">
                                <div className="font-medium text-ink">{p.title}</div>
                                <div className="text-[12px] text-ink/50 flex items-center gap-2 mt-0.5">
                                  <span>{p.event_type}</span>
                                  {p.location && (
                                    <span className="inline-flex items-center gap-1">
                                      • <MapPin size={11} /> {p.location}
                                    </span>
                                  )}
                                  {assignedCount > 0 && (
                                    <span className="inline-flex items-center gap-1 text-gold-deep">
                                      • <Users size={11} /> {assignedCount} assigned
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-4 px-4 text-ink/75">
                                {p.customer_name ?? (
                                  <span className="text-ink/40 italic">Unassigned</span>
                                )}
                              </td>
                              <td className="py-4 px-4 text-[12.5px] text-ink/70">
                                {(() => {
                                  const log = logisticsByProject[p.id];
                                  if (!log || !log.weather) {
                                    return <span className="text-ink/40">Add location</span>;
                                  }
                                  return (
                                    <div className="space-y-0.5">
                                      <div className="inline-flex items-center gap-1.5 font-medium text-ink">
                                        <CloudSun size={13} className="text-gold-deep" />
                                        <span>
                                          {log.weather.temp_c}°C {log.weather.condition}
                                        </span>
                                      </div>
                                      <div className="text-[11.5px] text-ink/55 flex items-center gap-1">
                                        <Navigation size={11} className="text-gold-deep" />
                                        <span>
                                          {log.venue_distance_km} km ({log.venue_travel_time})
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="py-4 px-4 text-[12.5px] tabular-nums">
                                {(() => {
                                  const log = logisticsByProject[p.id];
                                  if (log && log.hours_remaining != null) {
                                    const cd = formatLiveCountdown(
                                      Math.max(0, log.hours_remaining),
                                      tick,
                                    );
                                    const urgent = log.deadline_level === 'critical';
                                    return (
                                      <div className="space-y-0.5">
                                        <div
                                          className={`font-mono text-[12px] font-semibold inline-flex items-center gap-1 ${
                                            urgent ? 'text-rose-700' : 'text-ink'
                                          }`}
                                        >
                                          <Clock size={12} className="text-gold-deep" />
                                          <span>
                                            {log.hours_remaining <= 0 ? 'OVERDUE' : cd.label}
                                          </span>
                                        </div>
                                        <div className="text-[11px] text-ink/50">
                                          {formatDate(p.deadline || p.event_date)}
                                        </div>
                                      </div>
                                    );
                                  }
                                  return (
                                    <span className="inline-flex items-center gap-1.5 text-ink/55">
                                      <Calendar size={13} className="text-gold-deep" />
                                      {formatDate(p.event_date)}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td
                                className="py-4 px-4"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Select
                                  value={p.stage}
                                  onChange={(e) =>
                                    void handleStageChange(p.id, e.target.value as ProjectStage)
                                  }
                                  chevronInset="sm"
                                  className={`text-[12px] font-medium border rounded-full pl-3 pr-7 py-1 outline-none ${STAGE_PILL[p.stage]}`}
                                >
                                  {ALL_STAGES.map((st) => (
                                    <option key={st} value={st}>
                                      {STAGE_LABEL[st]}
                                    </option>
                                  ))}
                                </Select>
                              </td>
                              <td className="py-4 px-4 font-medium tabular-nums text-ink">
                                {formatMoney(p.price_minor, p.currency)}
                              </td>
                              <td
                                className="py-4 px-5 text-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-2">
                                  <Link
                                    to={`/messages?project=${p.id}`}
                                    title="Message client"
                                    className="p-2 rounded-lg border border-ink/15 text-ink/70 hover:border-gold hover:text-gold-deep transition-colors"
                                  >
                                    <MessageSquare size={14} />
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => openSettings(p)}
                                    title="Project settings & team assignment"
                                    className="p-2 rounded-lg border border-ink/15 text-ink/70 hover:border-gold hover:text-gold-deep transition-colors cursor-pointer"
                                  >
                                    <Settings2 size={14} />
                                  </button>
                                  {(p.stage === 'delivered' || p.stage === 'closed') && (
                                    <button
                                      type="button"
                                      onClick={() => void handleShareToCommunity(p)}
                                      title="Share completed job to Community"
                                      className="p-2 rounded-lg border border-gold/40 bg-gold/10 text-ink hover:bg-gold transition-colors cursor-pointer"
                                    >
                                      <Share2 size={14} />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                  {KANBAN_GROUPS.map((col) => {
                    const colProjects = projects.filter((p) => col.stages.includes(p.stage));
                    return (
                      <div
                        key={col.key}
                        className="bg-white border border-ink/10 rounded-xl p-4 flex flex-col gap-3"
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-ink/10">
                          <h3 className="font-serif text-[16px] text-ink">{col.title}</h3>
                          <span className="text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-canvas border border-ink/10 text-ink/65">
                            {colProjects.length}
                          </span>
                        </div>

                        {colProjects.length === 0 ? (
                          <p className="text-[12.5px] text-ink/40 py-6 text-center">No projects</p>
                        ) : (
                          colProjects.map((p) => (
                            <div
                              key={p.id}
                              onClick={() => navigate(`/projects/${p.id}`)}
                              className="p-4 rounded-xl bg-canvas/60 border border-ink/10 hover:border-gold transition-colors cursor-pointer space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span
                                  className={`text-[10.5px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full border ${STAGE_PILL[p.stage]}`}
                                >
                                  {STAGE_LABEL[p.stage]}
                                </span>
                                <span className="text-[12px] font-semibold text-ink tabular-nums">
                                  {formatMoney(p.price_minor, p.currency)}
                                </span>
                              </div>
                              <div>
                                <div className="font-medium text-[14.5px] text-ink">{p.title}</div>
                                <div className="text-[12px] text-ink/55">
                                  {p.customer_name ?? 'Unassigned Client'} • {p.event_type}
                                </div>
                              </div>
                              {(() => {
                                const log = logisticsByProject[p.id];
                                if (!log) return null;
                                const cd =
                                  log.hours_remaining != null
                                    ? formatLiveCountdown(Math.max(0, log.hours_remaining), tick)
                                    : null;
                                return (
                                  <div className="text-[11.5px] bg-white border border-ink/10 rounded-lg p-2.5 space-y-1">
                                    {log.weather && (
                                      <div className="flex items-center justify-between gap-2 text-ink/80">
                                        <span className="inline-flex items-center gap-1">
                                          <CloudSun size={12} className="text-gold-deep" />
                                          {log.weather.temp_c}°C {log.weather.condition}
                                        </span>
                                        <span className="text-ink/55">
                                          {log.venue_distance_km} km
                                        </span>
                                      </div>
                                    )}
                                    {cd && (
                                      <div
                                        className={`font-mono text-[11px] font-semibold flex items-center gap-1 ${
                                          log.deadline_level === 'critical'
                                            ? 'text-rose-700'
                                            : 'text-gold-deep'
                                        }`}
                                      >
                                        <Clock size={11} />
                                        <span>
                                          {log.hours_remaining != null && log.hours_remaining <= 0
                                            ? 'OVERDUE'
                                            : `${cd.label} left`}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                              <div className="flex items-center justify-between pt-2 border-t border-ink/10 text-[11.5px] text-ink/55">
                                <span>{formatDate(p.event_date)}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openSettings(p);
                                  }}
                                  className="text-gold-deep hover:underline font-medium cursor-pointer"
                                >
                                  Settings
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>

          {/* Create Project Modal — 3-Mode Client Picker (Existing / Create Account / Decide Later) */}
          <Modal
            open={createOpen}
            onOpenChange={(next) => {
              setCreateOpen(next);
              if (!next) resetCreateModal();
            }}
            title="New project"
            description="Book a project and, if you like, set up the client's account at the same time."
            size="lg"
          >
            {createdInviteUrl ? (
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
                  <div className="flex items-center gap-2 text-[14.5px] font-bold text-emerald-800">
                    <Mail size={16} />
                    <span>Project created &amp; client invite sent</span>
                  </div>
                  <p className="text-[13px] text-emerald-800/80 leading-relaxed">
                    We emailed an invite link to{' '}
                    <strong className="text-emerald-900">{createdInviteEmail}</strong> so they can
                    set their password and open their client portal. You can also copy the one-time
                    link below:
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={createdInviteUrl}
                    className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 font-mono text-[12.5px] text-ink outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(createdInviteUrl);
                      setCopiedInvite(true);
                    }}
                    className="px-3.5 py-2.5 rounded-lg border border-ink/15 text-ink/75 hover:border-gold hover:text-ink cursor-pointer shrink-0 inline-flex items-center gap-1.5 text-[12.5px] font-semibold"
                    aria-label="Copy invite link"
                  >
                    {copiedInvite ? <Check size={15} /> : <Copy size={15} />}
                    <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(false);
                    resetCreateModal();
                  }}
                  className="w-full bg-ink text-canvas px-5 py-2.5 rounded-full text-[13px] font-bold tracking-[0.06em] uppercase hover:bg-gold hover:text-ink transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateProject} className="space-y-5">
                {createModalError && (
                  <div
                    role="alert"
                    className="bg-red-50 border border-red-200 text-red-800 px-4 py-2.5 rounded-xl text-[13.5px] font-medium"
                  >
                    {createModalError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold mb-1.5">
                      Project Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g. Amara & Tunde Wedding Film"
                      className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold mb-1.5">
                      Event Type *
                    </label>
                    <input
                      type="text"
                      required
                      list="creator-event-types"
                      value={newEventType}
                      onChange={(e) => setNewEventType(e.target.value)}
                      placeholder="Wedding"
                      autoComplete="off"
                      className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                    />
                    <datalist id="creator-event-types">
                      <option value="Wedding" />
                      <option value="Corporate Event" />
                      <option value="Editorial / Commercial" />
                      <option value="Portrait Session" />
                      <option value="Music Video / Film" />
                      <option value="Birthday / Private Event" />
                    </datalist>
                    <p className="text-[11.5px] text-ink/45 mt-1">
                      Pick one that exists, or type a new one to create it.
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold mb-1.5">
                      Initial Stage
                    </label>
                    <Select
                      value={newStage}
                      onChange={(e) => setNewStage(e.target.value as ProjectStage)}
                      className="w-full bg-canvas border border-ink/15 rounded-lg pl-3.5 pr-9 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                    >
                      {ALL_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {STAGE_LABEL[st]}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold mb-1.5">
                      Event Date
                    </label>
                    <input
                      type="date"
                      value={newEventDate}
                      onChange={(e) => setNewEventDate(e.target.value)}
                      className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold mb-1.5">
                      Delivery Deadline
                    </label>
                    <input
                      type="date"
                      value={newDeadline}
                      onChange={(e) => setNewDeadline(e.target.value)}
                      className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold mb-1.5">
                      Location
                    </label>
                    <input
                      type="text"
                      value={newLocation}
                      onChange={(e) => setNewLocation(e.target.value)}
                      placeholder="London, Manchester, Lake Como..."
                      className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold mb-1.5">
                      Agreed Price (£)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      placeholder="2500"
                      className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                    />
                  </div>
                </div>

                {/* CLIENT SECTION — Existing client / Create their account / Decide later */}
                <fieldset className="border-t border-ink/10 pt-4 space-y-3">
                  <legend className="text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold pr-2">
                    Client
                  </legend>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'existing',
                          label: 'Existing client',
                          icon: Users,
                          hint: 'They already have an account.',
                        },
                        {
                          id: 'new',
                          label: 'Create their account',
                          icon: UserPlus,
                          hint: 'We email them a link to set a password — they never have to sign up.',
                        },
                        {
                          id: 'none',
                          label: 'Decide later',
                          icon: UserX,
                          hint: 'Assign a client once you know them.',
                        },
                      ] as const
                    ).map(({ id, label: modeLabel, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setClientMode(id);
                          setCreateModalError(null);
                        }}
                        aria-pressed={clientMode === id}
                        className={`px-3 py-2.5 rounded-xl border text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          clientMode === id
                            ? 'bg-ink text-canvas border-ink shadow-xs'
                            : 'bg-canvas text-ink/75 border-ink/15 hover:border-gold/60'
                        }`}
                      >
                        <Icon size={14} />
                        <span>{modeLabel}</span>
                      </button>
                    ))}
                  </div>

                  <p className="text-[12.5px] text-ink/60">
                    {clientMode === 'existing'
                      ? 'They already have an account. Search by name or enter their email address.'
                      : clientMode === 'new'
                        ? 'We email them a link to set a password — they never have to sign up.'
                        : 'Assign a client once you know them.'}
                  </p>

                  {clientMode === 'existing' && (
                    <div className="space-y-3">
                      <div className="relative">
                        <Search
                          size={15}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40"
                        />
                        <input
                          type="text"
                          value={pickedClient ? `${pickedClient.full_name} (${pickedClient.email})` : clientSearch}
                          onChange={(e) => {
                            setPickedClient(null);
                            setClientSearch(e.target.value);
                            setClientSearchQueried(false);
                          }}
                          placeholder="Search clients by name or email..."
                          aria-label="Search clients"
                          className="w-full bg-canvas border border-ink/15 rounded-lg pl-9 pr-9 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                        />
                        {(pickedClient || clientSearch) && (
                          <button
                            type="button"
                            onClick={() => {
                              setPickedClient(null);
                              setClientSearch('');
                              setClientSearchQueried(false);
                            }}
                            aria-label="Clear client search"
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink/45 hover:text-ink cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>

                      {pickedClient && (
                        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px]">
                          <div className="min-w-0">
                            <span className="font-bold">{pickedClient.full_name}</span>{' '}
                            <span className="opacity-80">({pickedClient.email})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPickedClient(null)}
                            className="text-[12px] font-semibold underline cursor-pointer shrink-0"
                          >
                            Change
                          </button>
                        </div>
                      )}

                      {!pickedClient && customers.length > 0 && (
                        <ul className="border border-ink/15 rounded-xl divide-y divide-ink/10 max-h-44 overflow-y-auto bg-white">
                          {customers.map((c) => (
                            <li key={c.id}>
                              <button
                                type="button"
                                onClick={() => setPickedClient(c)}
                                className="w-full text-left px-3.5 py-2.5 hover:bg-canvas transition-colors cursor-pointer"
                              >
                                <span className="text-[13.5px] font-semibold text-ink block">
                                  {c.full_name}
                                </span>
                                <span className="text-[12px] text-ink/55">{c.email}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Client not in database → Request email & details right here */}
                      {existingNotFound && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-3">
                          <div className="space-y-0.5">
                            <div className="text-[13px] font-bold text-amber-900 flex items-center gap-1.5">
                              <Mail size={14} />
                              <span>No existing client found in database</span>
                            </div>
                            <p className="text-[12px] text-amber-900/80">
                              &ldquo;{clientSearch.trim()}&rdquo; isn&rsquo;t registered yet. Enter
                              their name &amp; email address below to create their client account
                              and email them an invite link automatically:
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] uppercase tracking-[0.12em] text-amber-900/80 font-bold mb-1">
                                First Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={newClientFirstName}
                                onChange={(e) => setNewClientFirstName(e.target.value)}
                                placeholder="e.g. Amara"
                                className="w-full bg-white border border-ink/15 rounded-lg px-3 py-2 text-[13.5px] text-ink outline-none focus:border-gold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] uppercase tracking-[0.12em] text-amber-900/80 font-bold mb-1">
                                Last Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={newClientLastName}
                                onChange={(e) => setNewClientLastName(e.target.value)}
                                placeholder="e.g. Okafor"
                                className="w-full bg-white border border-ink/15 rounded-lg px-3 py-2 text-[13.5px] text-ink outline-none focus:border-gold"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] uppercase tracking-[0.12em] text-amber-900/80 font-bold mb-1">
                                Client Email Address *
                              </label>
                              <input
                                type="email"
                                required
                                value={newClientEmail}
                                onChange={(e) => setNewClientEmail(e.target.value)}
                                placeholder="client@example.com"
                                className="w-full bg-white border border-ink/15 rounded-lg px-3 py-2 text-[13.5px] text-ink outline-none focus:border-gold"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {clientMode === 'new' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                      <div>
                        <label className="block text-[11.5px] uppercase tracking-[0.12em] text-ink/60 font-bold mb-1">
                          First Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={newClientFirstName}
                          onChange={(e) => setNewClientFirstName(e.target.value)}
                          placeholder="e.g. Amara"
                          className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] uppercase tracking-[0.12em] text-ink/60 font-bold mb-1">
                          Last Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={newClientLastName}
                          onChange={(e) => setNewClientLastName(e.target.value)}
                          placeholder="e.g. Okafor"
                          className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] uppercase tracking-[0.12em] text-ink/60 font-bold mb-1">
                          Client Email Address *
                        </label>
                        <input
                          type="email"
                          required
                          value={newClientEmail}
                          onChange={(e) => setNewClientEmail(e.target.value)}
                          placeholder="client@example.com"
                          className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11.5px] uppercase tracking-[0.12em] text-ink/60 font-bold mb-1">
                          Phone (optional)
                        </label>
                        <input
                          type="tel"
                          value={newClientPhone}
                          onChange={(e) => setNewClientPhone(e.target.value)}
                          placeholder="+44 7..."
                          className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                        />
                      </div>
                    </div>
                  )}
                </fieldset>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-bold mb-1.5">
                    Brief / Notes
                  </label>
                  <textarea
                    rows={3}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Deliverables, schedule, special requests..."
                    className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] text-ink outline-none focus:border-gold"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateOpen(false);
                      resetCreateModal();
                    }}
                    className="px-4 py-2.5 rounded-full border border-ink/15 text-[13px] font-semibold text-ink/70 hover:bg-canvas cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="px-6 py-2.5 rounded-full bg-ink text-canvas text-[13px] font-bold tracking-[0.06em] uppercase hover:bg-gold hover:text-ink transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {creating
                      ? 'Creating…'
                      : clientMode === 'new' || existingNotFound
                        ? 'Create Project & Invite Client'
                        : 'Create Project'}
                  </button>
                </div>
              </form>
            )}
          </Modal>

          {/* Per-Project Settings & Team Assignment Modal */}
          {settingsTarget && (
            <Modal
              open
              onOpenChange={(next) => {
                if (!next) setSettingsTarget(null);
              }}
              title={`Project Settings — ${settingsTarget.title}`}
              description="Configure privacy, screenshot protection, watermarks, and team access for this individual project."
              size="md"
            >
              <form onSubmit={handleSaveSettings} className="space-y-5">
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-2 flex items-center gap-1.5">
                    <Lock size={13} className="text-gold-deep" /> Privacy Level
                  </label>
                  <Select
                    value={settingsDraft.privacy_level}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        privacy_level: e.target.value as SettingsDraft['privacy_level'],
                      }))
                    }
                    className="w-full bg-white border border-ink/15 rounded-lg pl-3.5 pr-9 py-2.5 text-[14px] outline-none focus:border-gold"
                  >
                    <option value="Private">Private</option>
                    <option value="Team Only">Team Only</option>
                    <option value="Client & Team Only">Client & Team Only</option>
                    <option value="Password Protected">Password Protected</option>
                    <option value="Public">Public</option>
                  </Select>
                </div>

                <div className="space-y-2.5 bg-white border border-ink/10 rounded-xl p-4">
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium flex items-center gap-1.5 mb-2">
                    <Shield size={13} className="text-gold-deep" /> Media & Security Controls
                  </div>
                  {(
                    [
                      ['disable_screenshots', 'Disable Screenshots & Screen Capture'],
                      ['enable_watermarks', 'Enable Watermarks Until Paid'],
                      ['allow_downloads', 'Allow High-Res Downloads'],
                      ['allow_sharing', 'Allow Client Gallery Sharing'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-[13.5px] text-ink">{label}</span>
                      <input
                        type="checkbox"
                        checked={settingsDraft[key]}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="w-4 h-4 accent-gold cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                <div className="space-y-2.5 bg-white border border-ink/10 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium flex items-center gap-1.5">
                      <Users size={13} className="text-gold-deep" /> Assign Team Members
                    </div>
                    <Link to="/team" className="text-[11.5px] text-gold-deep hover:underline">
                      Manage Team
                    </Link>
                  </div>

                  {teamMembers.length === 0 ? (
                    <p className="text-[12.5px] text-ink/50 py-2">
                      No team members added yet. Invite team members under Team Management first.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {teamMembers.map((member) => {
                        const checked = settingsDraft.assigned_team_member_ids.includes(member.id);
                        return (
                          <label
                            key={member.id}
                            className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg hover:bg-canvas cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-medium text-ink truncate">
                                {member.full_name}
                              </div>
                              <div className="text-[11.5px] text-ink/50 truncate">
                                {member.email} • {member.role}
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...settingsDraft.assigned_team_member_ids, member.id]
                                  : settingsDraft.assigned_team_member_ids.filter(
                                      (id) => id !== member.id,
                                    );
                                setSettingsDraft((prev) => ({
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

                <div className="flex justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSettingsTarget(null)}
                    className="px-4 py-2 rounded-lg border border-ink/15 text-[13px] text-ink/70 hover:bg-white cursor-pointer flex items-center gap-1"
                  >
                    <X size={14} /> Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-5 py-2 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
                  >
                    <Globe size={14} />
                    <span>{savingSettings ? 'Saving…' : 'Save Project Settings'}</span>
                  </button>
                </div>
              </form>
            </Modal>
          )}
        </>
      )}
    </PortalShell>
  );
}
