import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  CloudSun,
  Copy,
  CreditCard,
  ExternalLink,
  Folder,
  Images,
  Link2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Save,
  Settings2,
  Shield,
  UserPlus,
  Users,
  Video,
  Wind,
} from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  creatorBillingApi,
  creatorProjectsApi,
  type DistanceCalculateResponseDto,
  type ProjectCallDto,
  type ProjectCommentDto,
  type ProjectDetail,
  type ProjectLogisticsDto,
  type ProjectStage,
  type ProjectTeamAssignmentDto,
} from '@cabmora/api-client';
import { Select } from '@cabmora/ui';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useAuth } from '@/shared/auth';
import { FigmaCommentWorkspace } from '@/shared/collaboration/FigmaCommentWorkspace';
import { ProjectCallPanel } from '@/shared/collaboration/ProjectCallPanel';
import { formatLiveCountdown } from '@/shared/collaboration/studioWorkspaceStore';
import { ProjectGalleryStudio } from '../components/ProjectGalleryStudio';
import { ProjectPaymentsPanel } from '../components/ProjectPaymentsPanel';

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

function splitClientFullName(fullName?: string | null): { firstName: string; lastName: string } {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return { firstName: '', lastName: '' };
  const parts = trimmed.split(/\s+/);
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' '),
  };
}

export default function ProjectDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'gallery' | 'team' | 'comments' | 'calls' | 'payments' | 'settings'
  >('overview');
  const [invoiceCount, setInvoiceCount] = useState(0);

  // Edit overview form
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [priceMajor, setPriceMajor] = useState('');
  const [description, setDescription] = useState('');
  const [savingOverview, setSavingOverview] = useState(false);

  // Client assignment & post-creation invite link (supports "Decide later" projects)
  const [clientEmailInput, setClientEmailInput] = useState('');
  const [clientFirstNameInput, setClientFirstNameInput] = useState('');
  const [clientLastNameInput, setClientLastNameInput] = useState('');
  const [clientInviteUrl, setClientInviteUrl] = useState<string | null>(null);
  const [clientInviteKind, setClientInviteKind] = useState<'invite' | 'portal' | null>(null);
  const [assigningClient, setAssigningClient] = useState(false);
  const [clientInviteError, setClientInviteError] = useState<string | null>(null);
  const [copiedClientLink, setCopiedClientLink] = useState(false);

  // Comments, calls, settings, team
  const [comments, setComments] = useState<ProjectCommentDto[]>([]);
  const [calls, setCalls] = useState<ProjectCallDto[]>([]);
  const [teamMembers, setTeamMembers] = useState<
    { id: string; full_name: string; email: string; role: string; status: string }[]
  >([]);
  const [settings, setSettings] = useState<SettingsDraft>(EMPTY_SETTINGS);
  const [teamAssignments, setTeamAssignments] = useState<ProjectTeamAssignmentDto[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingTeam, setSavingTeam] = useState(false);
  const [logistics, setLogistics] = useState<ProjectLogisticsDto | null>(null);
  const [tick, setTick] = useState(0);

  // Manual Driving Distance & Location Calculator
  const [calcOrigin, setCalcOrigin] = useState('');
  const [calcDestination, setCalcDestination] = useState('');
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcResult, setCalcResult] = useState<DistanceCalculateResponseDto | null>(null);

  const handleAssignClientInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (project?.customer_id) {
      return;
    }
    const email = clientEmailInput.trim();
    if (!email) {
      setClientInviteError('Please enter your client’s email address.');
      return;
    }
    setAssigningClient(true);
    setClientInviteError(null);
    try {
      const res = await creatorProjectsApi.assignProjectClientInvite(id, {
        email,
        first_name: clientFirstNameInput.trim() || undefined,
        last_name: clientLastNameInput.trim() || undefined,
      });
      setClientInviteUrl(res.invite_url);
      setClientInviteKind(res.link_kind);
      const { firstName, lastName } = splitClientFullName(res.full_name);
      setClientEmailInput(res.email || email);
      if (firstName || lastName) {
        setClientFirstNameInput(firstName);
        setClientLastNameInput(lastName);
      }
      await loadProject();
      showToast(
        res.link_kind === 'invite'
          ? `Client linked (${res.email}) & invitation emailed. Invite link ready to copy.`
          : `Existing client ${res.full_name} linked to this project.`,
      );
    } catch (err) {
      setClientInviteError(
        err instanceof ApiError ? err.message : 'Could not assign client or create invite link.',
      );
    } finally {
      setAssigningClient(false);
    }
  };

  const handleRefreshClientInvite = async () => {
    setAssigningClient(true);
    setClientInviteError(null);
    try {
      const res = await creatorProjectsApi.assignProjectClientInvite(id, {});
      setClientInviteUrl(res.invite_url);
      setClientInviteKind(res.link_kind);
      showToast(
        res.link_kind === 'invite'
          ? `Fresh invite link generated & emailed to ${res.email}.`
          : 'Client portal link ready to copy.',
      );
    } catch (err) {
      setClientInviteError(
        err instanceof ApiError ? err.message : 'Could not generate invite link.',
      );
    } finally {
      setAssigningClient(false);
    }
  };

  const handleCopyClientLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedClientLink(true);
      showToast('Invite link copied to clipboard.');
      window.setTimeout(() => setCopiedClientLink(false), 2500);
    } catch {
      showToast('Copy failed — please select and copy the link manually.');
    }
  };

  const handleCalculateDistance = async (e: FormEvent) => {
    e.preventDefault();
    const origin = calcOrigin.trim();
    const destination = calcDestination.trim();
    if (!origin || !destination) {
      setCalcError('Please enter both your current location and the shoot venue location.');
      return;
    }
    setCalcLoading(true);
    setCalcError(null);
    try {
      const res = await collaborationApi.calculateDrivingDistance(origin, destination);
      setCalcResult(res);
    } catch (err) {
      setCalcError(
        err instanceof ApiError
          ? err.message
          : 'Could not calculate the driving distance between those locations.',
      );
    } finally {
      setCalcLoading(false);
    }
  };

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
      const [detail, commentRows, callRows, settingsDto, teamRows, logDto, invTotal] =
        await Promise.all([
          creatorProjectsApi.getProject(id),
          collaborationApi.listProjectComments(id).catch(() => []),
          collaborationApi.listProjectCalls(id).catch(() => []),
          collaborationApi.getProjectSettings(id).catch(() => null),
          collaborationApi.listCreatorTeamMembers().catch(() => []),
          collaborationApi.getProjectLogistics(id).catch(() => null),
          creatorBillingApi
            .listInvoices({ project_id: id, limit: 1, offset: 0 })
            .then((p) => p.total)
            .catch(() => 0),
        ]);
      setProject(detail);
      if (detail.customer_id) {
        const { firstName, lastName } = splitClientFullName(detail.customer_name);
        setClientEmailInput(detail.customer_email || '');
        setClientFirstNameInput(firstName);
        setClientLastNameInput(lastName);
      } else {
        setClientEmailInput('');
        setClientFirstNameInput('');
        setClientLastNameInput('');
      }
      setInvoiceCount(invTotal);
      setLogistics(logDto);
      setTick(0);
      setTitle(detail.title);
      setLocation(detail.location || '');
      setCalcOrigin((prev) => prev || logDto?.studio_base || '');
      setCalcDestination((prev) => prev || detail.location || '');
      setEventDate(detail.event_date ? detail.event_date.slice(0, 10) : '');
      setDeadline(detail.deadline ? detail.deadline.slice(0, 10) : '');
      setPriceMajor(detail.price_minor != null ? String(detail.price_minor / 100) : '');
      setDescription(detail.description || '');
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
        setTeamAssignments(
          settingsDto.team_assignments && settingsDto.team_assignments.length > 0
            ? settingsDto.team_assignments
            : settingsDto.assigned_team_member_ids.map((mid) => ({
                member_id: mid,
                stages: ['all'],
                role_note: '',
              })),
        );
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

  const toggleMemberOnProject = (memberId: string, checked: boolean) => {
    setTeamAssignments((prev) => {
      const next = checked
        ? prev.some((a) => a.member_id === memberId)
          ? prev
          : [...prev, { member_id: memberId, stages: ['all'], role_note: '' }]
        : prev.filter((a) => a.member_id !== memberId);
      setSettings((s) => ({
        ...s,
        assigned_team_member_ids: next.map((a) => a.member_id),
      }));
      return next;
    });
  };

  const toggleMemberStage = (memberId: string, stageKey: 'all' | ProjectStage) => {
    setTeamAssignments((prev) => {
      const existing = prev.find((a) => a.member_id === memberId);
      if (!existing) {
        const added: ProjectTeamAssignmentDto = {
          member_id: memberId,
          stages: [stageKey],
          role_note: '',
        };
        const next = [...prev, added];
        setSettings((s) => ({ ...s, assigned_team_member_ids: next.map((a) => a.member_id) }));
        return next;
      }
      let nextStages: string[];
      if (stageKey === 'all') {
        nextStages = ['all'];
      } else {
        const withoutAll = existing.stages.filter((s) => s !== 'all');
        nextStages = withoutAll.includes(stageKey)
          ? withoutAll.filter((s) => s !== stageKey)
          : [...withoutAll, stageKey];
        if (nextStages.length === 0) nextStages = ['all'];
      }
      return prev.map((a) => (a.member_id === memberId ? { ...a, stages: nextStages } : a));
    });
  };

  const removeMemberFromStage = (memberId: string, stageKey: ProjectStage) => {
    setTeamAssignments((prev) => {
      const next: ProjectTeamAssignmentDto[] = [];
      for (const a of prev) {
        if (a.member_id !== memberId) {
          next.push(a);
          continue;
        }
        const effectiveStages = a.stages.includes('all') || a.stages.length === 0
          ? ALL_STAGES.filter((st) => st !== stageKey)
          : a.stages.filter((st) => st !== stageKey);
        if (effectiveStages.length > 0) {
          next.push({ ...a, stages: effectiveStages });
        }
      }
      setSettings((s) => ({ ...s, assigned_team_member_ids: next.map((a) => a.member_id) }));
      return next;
    });
  };

  const updateMemberRoleNote = (memberId: string, roleNote: string) => {
    setTeamAssignments((prev) =>
      prev.map((a) => (a.member_id === memberId ? { ...a, role_note: roleNote } : a)),
    );
  };

  const handleSaveTeam = async (e: FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingTeam(true);
    try {
      const updated = await collaborationApi.updateProjectTeamAssignments(
        project.id,
        teamAssignments,
      );
      setTeamAssignments(updated.team_assignments ?? teamAssignments);
      setSettings((prev) => ({
        ...prev,
        assigned_team_member_ids: updated.assigned_team_member_ids,
      }));
      showToast('Project team & status assignments saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save team assignment.');
    } finally {
      setSavingTeam(false);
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
      showToast('Project privacy and security settings saved.');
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
                        ['team', `Team (${teamAssignments.length})`, Users],
                        ['comments', `Comments (${comments.length})`, MessageSquare],
                        ['calls', `Calls (${calls.length})`, Video],
                        ['payments', `Payments (${invoiceCount})`, CreditCard],
                        ['settings', 'Settings', Settings2],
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

                  {/* Client Email & Copyable Invite Link (especially for "Decide later" projects) */}
                  {activeTab === 'overview' && (
                    <section className="mt-6 bg-white border border-ink/10 rounded-2xl p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="text-[11px] uppercase tracking-[0.16em] text-gold-deep font-semibold flex items-center gap-1.5">
                            <UserPlus size={14} />
                            <span>Client Access &amp; Invite Link</span>
                          </div>
                          <h3 className="font-serif text-[20px] text-ink mt-0.5">
                            {project.customer_id
                              ? `Assigned Client: ${project.customer_name || 'Client'}`
                              : 'Add Client Email & Share Invite Link'}
                          </h3>
                          <p className="text-[12.5px] text-ink/60">
                            {project.customer_id
                              ? 'This project is linked to one client. Their details are saved below and you can copy or resend their invite link anytime.'
                              : 'Enter your client’s name and email below, then click Assign & Invite to link them to this project and reveal their invite link.'}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                            project.customer_id
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {project.customer_id ? 'Client Linked' : 'No Client Assigned Yet'}
                        </span>
                      </div>

                      {clientInviteError && (
                        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-[13px] text-red-700">
                          {clientInviteError}
                        </div>
                      )}

                      <form
                        onSubmit={handleAssignClientInvite}
                        className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                      >
                        <div className="md:col-span-5">
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Client Email Address *
                          </label>
                          <div className="relative">
                            <Mail
                              size={15}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40"
                            />
                            <input
                              type="email"
                              required
                              readOnly={Boolean(project.customer_id)}
                              value={clientEmailInput}
                              onChange={(e) => {
                                if (!project.customer_id) setClientEmailInput(e.target.value);
                              }}
                              placeholder="client@example.com"
                              className={`w-full bg-canvas border border-ink/15 rounded-lg pl-9 pr-3.5 py-2.5 text-[14px] outline-none ${
                                project.customer_id
                                  ? 'opacity-80 cursor-default'
                                  : 'focus:border-gold'
                              }`}
                            />
                          </div>
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            First Name
                          </label>
                          <input
                            type="text"
                            readOnly={Boolean(project.customer_id)}
                            value={clientFirstNameInput}
                            onChange={(e) => {
                              if (!project.customer_id) setClientFirstNameInput(e.target.value);
                            }}
                            placeholder={project.customer_id ? '—' : 'First name'}
                            className={`w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2.5 text-[14px] outline-none ${
                              project.customer_id
                                ? 'opacity-80 cursor-default'
                                : 'focus:border-gold'
                            }`}
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Last Name
                          </label>
                          <input
                            type="text"
                            readOnly={Boolean(project.customer_id)}
                            value={clientLastNameInput}
                            onChange={(e) => {
                              if (!project.customer_id) setClientLastNameInput(e.target.value);
                            }}
                            placeholder={project.customer_id ? '—' : 'Last name'}
                            className={`w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2.5 text-[14px] outline-none ${
                              project.customer_id
                                ? 'opacity-80 cursor-default'
                                : 'focus:border-gold'
                            }`}
                          />
                        </div>

                        <div className="md:col-span-3">
                          {project.customer_id ? (
                            <button
                              type="button"
                              disabled={assigningClient}
                              onClick={() => void handleRefreshClientInvite()}
                              className="w-full px-4 py-2.5 rounded-lg bg-gold text-ink text-[13px] font-semibold hover:bg-gold-dark transition-colors disabled:opacity-55 inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                              {assigningClient ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : (
                                <Mail size={15} />
                              )}
                              <span>Resend Invite</span>
                            </button>
                          ) : (
                            <button
                              type="submit"
                              disabled={assigningClient || !clientEmailInput.trim()}
                              className="w-full px-4 py-2.5 rounded-lg bg-gold text-ink text-[13px] font-semibold hover:bg-gold-dark transition-colors disabled:opacity-55 inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                              {assigningClient ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : (
                                <UserPlus size={15} />
                              )}
                              <span>Assign &amp; Invite</span>
                            </button>
                          )}
                        </div>
                      </form>

                      {/* Invite link box appears only after a client has been assigned & invited */}
                      {(project.customer_id || clientInviteUrl) &&
                        (() => {
                          const origin =
                            typeof window !== 'undefined' ? window.location.origin : '';
                          const displayLink =
                            clientInviteUrl || `${origin}/client/projects/${project.id}`;
                          const linkLabel =
                            clientInviteUrl && clientInviteKind === 'invite'
                              ? 'Personal Client Invite Link (also sent by email)'
                              : 'Client Project Portal Link';

                          return (
                            <div className="rounded-xl bg-canvas border border-ink/15 p-4 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-ink/65 flex items-center gap-1.5">
                                  <Link2 size={14} className="text-gold-deep" />
                                  <span>{linkLabel}</span>
                                </div>
                                {project.customer_id && !clientInviteUrl && (
                                  <button
                                    type="button"
                                    disabled={assigningClient}
                                    onClick={() => void handleRefreshClientInvite()}
                                    className="text-[12px] font-semibold text-gold-deep hover:underline cursor-pointer disabled:opacity-50"
                                  >
                                    Generate / Resend Invite Link
                                  </button>
                                )}
                              </div>

                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                <input
                                  type="text"
                                  readOnly
                                  value={displayLink}
                                  onFocus={(e) => e.currentTarget.select()}
                                  className="flex-1 bg-white border border-ink/15 rounded-lg px-3.5 py-2 text-[13px] font-mono text-ink/85 outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleCopyClientLink(displayLink)}
                                  className="px-4 py-2 rounded-lg bg-ink text-canvas text-[12.5px] font-semibold hover:bg-gold hover:text-ink transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                                >
                                  {copiedClientLink ? (
                                    <>
                                      <Check size={14} />
                                      <span>Copied!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy size={14} />
                                      <span>Copy Invite Link</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                    </section>
                  )}

                  {/* Manual Driving Distance & Location Calculator (Overview Tab — Creator Only) */}
                  {activeTab === 'overview' && (
                    <section className="mt-6 bg-white border border-ink/10 rounded-2xl p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="text-[11px] uppercase tracking-[0.16em] text-gold-deep font-semibold flex items-center gap-1.5">
                            <Car size={14} />
                            <span>Journey Planner</span>
                          </div>
                          <h3 className="font-serif text-[20px] text-ink mt-0.5">
                            Distance &amp; Location Calculator
                          </h3>
                          <p className="text-[12.5px] text-ink/60">
                            Enter your current location and the shoot venue to calculate actual
                            driving distance and estimated travel time.
                          </p>
                        </div>
                        {calcResult?.google_maps_url && (
                          <a
                            href={calcResult.google_maps_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-ink/15 hover:border-gold text-[12px] font-semibold text-ink transition-colors"
                          >
                            <Navigation size={13} className="text-gold-deep" />
                            <span>Open in Google Maps</span>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>

                      <form
                        onSubmit={(e) => void handleCalculateDistance(e)}
                        className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end"
                      >
                        <div className="md:col-span-5">
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Your Current Location
                          </label>
                          <input
                            type="text"
                            value={calcOrigin}
                            onChange={(e) => setCalcOrigin(e.target.value)}
                            placeholder="e.g. Manchester M1, UK or your studio postcode"
                            className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                          />
                        </div>

                        <div className="md:col-span-5">
                          <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                            Shoot Venue Location
                          </label>
                          <input
                            type="text"
                            value={calcDestination}
                            onChange={(e) => setCalcDestination(e.target.value)}
                            placeholder="e.g. Birmingham Botanical Gardens, UK"
                            className="w-full bg-canvas border border-ink/15 rounded-lg px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <button
                            type="submit"
                            disabled={calcLoading || !calcOrigin.trim() || !calcDestination.trim()}
                            className="w-full py-2.5 px-4 rounded-lg bg-forest text-white hover:bg-gold hover:text-ink text-[12.5px] font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {calcLoading ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Navigation size={14} />
                            )}
                            <span>{calcLoading ? 'Routing…' : 'Calculate'}</span>
                          </button>
                        </div>
                      </form>

                      {calcError && (
                        <div
                          role="alert"
                          className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-[12.5px]"
                        >
                          {calcError}
                        </div>
                      )}

                      {calcResult && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
                          <div className="p-4 rounded-xl bg-canvas border border-ink/10 space-y-1">
                            <div className="text-[11px] uppercase tracking-[0.12em] text-ink/55 font-semibold">
                              Driving Distance
                            </div>
                            <div className="font-serif text-[26px] text-ink tabular-nums leading-tight">
                              {calcResult.distance_km.toLocaleString('en-GB')} km
                            </div>
                            <div className="text-[12px] text-ink/60">
                              {calcResult.distance_miles.toLocaleString('en-GB')} miles (
                              {calcResult.route_type === 'driving'
                                ? 'Actual road route'
                                : 'Estimated road route'}
                              )
                            </div>
                          </div>

                          <div className="p-4 rounded-xl bg-canvas border border-ink/10 space-y-1">
                            <div className="text-[11px] uppercase tracking-[0.12em] text-ink/55 font-semibold">
                              Estimated Drive Time
                            </div>
                            <div className="font-serif text-[26px] text-ink tabular-nums leading-tight">
                              {calcResult.duration_text}
                            </div>
                            <div className="text-[12px] text-ink/60">
                              One-way journey ({calcResult.duration_minutes} min)
                            </div>
                          </div>

                          <div className="p-4 rounded-xl bg-canvas border border-ink/10 space-y-1">
                            <div className="text-[11px] uppercase tracking-[0.12em] text-ink/55 font-semibold">
                              Matched Locations
                            </div>
                            <div className="text-[12px] text-ink/80 truncate" title={calcResult.origin_resolved}>
                              <strong>From:</strong> {calcResult.origin_resolved}
                            </div>
                            <div className="text-[12px] text-ink/80 truncate" title={calcResult.destination_resolved}>
                              <strong>To:</strong> {calcResult.destination_resolved}
                            </div>
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  {/* Tab 3: Team & Status Assignment */}
                  {activeTab === 'team' && (
                    <form onSubmit={handleSaveTeam} className="space-y-6">
                      {/* Section A: Assign by Project Status / Stage */}
                      <div className="bg-white border border-ink/10 rounded-2xl p-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium flex items-center gap-1.5">
                              <Users size={14} className="text-gold-deep" /> Assign Team by Project
                              Status
                            </div>
                            <p className="text-[13px] text-ink/55 mt-1">
                              Assign any studio team member to own specific stages of{' '}
                              <strong className="text-ink">{project.title}</strong>, or assign them
                              across the entire project below.
                            </p>
                          </div>
                          <Link
                            to="/team"
                            className="px-3.5 py-2 rounded-lg border border-ink/15 hover:border-gold text-[12.5px] font-medium text-ink transition-colors"
                          >
                            Assign Across All Projects
                          </Link>
                        </div>

                        {teamMembers.length === 0 ? (
                          <div className="py-8 text-center space-y-2 border border-dashed border-ink/15 rounded-xl bg-canvas/50">
                            <Users size={24} className="mx-auto text-ink/30" />
                            <p className="text-[13.5px] text-ink/60">
                              No studio team members added yet.
                            </p>
                            <Link
                              to="/team"
                              className="inline-block text-[12.5px] font-semibold text-gold-deep hover:underline"
                            >
                              Add team members in Team Management
                            </Link>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {ALL_STAGES.map((stageKey) => {
                              const isCurrent = project.stage === stageKey;
                              const assignedForStage = teamAssignments
                                .filter(
                                  (a) =>
                                    a.stages.includes('all') ||
                                    a.stages.length === 0 ||
                                    a.stages.includes(stageKey),
                                )
                                .map((a) => ({
                                  assignment: a,
                                  member: teamMembers.find((m) => m.id === a.member_id),
                                }))
                                .filter((x) => Boolean(x.member));

                              const unassignedMembers = teamMembers.filter(
                                (m) => !assignedForStage.some((x) => x.member!.id === m.id),
                              );

                              return (
                                <div
                                  key={stageKey}
                                  className={`p-4 rounded-xl border space-y-2.5 ${
                                    isCurrent
                                      ? 'bg-gold/10 border-gold/50'
                                      : 'bg-canvas/60 border-ink/10'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[13.5px] font-semibold text-ink">
                                        {STAGE_LABEL[stageKey]}
                                      </span>
                                      {isCurrent && (
                                        <span className="px-2 py-0.5 rounded-full bg-gold text-ink text-[10px] font-bold uppercase tracking-wider">
                                          Current
                                        </span>
                                      )}
                                    </div>
                                    {unassignedMembers.length > 0 && (
                                      <select
                                        aria-label={`Assign team member to ${STAGE_LABEL[stageKey]}`}
                                        value=""
                                        onChange={(e) => {
                                          if (e.target.value) {
                                            toggleMemberStage(e.target.value, stageKey);
                                          }
                                        }}
                                        className="bg-white border border-ink/15 rounded-lg px-2.5 py-1 text-[12px] text-ink outline-none focus:border-gold cursor-pointer"
                                      >
                                        <option value="">+ Assign member…</option>
                                        {unassignedMembers.map((m) => (
                                          <option key={m.id} value={m.id}>
                                            {m.full_name} ({m.role})
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </div>

                                  {assignedForStage.length === 0 ? (
                                    <p className="text-[12px] text-ink/45">
                                      No team member assigned to this status yet.
                                    </p>
                                  ) : (
                                    <div className="flex flex-wrap gap-1.5">
                                      {assignedForStage.map(({ assignment, member }) => (
                                        <span
                                          key={member!.id}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-ink/15 text-[12px] text-ink"
                                        >
                                          <span className="font-medium">{member!.full_name}</span>
                                          {assignment.stages.includes('all') && (
                                            <span className="text-[10px] text-gold-deep font-semibold">
                                              All
                                            </span>
                                          )}
                                          <button
                                            type="button"
                                            aria-label={`Remove ${member!.full_name} from ${STAGE_LABEL[stageKey]}`}
                                            onClick={() =>
                                              removeMemberFromStage(member!.id, stageKey)
                                            }
                                            className="text-ink/45 hover:text-danger ml-0.5 cursor-pointer"
                                          >
                                            ×
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Section B: Team Members on This Project (Full Project or Specific Statuses) */}
                      {teamMembers.length > 0 && (
                        <div className="bg-white border border-ink/10 rounded-2xl p-6 space-y-5">
                          <div>
                            <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium">
                              Project Team Roster &amp; Responsibilities
                            </div>
                            <p className="text-[13px] text-ink/55 mt-1">
                              Toggle team members on this project and choose whether they own all
                              statuses or specific stages.
                            </p>
                          </div>

                          <div className="space-y-3">
                            {teamMembers.map((member) => {
                              const assignment = teamAssignments.find(
                                (a) => a.member_id === member.id,
                              );
                              const checked = Boolean(assignment);
                              const isAllStages =
                                checked &&
                                (assignment!.stages.includes('all') ||
                                  assignment!.stages.length === 0);

                              return (
                                <div
                                  key={member.id}
                                  className={`p-4 rounded-xl border transition-colors space-y-3 ${
                                    checked
                                      ? 'bg-canvas border-gold/50'
                                      : 'bg-canvas/40 border-ink/10 hover:border-ink/25'
                                  }`}
                                >
                                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                                    <div>
                                      <div className="text-[14px] font-semibold text-ink">
                                        {member.full_name}
                                      </div>
                                      <div className="text-[12px] text-ink/55">
                                        {member.email} • {member.role} • {member.status}
                                      </div>
                                    </div>
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        toggleMemberOnProject(member.id, e.target.checked)
                                      }
                                      className="w-4 h-4 accent-gold cursor-pointer"
                                    />
                                  </label>

                                  {checked && assignment && (
                                    <div className="pt-2 border-t border-ink/10 space-y-2.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-[11px] uppercase tracking-wider text-ink/50 font-semibold mr-1">
                                          Assigned Status:
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => toggleMemberStage(member.id, 'all')}
                                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                                            isAllStages
                                              ? 'bg-ink text-canvas'
                                              : 'bg-white border border-ink/15 text-ink/70 hover:border-gold'
                                          }`}
                                        >
                                          All Stages
                                        </button>
                                        {ALL_STAGES.map((st) => {
                                          const active =
                                            !isAllStages && assignment.stages.includes(st);
                                          return (
                                            <button
                                              key={st}
                                              type="button"
                                              onClick={() => toggleMemberStage(member.id, st)}
                                              className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                                                active
                                                  ? 'bg-gold text-ink font-semibold'
                                                  : 'bg-white border border-ink/15 text-ink/70 hover:border-gold'
                                              }`}
                                            >
                                              {STAGE_LABEL[st]}
                                            </button>
                                          );
                                        })}
                                      </div>

                                      <input
                                        type="text"
                                        value={assignment.role_note}
                                        onChange={(e) =>
                                          updateMemberRoleNote(member.id, e.target.value)
                                        }
                                        placeholder="Optional responsibility note (e.g. Second Shooter, Lead Editor, Client Coordinator)…"
                                        className="w-full bg-white border border-ink/15 rounded-lg px-3 py-2 text-[12.5px] outline-none focus:border-gold"
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex justify-end pt-2 border-t border-ink/10">
                            <button
                              type="submit"
                              disabled={savingTeam}
                              className="px-5 py-2.5 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-60 flex items-center gap-2 cursor-pointer"
                            >
                              <Save size={15} />
                              <span>
                                {savingTeam ? 'Saving…' : 'Save Team & Status Assignments'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </form>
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

                  {/* Tab 5: Project Payments & Invoicing */}
                  {activeTab === 'payments' && (
                    <ProjectPaymentsPanel
                      project={project}
                      canConfirmMoney={user?.role === 'admin'}
                      onNotify={showToast}
                      onProjectUpdated={loadProject}
                      onInvoiceCountChange={setInvoiceCount}
                    />
                  )}

                  {/* Tab 6: Individual Project Settings */}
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
                            [
                              'disable_screenshots',
                              'Disable Screenshots & Screen Capture',
                              'Blanks client & shared gallery views on capture shortcuts, snipping tools, mobile 3-finger swipes, and long-press saving.',
                            ],
                            [
                              'enable_watermarks',
                              'Enable Center Image Watermark',
                              'Places your studio watermark across the center of every image in the client portal and shared gallery links (desktop & mobile).',
                            ],
                            [
                              'allow_downloads',
                              'Allow High-Res Downloads',
                              'Allows the client to download released photographs directly from their gallery.',
                            ],
                            [
                              'allow_sharing',
                              'Allow Client Gallery Sharing',
                              'Lets the client generate and share gallery viewing links.',
                            ],
                          ] as const
                        ).map(([key, label, hint]) => (
                          <label key={key} className="flex items-start justify-between gap-4 max-w-xl py-1.5 cursor-pointer">
                            <div>
                              <span className="block text-[14px] font-medium text-ink">{label}</span>
                              <span className="block text-[12px] text-ink/55 mt-0.5">{hint}</span>
                            </div>
                            <input
                              type="checkbox"
                              checked={settings[key]}
                              onChange={(e) =>
                                setSettings((prev) => ({ ...prev, [key]: e.target.checked }))
                              }
                              className="w-4 h-4 mt-1 accent-gold cursor-pointer shrink-0"
                            />
                          </label>
                        ))}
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
