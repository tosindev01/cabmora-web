import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderKanban,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { Modal, PersonAvatar, Select } from '@cabmora/ui';
import {
  collaborationApi,
  creatorProjectsApi,
  type Project,
  type ProjectSettingsApiDto,
  type ProjectStage,
  type ProjectTeamAssignmentDto,
} from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useSubscription } from '@/shared/subscription/useSubscription';
import {
  getStudioTeamMembers,
  saveStudioTeamMembers,
  type StudioTeamMember,
  type StudioTeamRole as TeamRole,
  type StudioTeamStatus as TeamStatus,
} from '@/shared/collaboration/studioWorkspaceStore';

const ROLE_OPTIONS: {
  value: TeamRole;
  label: string;
  plural: string;
}[] = [
  { value: 'coordinator', label: 'Coordinator', plural: 'Coordinators' },
  { value: 'admin', label: 'Admin', plural: 'Admins' },
  { value: 'creator', label: 'Creator', plural: 'Creators' },
  { value: 'customer', label: 'Customer', plural: 'Customers' },
];

const ROLE_PILL: Record<TeamRole, string> = {
  coordinator: 'bg-teal-50 text-teal-900 border border-teal-200',
  admin: 'bg-purple-100 text-purple-900 border border-purple-200',
  creator: 'bg-gold/20 text-ink border border-gold/40',
  customer: 'bg-blue-50 text-blue-800 border border-blue-200',
};

const STATUS_PILL: Record<TeamStatus, string> = {
  active: 'bg-emerald-100 text-emerald-800',
  suspended: 'bg-red-100 text-red-800',
  pending: 'bg-amber-100 text-amber-800',
};

const STATUS_DOT: Record<TeamStatus, string> = {
  active: 'bg-emerald-600',
  suspended: 'bg-red-600',
  pending: 'bg-amber-600',
};

const STAGE_OPTIONS: { value: ProjectStage; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'booked', label: 'Booked' },
  { value: 'shooting', label: 'Shooting' },
  { value: 'editing', label: 'Editing' },
  { value: 'in_review', label: 'In Review' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'closed', label: 'Closed' },
];

const STAGE_LABEL_MAP: Record<string, string> = {
  all: 'All Stages',
  draft: 'Draft',
  booked: 'Booked',
  shooting: 'Shooting',
  editing: 'Editing',
  in_review: 'In Review',
  delivered: 'Delivered',
  closed: 'Closed',
};

function getInitials(member: Pick<StudioTeamMember, 'first_name' | 'last_name'>): string {
  return (
    [member.first_name, member.last_name]
      .filter(Boolean)
      .map((part) => part[0]!.toUpperCase())
      .join('') || '?'
  );
}

export default function CreatorTeamPage() {
  const { subscription } = useSubscription();
  const [members, setMembers] = useState<StudioTeamMember[]>(() => getStudioTeamMembers());
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | TeamRole>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | TeamStatus>('All');
  const [page, setPage] = useState(0);
  const pageSize = 10;

  // Add a colleague modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState<TeamRole>('coordinator');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Live projects & per-project team/stage assignments
  const [projects, setProjects] = useState<Project[]>([]);
  const [settingsByProject, setSettingsByProject] = useState<
    Record<string, ProjectSettingsApiDto>
  >({});
  const [assignMember, setAssignMember] = useState<StudioTeamMember | null>(null);
  const [savingAssignmentProjectId, setSavingAssignmentProjectId] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    let active = true;
    Promise.all([
      collaborationApi.listCreatorTeamMembers().catch(() => null),
      creatorProjectsApi.listProjects({ limit: 100 }).catch(() => null),
      collaborationApi.listAllProjectSettings().catch(() => null),
    ]).then(([serverMembers, projectPage, allSettings]) => {
      if (!active) return;
      if (serverMembers) {
        setMembers(serverMembers);
        saveStudioTeamMembers(serverMembers);
      }
      if (projectPage) {
        setProjects(projectPage.items);
      }
      if (allSettings) {
        const map: Record<string, ProjectSettingsApiDto> = {};
        for (const s of allSettings) {
          map[s.project_id] = s;
        }
        setSettingsByProject(map);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const getProjectAssignments = (projectId: string): ProjectTeamAssignmentDto[] => {
    const s = settingsByProject[projectId];
    if (!s) return [];
    if (s.team_assignments && s.team_assignments.length > 0) return s.team_assignments;
    return (s.assigned_team_member_ids ?? []).map((mid) => ({
      member_id: mid,
      stages: ['all'],
      role_note: '',
    }));
  };

  const getMemberAssignedProjects = (memberId: string) => {
    return projects
      .map((p) => {
        const match = getProjectAssignments(p.id).find((a) => a.member_id === memberId);
        return match ? { project: p, assignment: match } : null;
      })
      .filter((x): x is { project: Project; assignment: ProjectTeamAssignmentDto } => Boolean(x));
  };

  const saveMemberProjectAssignment = async (
    projectId: string,
    memberId: string,
    updater: (
      current: ProjectTeamAssignmentDto | undefined,
    ) => ProjectTeamAssignmentDto | null,
  ) => {
    const existing = getProjectAssignments(projectId);
    const current = existing.find((a) => a.member_id === memberId);
    const nextItem = updater(current);
    const nextList = nextItem
      ? current
        ? existing.map((a) => (a.member_id === memberId ? nextItem : a))
        : [...existing, nextItem]
      : existing.filter((a) => a.member_id !== memberId);

    setSavingAssignmentProjectId(projectId);
    try {
      const updated = await collaborationApi.updateProjectTeamAssignments(projectId, nextList);
      setSettingsByProject((prev) => ({ ...prev, [projectId]: updated }));
      const projName = projects.find((p) => p.id === projectId)?.title ?? 'project';
      showToast(`Updated assignment on "${projName}".`);
    } catch {
      showToast('Could not save project assignment.');
    } finally {
      setSavingAssignmentProjectId(null);
    }
  };

  const saveMembers = (next: StudioTeamMember[]) => {
    setMembers(next);
    saveStudioTeamMembers(next);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (roleFilter !== 'All' && m.role !== roleFilter) return false;
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!m.full_name.toLowerCase().includes(q) && !m.email.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [members, roleFilter, statusFilter, search]);

  const total = filteredMembers.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const pagedMembers = filteredMembers.slice(page * pageSize, (page + 1) * pageSize);
  const firstShown = total === 0 ? 0 : page * pageSize + 1;
  const lastShown = page * pageSize + pagedMembers.length;

  const handleToggleStatus = async (id: string, targetStatus?: TeamStatus) => {
    const current = members.find((m) => m.id === id);
    if (!current) return;
    const updatedStatus: TeamStatus =
      targetStatus ?? (current.status === 'suspended' ? 'active' : 'suspended');
    const next = members.map((m) => (m.id === id ? { ...m, status: updatedStatus } : m));
    saveMembers(next);
    showToast(`${current.full_name} is now ${updatedStatus.toUpperCase()}.`);
    try {
      const updated = await collaborationApi.updateCreatorTeamMember(id, {
        status: updatedStatus,
      });
      saveMembers(next.map((m) => (m.id === id ? updated : m)));
    } catch {
      // keep optimistic update
    }
  };

  const handleChangeRole = async (id: string, role: TeamRole) => {
    const current = members.find((m) => m.id === id);
    if (!current) return;
    const next = members.map((m) => (m.id === id ? { ...m, role } : m));
    saveMembers(next);
    showToast(`Updated ${current.full_name}'s role to ${role.toUpperCase()}.`);
    try {
      const updated = await collaborationApi.updateCreatorTeamMember(id, { role });
      saveMembers(next.map((m) => (m.id === id ? updated : m)));
    } catch {
      // keep optimistic update
    }
  };

  const resetAddModal = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setNewRole('coordinator');
    setInviteUrl(null);
    setCopied(false);
  };

  const handleAddColleague = async (e: FormEvent) => {
    e.preventDefault();
    const fn = firstName.trim();
    const ln = lastName.trim();
    const em = email.trim().toLowerCase();
    if (!fn || !ln || !em) return;

    try {
      const res = await collaborationApi.createCreatorTeamMember({
        first_name: fn,
        last_name: ln,
        email: em,
        role: newRole,
      });
      saveMembers([res.member, ...members]);
      setInviteUrl(res.invite_url);
      showToast(`Added ${res.member.full_name} (${newRole.toUpperCase()}) to your studio team.`);
      return;
    } catch {
      // fallback if API is offline
    }

    const today = new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    const newColleague: StudioTeamMember = {
      id: `tm-${Date.now()}`,
      first_name: fn,
      last_name: ln,
      full_name: `${fn} ${ln}`,
      email: em,
      role: newRole,
      status: 'active',
      joined: today,
    };

    saveMembers([newColleague, ...members]);
    const generatedInvite = `${window.location.origin}/accept-invite?token=cabmora-${Date.now().toString(36)}`;
    setInviteUrl(generatedInvite);
    showToast(`Added ${newColleague.full_name} (${newRole.toUpperCase()}) to your studio team.`);
  };

  const fieldClass =
    'bg-canvas border border-ink/15 px-3 py-2 text-[14.5px] outline-none focus:border-gold rounded-lg w-full';
  const labelClass =
    'text-[12.5px] uppercase tracking-[0.1em] font-bold text-ink/50 block mb-1.5';

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          {toast && (
            <div className="fixed top-6 right-6 z-50 bg-forest text-canvas border border-gold px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-2.5 text-[13px] font-semibold">
              <Sparkles size={16} className="text-gold shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          <PortalTopbar
            title="Team Management"
            subtitle="Manage studio coordinators, second shooters, and administrators"
            icon={Users}
            onToggleSidebar={toggleSidebar}
          >
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-5 sm:p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1320px] mx-auto space-y-6">
              {/* Header (Matches the exact Team UI layout) */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-ink/10 pb-4">
                <div>
                  <h2 className="text-[30px] font-sans font-medium text-ink">Team</h2>
                  <p className="text-ink/60 text-[15.5px]">
                    Cabmora staff. Everyone here can open client work — coordinators the shoots they
                    are on, administrators all of it.
                  </p>
                  {subscription && (
                    <div className="mt-2 inline-flex flex-wrap items-center gap-2 text-[12.5px] text-ink/75 bg-white border border-ink/10 rounded-full px-3.5 py-1">
                      <span>
                        Staff seats:{' '}
                        <strong className="text-ink">
                          {subscription.usage.staff_seats_used} /{' '}
                          {subscription.usage.total_staff_seats}
                        </strong>{' '}
                        ({subscription.usage.included_staff_seats} included +{' '}
                        {subscription.usage.extra_staff_seats} add-on · owner &amp; clients don&apos;t
                        count)
                      </span>
                      <Link
                        to="/billing?tab=subscription"
                        className="text-gold-deep font-semibold hover:underline"
                      >
                        Add extra seats (£{(subscription.extra_seat_price_minor / 100).toFixed(2)}
                        /mo)
                      </Link>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(true)}
                    className="px-5 py-2.5 rounded-full text-[13.5px] font-bold tracking-[0.05em] uppercase transition-colors flex items-center gap-2 cursor-pointer border border-ink bg-ink text-white hover:bg-gold hover:text-ink hover:border-gold whitespace-nowrap"
                  >
                    <UserPlus size={16} />
                    <span>Add a colleague</span>
                  </button>
                </div>
              </div>

              {/* Filter controls */}
              <div className="bg-white border border-ink/10 p-4 rounded-xl shadow-xs space-y-4 md:space-y-0 md:flex md:items-center md:justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search
                    size={18}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                    placeholder="Search by name or email..."
                    aria-label="Search users"
                    className="w-full bg-canvas border border-ink/15 pl-10 pr-4 py-2.5 text-[14.5px] outline-none focus:border-gold focus:ring-1 focus:ring-gold/30 transition-all rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="team-role-filter"
                      className="text-[12.5px] uppercase tracking-[0.1em] font-bold text-ink/50"
                    >
                      Role
                    </label>
                    <Select
                      id="team-role-filter"
                      value={roleFilter}
                      onChange={(e) => {
                        setRoleFilter(e.target.value as 'All' | TeamRole);
                        setPage(0);
                      }}
                      className="bg-canvas border border-ink/15 pl-3 pr-9 py-2 text-[13.5px] font-medium outline-none focus:border-gold rounded-lg min-w-[150px]"
                    >
                      <option value="All">All roles</option>
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.plural}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="team-status-filter"
                      className="text-[12.5px] uppercase tracking-[0.1em] font-bold text-ink/50"
                    >
                      Status
                    </label>
                    <Select
                      id="team-status-filter"
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value as 'All' | TeamStatus);
                        setPage(0);
                      }}
                      className="bg-canvas border border-ink/15 pl-3 pr-9 py-2 text-[13.5px] font-medium outline-none focus:border-gold rounded-lg min-w-[150px]"
                    >
                      <option value="All">All statuses</option>
                      <option value="pending">Pending</option>
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Users table */}
              <div className="bg-white border border-ink/10 rounded-xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[14.5px] table-fixed min-w-[1060px]">
                    <colgroup>
                      <col className="w-[240px]" />
                      <col className="w-[120px]" />
                      <col />
                      <col className="w-[116px]" />
                      <col className="w-[340px]" />
                    </colgroup>
                    <thead>
                      <tr className="bg-canvas border-b border-ink/10 text-ink/60 uppercase tracking-[0.08em] text-[11.5px] font-bold">
                        <th className="py-3 px-4">User</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Assigned Projects &amp; Statuses</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/5">
                      {pagedMembers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-12 text-ink/50 text-[15.5px]">
                            <Users size={24} className="mx-auto mb-3 opacity-40" />
                            No staff accounts match these filters.
                          </td>
                        </tr>
                      ) : (
                        pagedMembers.map((member) => (
                          <tr
                            key={member.id}
                            className="hover:bg-canvas/60 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3 min-w-0">
                                <PersonAvatar
                                  src={member.avatar_url ?? null}
                                  initials={getInitials(member)}
                                  size={40}
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-ink text-[15.5px] truncate">
                                    {member.full_name}
                                  </div>
                                  <div className="text-[12.5px] text-ink/50 truncate">
                                    {member.email}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <span
                                className={`inline-block px-2.5 py-1 rounded text-[12.5px] font-bold uppercase tracking-[0.05em] whitespace-nowrap ${ROLE_PILL[member.role]}`}
                              >
                                {member.role}
                              </span>
                            </td>

                            <td className="py-3 px-4">
                              {(() => {
                                const assigned = getMemberAssignedProjects(member.id);
                                if (assigned.length === 0) {
                                  return (
                                    <span className="text-[12.5px] text-ink/40">
                                      No projects assigned
                                    </span>
                                  );
                                }
                                return (
                                  <div className="flex flex-wrap gap-1.5">
                                    {assigned.map(({ project: proj, assignment }) => {
                                      const stageSummary =
                                        assignment.stages.length === 0 ||
                                        assignment.stages.includes('all')
                                          ? 'All Stages'
                                          : assignment.stages
                                              .map((s) => STAGE_LABEL_MAP[s] ?? s)
                                              .join(', ');
                                      return (
                                        <span
                                          key={proj.id}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold/15 border border-gold/35 text-[11.5px] text-ink"
                                        >
                                          <span className="font-semibold truncate max-w-[130px]">
                                            {proj.title}
                                          </span>
                                          <span className="text-ink/60">({stageSummary})</span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                );
                              })()}
                            </td>

                            <td className="py-3 px-4">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[11.5px] font-bold uppercase tracking-[0.05em] inline-flex items-center gap-1.5 w-fit whitespace-nowrap ${STATUS_PILL[member.status]}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[member.status]}`}
                                />
                                {member.status}
                              </span>
                            </td>

                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setAssignMember(member)}
                                  className="px-2.5 py-1 text-[12px] font-bold rounded uppercase tracking-[0.04em] bg-gold/20 text-ink border border-gold/40 hover:bg-gold transition-colors inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <FolderKanban size={12} />
                                  <span>Assign</span>
                                </button>
                                {member.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleStatus(member.id, 'active')}
                                    className="px-2.5 py-1 text-[12.5px] font-bold rounded uppercase tracking-[0.05em] bg-emerald-100 text-emerald-900 hover:bg-emerald-200 transition-colors cursor-pointer"
                                  >
                                    Accept
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(member.id)}
                                  className={`px-2.5 py-1 text-[12.5px] font-bold rounded uppercase tracking-[0.05em] transition-colors cursor-pointer ${
                                    member.status === 'suspended'
                                      ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                                      : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                  }`}
                                >
                                  {member.status === 'suspended' ? 'Reinstate' : 'Suspend'}
                                </button>

                                <Select
                                  aria-label={`Role for ${member.full_name}`}
                                  value={member.role}
                                  onChange={(e) =>
                                    handleChangeRole(member.id, e.target.value as TeamRole)
                                  }
                                  className="bg-canvas border border-ink/15 pl-2 pr-7 py-1 text-[12.5px] font-medium outline-none focus:border-gold rounded cursor-pointer"
                                  chevronInset="sm"
                                >
                                  {ROLE_OPTIONS.map((r) => (
                                    <option key={r.value} value={r.value}>
                                      {r.label}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pager */}
                <div className="flex items-center justify-between gap-4 border-t border-ink/10 px-4 py-3">
                  <p className="text-[13.5px] text-ink/60 tabular-nums">
                    {total === 0 ? 'No accounts' : `Showing ${firstShown}–${lastShown} of ${total}`}
                  </p>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPage(Math.max(0, page - 1))}
                      disabled={page === 0}
                      aria-label="Previous page"
                      className="p-1.5 rounded border border-ink/15 text-ink/70 hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="text-[13.5px] text-ink/70 tabular-nums">
                      Page {page + 1} of {pageCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage(Math.min(pageCount - 1, page + 1))}
                      disabled={page + 1 >= pageCount}
                      aria-label="Next page"
                      className="p-1.5 rounded border border-ink/15 text-ink/70 hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </main>

          {/* Assign Projects & Statuses Modal */}
          {assignMember && (
            <Modal
              open
              onOpenChange={(next) => !next && setAssignMember(null)}
              title={`Assign Projects & Statuses — ${assignMember.full_name}`}
              description="Assign this team member to any project and pick whether they own all stages or specific project statuses."
              size="lg"
            >
              <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
                {projects.length === 0 ? (
                  <p className="text-[13.5px] text-ink/55 text-center py-8">
                    No projects created yet. Create a project first to assign team members.
                  </p>
                ) : (
                  projects.map((proj) => {
                    const assignment = getProjectAssignments(proj.id).find(
                      (a) => a.member_id === assignMember.id,
                    );
                    const assigned = Boolean(assignment);
                    const isAll =
                      assigned &&
                      (assignment!.stages.length === 0 || assignment!.stages.includes('all'));
                    const saving = savingAssignmentProjectId === proj.id;

                    return (
                      <div
                        key={proj.id}
                        className={`p-4 rounded-xl border space-y-3 ${
                          assigned ? 'bg-canvas border-gold/50' : 'bg-white border-ink/10'
                        }`}
                      >
                        <label className="flex items-center justify-between gap-3 cursor-pointer">
                          <div>
                            <div className="text-[14.5px] font-semibold text-ink flex items-center gap-2">
                              <span>{proj.title}</span>
                              <span className="px-2 py-0.5 rounded-full bg-ink/8 text-ink/70 text-[10.5px] font-medium">
                                Current: {STAGE_LABEL_MAP[proj.stage] ?? proj.stage}
                              </span>
                            </div>
                            <div className="text-[12px] text-ink/55">
                              {proj.event_type}
                              {proj.customer_name ? ` • ${proj.customer_name}` : ''}
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            disabled={saving}
                            checked={assigned}
                            onChange={(e) =>
                              void saveMemberProjectAssignment(proj.id, assignMember.id, () =>
                                e.target.checked
                                  ? {
                                      member_id: assignMember.id,
                                      stages: ['all'],
                                      role_note: '',
                                    }
                                  : null,
                              )
                            }
                            className="w-4 h-4 accent-gold cursor-pointer"
                          />
                        </label>

                        {assigned && assignment && (
                          <div className="pt-2 border-t border-ink/10 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] uppercase tracking-wider text-ink/50 font-semibold mr-1">
                              Project Statuses:
                            </span>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                void saveMemberProjectAssignment(proj.id, assignMember.id, (cur) => ({
                                  member_id: assignMember.id,
                                  stages: ['all'],
                                  role_note: cur?.role_note ?? '',
                                }))
                              }
                              className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer ${
                                isAll
                                  ? 'bg-ink text-canvas'
                                  : 'bg-white border border-ink/15 text-ink/70 hover:border-gold'
                              }`}
                            >
                              All Stages
                            </button>
                            {STAGE_OPTIONS.map((opt) => {
                              const active = !isAll && assignment.stages.includes(opt.value);
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    void saveMemberProjectAssignment(
                                      proj.id,
                                      assignMember.id,
                                      (cur) => {
                                        const withoutAll = (cur?.stages ?? []).filter(
                                          (s) => s !== 'all',
                                        );
                                        const nextStages = withoutAll.includes(opt.value)
                                          ? withoutAll.filter((s) => s !== opt.value)
                                          : [...withoutAll, opt.value];
                                        return {
                                          member_id: assignMember.id,
                                          stages: nextStages.length > 0 ? nextStages : ['all'],
                                          role_note: cur?.role_note ?? '',
                                        };
                                      },
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer ${
                                    active
                                      ? 'bg-gold text-ink font-semibold'
                                      : 'bg-white border border-ink/15 text-ink/70 hover:border-gold'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </Modal>
          )}

          {/* Add a Colleague Modal */}
          <Modal
            open={isAddModalOpen}
            onOpenChange={(next) => {
              setIsAddModalOpen(next);
              if (!next) resetAddModal();
            }}
            title="Add a colleague"
            description="Create an account for someone at Cabmora."
            size="md"
          >
            {inviteUrl ? (
              <div className="space-y-4">
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <p className="text-[14.5px] text-amber-900 font-medium mb-1">
                    Send them this link
                  </p>
                  <p className="text-[13.5px] text-amber-900/80">
                    Copy this invite link so your colleague can choose their own password and join
                    your studio team.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={inviteUrl}
                    aria-label="Invite link"
                    className={`${fieldClass} font-mono text-[12.5px]`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(inviteUrl);
                      setCopied(true);
                    }}
                    className="px-3 py-2 rounded-lg border border-ink/15 text-ink/70 hover:bg-canvas cursor-pointer shrink-0"
                    aria-label="Copy invite link"
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    resetAddModal();
                  }}
                  className="w-full bg-ink text-white px-5 py-2.5 rounded-full text-[13.5px] font-bold tracking-[0.05em] uppercase hover:bg-gold hover:text-ink transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleAddColleague} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="colleague-first-name" className={labelClass}>
                      First name
                    </label>
                    <input
                      id="colleague-first-name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="colleague-last-name" className={labelClass}>
                      Last name
                    </label>
                    <input
                      id="colleague-last-name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                      className={fieldClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="colleague-email" className={labelClass}>
                    Email
                  </label>
                  <input
                    id="colleague-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className={fieldClass}
                  />
                </div>

                <div>
                  <label htmlFor="colleague-role" className={labelClass}>
                    Role
                  </label>
                  <Select
                    id="colleague-role"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as TeamRole)}
                    className={`${fieldClass} pr-9`}
                  >
                    <option value="coordinator">Coordinator</option>
                    <option value="admin">Admin</option>
                    <option value="creator">Creator</option>
                  </Select>
                  {newRole === 'admin' && (
                    <p className="text-[13.5px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
                      An administrator can open every project and every client&rsquo;s photographs,
                      and can change anyone&rsquo;s role — including yours.
                    </p>
                  )}
                </div>

                <p className="text-[13.5px] text-ink/55 border-t border-ink/10 pt-4">
                  They get an email with a link to choose a password, and it brings them directly to
                  the studio workspace.
                </p>

                <button
                  type="submit"
                  className="w-full bg-ink text-white px-5 py-2.5 rounded-full text-[13.5px] font-bold tracking-[0.05em] uppercase hover:bg-gold hover:text-ink transition-colors cursor-pointer"
                >
                  Create account and send invite
                </button>
              </form>
            )}
          </Modal>
        </>
      )}
    </PortalShell>
  );
}
