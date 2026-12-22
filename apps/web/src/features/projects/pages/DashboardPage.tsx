import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarCheck,
  Folder,
  MessageSquare,
  PhoneIncoming,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  collaborationApi,
  creatorEnquiriesApi,
  creatorProjectsApi,
  type CreatorBriefingDto,
  type CreatorEnquiry,
  type DirectMessageThreadDto,
  type Project,
  type ProjectCallDto,
} from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useAuth } from '@/shared/auth';
import { CreatorWelcomeModal } from '@/features/projects/components/CreatorWelcomeModal';
import { ensureRichBriefing } from '@/shared/collaboration/studioWorkspaceStore';

const CREATOR_BRIEFING_SEEN_KEY = 'cabmora_creator_briefing_seen_v2';

export default function DashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [enquiries, setEnquiries] = useState<CreatorEnquiry[]>([]);
  const [threads, setThreads] = useState<DirectMessageThreadDto[]>([]);
  const [calls, setCalls] = useState<ProjectCallDto[]>([]);
  const [teamCount, setTeamCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [briefing, setBriefing] = useState<CreatorBriefingDto | null>(null);
  const [briefOpen, setBriefOpen] = useState(false);

  const loadLive = useCallback(async () => {
    try {
      const [projPage, enqPage, msgThreads, myCalls, team, briefDto] = await Promise.all([
        creatorProjectsApi.listProjects({ limit: 50, offset: 0 }).catch(() => ({ items: [], total: 0 })),
        creatorEnquiriesApi.listEnquiries({ limit: 50, offset: 0 }).catch(() => ({ items: [], total: 0 })),
        collaborationApi.listMessageThreads().catch(() => []),
        collaborationApi.listMyCalls().catch(() => []),
        collaborationApi.listCreatorTeamMembers().catch(() => []),
        collaborationApi.getCreatorBriefing().catch(() => null),
      ]);
      setProjects(projPage.items);
      setEnquiries(enqPage.items);
      setThreads(msgThreads);
      setCalls(myCalls);
      setTeamCount(team.length);
      const resolvedBrief = ensureRichBriefing(briefDto, user?.first_name);
      setBriefing(resolvedBrief);
      if (typeof window !== 'undefined' && !window.sessionStorage.getItem(CREATOR_BRIEFING_SEEN_KEY)) {
        setBriefOpen(true);
        window.sessionStorage.setItem(CREATOR_BRIEFING_SEEN_KEY, '1');
      }
    } finally {
      setLoading(false);
    }
  }, [user?.first_name]);

  useEffect(() => {
    window.scrollTo(0, 0);
    void loadLive();
    const timer = window.setInterval(() => {
      void loadLive();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [loadLive]);

  const unreadMessages = threads.reduce((sum, t) => sum + t.unread_count, 0);
  const newEnquiries = enquiries.filter((e) => e.status === 'new').length;
  const activeProjects = projects.filter((p) => p.stage !== 'closed').length;
  const pendingCalls = calls.filter((c) => c.status === 'pending').length;

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Overview"
            subtitle="Live studio activity synced directly with PostgreSQL."
            icon={Sparkles}
            onToggleSidebar={toggleSidebar}
          >
            <button
              type="button"
              onClick={() => {
                setBriefOpen(true);
                void loadLive();
              }}
              className="px-3.5 py-2 rounded-lg border border-gold/40 bg-gold/10 text-ink text-[12px] font-semibold hover:bg-gold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles size={14} /> AI Brief
            </button>
            <Link
              to="/projects"
              className="px-4 py-2 rounded-lg bg-ink text-canvas text-[12px] uppercase tracking-[0.12em] font-semibold hover:bg-gold hover:text-ink transition-colors inline-flex items-center gap-1.5"
            >
              <Plus size={14} /> New Project
            </Link>
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1320px] mx-auto space-y-8">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <span className="w-6 h-px bg-gold" />
                  <span className="text-[11.5px] tracking-[0.28em] uppercase text-gold font-bold">
                    Creator Studio
                  </span>
                </div>
                <h1 className="font-sans text-[30px] font-semibold text-ink leading-tight">
                  Welcome back{user?.first_name ? `, ${user.first_name}` : ''}.
                </h1>
                <p className="text-[15.5px] font-medium text-ink/60 mt-1">
                  Every number below is live from your database across Customer, Creator, and Admin.
                </p>
              </div>

              {/* Live KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <Link
                  to="/projects"
                  className="bg-white border border-ink/10 rounded-2xl p-6 hover:border-gold transition-colors"
                >
                  <div className="flex items-center justify-between text-ink/55 text-[12.5px] uppercase tracking-[0.15em] font-bold">
                    <span>Active Projects</span>
                    <Folder size={16} className="text-gold-deep" />
                  </div>
                  <div className="font-sans text-[34px] font-semibold text-ink mt-2 tabular-nums">
                    {loading ? '—' : activeProjects}
                  </div>
                  <div className="text-[13.5px] font-medium text-ink/60 mt-1">
                    {projects.length} total in PostgreSQL
                  </div>
                </Link>

                <Link
                  to="/bookings"
                  className="bg-white border border-ink/10 rounded-2xl p-6 hover:border-gold transition-colors"
                >
                  <div className="flex items-center justify-between text-ink/55 text-[12.5px] uppercase tracking-[0.15em] font-bold">
                    <span>Client Bookings</span>
                    <CalendarCheck size={16} className="text-gold-deep" />
                  </div>
                  <div className="font-sans text-[34px] font-semibold text-ink mt-2 tabular-nums">
                    {loading ? '—' : enquiries.length}
                  </div>
                  <div className="text-[13.5px] font-medium text-ink/60 mt-1">
                    {newEnquiries} new awaiting review
                  </div>
                </Link>

                <Link
                  to="/messages"
                  className="bg-white border border-ink/10 rounded-2xl p-6 hover:border-gold transition-colors"
                >
                  <div className="flex items-center justify-between text-ink/55 text-[12.5px] uppercase tracking-[0.15em] font-bold">
                    <span>Client Messages</span>
                    <MessageSquare size={16} className="text-gold-deep" />
                  </div>
                  <div className="font-sans text-[34px] font-semibold text-ink mt-2 tabular-nums">
                    {loading ? '—' : unreadMessages}
                  </div>
                  <div className="text-[13.5px] font-medium text-ink/60 mt-1">
                    unread across {threads.length} thread(s)
                  </div>
                </Link>

                <Link
                  to="/team"
                  className="bg-white border border-ink/10 rounded-2xl p-6 hover:border-gold transition-colors"
                >
                  <div className="flex items-center justify-between text-ink/55 text-[12.5px] uppercase tracking-[0.15em] font-bold">
                    <span>Studio Team & Calls</span>
                    <Users size={16} className="text-gold-deep" />
                  </div>
                  <div className="font-sans text-[34px] font-semibold text-ink mt-2 tabular-nums">
                    {loading ? '—' : teamCount}
                  </div>
                  <div className="text-[13.5px] font-medium text-ink/60 mt-1 flex items-center gap-1.5">
                    <PhoneIncoming size={12} /> {pendingCalls} pending call request(s)
                  </div>
                </Link>
              </div>

              {/* Recent Enquiries + Recent Projects */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-ink/10 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-ink/10 pb-3">
                    <h2 className="font-serif text-[20px] text-ink">Latest Client Bookings</h2>
                    <Link
                      to="/bookings"
                      className="text-[12px] text-gold-deep hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      View all <ArrowUpRight size={13} />
                    </Link>
                  </div>

                  {enquiries.length === 0 ? (
                    <p className="text-[13.5px] text-ink/50 py-6 text-center">
                      No client enquiries yet. Inquiries sent on your landing page appear here in
                      real time.
                    </p>
                  ) : (
                    <div className="divide-y divide-ink/10">
                      {enquiries.slice(0, 5).map((e) => (
                        <Link
                          key={e.id}
                          to={`/bookings/${e.id}`}
                          className="py-3.5 flex items-center justify-between gap-3 hover:bg-canvas/50 px-2 rounded-lg transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[14.5px] text-ink truncate">
                              {e.full_name}
                            </div>
                            <div className="text-[12px] text-ink/55 truncate">
                              {e.event_type} • {e.email}
                            </div>
                          </div>
                          <span className="text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-canvas border border-ink/15 text-ink/70 shrink-0">
                            {e.status.replace(/_/g, ' ')}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>

                <section className="bg-white border border-ink/10 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-ink/10 pb-3">
                    <h2 className="font-serif text-[20px] text-ink">Live Projects</h2>
                    <Link
                      to="/projects"
                      className="text-[12px] text-gold-deep hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      View all <ArrowUpRight size={13} />
                    </Link>
                  </div>

                  {projects.length === 0 ? (
                    <p className="text-[13.5px] text-ink/50 py-6 text-center">
                      No projects yet. Convert an enquiry or create a project to begin.
                    </p>
                  ) : (
                    <div className="divide-y divide-ink/10">
                      {projects.slice(0, 5).map((p) => (
                        <Link
                          key={p.id}
                          to={`/projects/${p.id}`}
                          className="py-3.5 flex items-center justify-between gap-3 hover:bg-canvas/50 px-2 rounded-lg transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[14.5px] text-ink truncate">
                              {p.title}
                            </div>
                            <div className="text-[12px] text-ink/55 truncate">
                              {p.customer_name ?? 'Unassigned Client'} • {p.event_type}
                            </div>
                          </div>
                          <span className="text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-gold/15 border border-gold/30 text-ink shrink-0">
                            {p.stage.replace(/_/g, ' ')}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </main>

          {briefing && (
            <CreatorWelcomeModal
              briefing={briefing}
              open={briefOpen}
              onClose={() => setBriefOpen(false)}
              onMessageRead={(projectId, messageId) => {
                setBriefing((prev) =>
                  prev
                    ? {
                        ...prev,
                        pending_messages: (prev.pending_messages ?? []).filter(
                          (m) => m.id !== messageId && m.project_id !== projectId,
                        ),
                      }
                    : prev,
                );
                void loadLive();
              }}
            />
          )}
        </>
      )}
    </PortalShell>
  );
}
