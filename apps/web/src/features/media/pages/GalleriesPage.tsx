import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Folder, Image as ImageIcon, Search } from 'lucide-react';
import { ApiError, creatorProjectsApi, type Project } from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';

export default function GalleriesPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const page = await creatorProjectsApi.listProjects({ limit: 100, offset: 0 });
      setProjects(page.items);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load project galleries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    void load();
  }, [load]);

  const filtered = projects.filter(
    (p) =>
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.customer_name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.event_type.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Galleries"
            subtitle="Live project galleries synced with your studio projects."
            icon={ImageIcon}
            onToggleSidebar={toggleSidebar}
          >
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1280px] mx-auto space-y-6">
              {error && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-800 px-5 py-3 rounded-xl text-[13.5px]"
                >
                  {error}
                </div>
              )}

              <div className="bg-white border border-ink/10 p-4 rounded-xl flex items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search project galleries..."
                    className="w-full bg-canvas border border-ink/15 pl-10 pr-4 py-2.5 text-[14px] rounded-lg outline-none focus:border-gold"
                  />
                </div>
                <Link
                  to="/projects"
                  className="px-4 py-2 rounded-lg bg-ink text-canvas text-[12px] uppercase tracking-[0.12em] font-semibold hover:bg-gold hover:text-ink transition-colors"
                >
                  Manage Projects
                </Link>
              </div>

              {loading ? (
                <div className="bg-white border border-ink/10 rounded-xl p-12 text-center text-ink/50">
                  Loading live galleries…
                </div>
              ) : filtered.length === 0 ? (
                <div className="bg-white border border-ink/10 rounded-xl p-12 text-center space-y-3">
                  <ImageIcon size={34} className="mx-auto text-ink/25" strokeWidth={1.3} />
                  <h3 className="font-serif text-[22px] text-ink">No project galleries yet</h3>
                  <p className="text-[14px] text-ink/55 max-w-md mx-auto">
                    Galleries are created automatically for each studio project. Create a project or
                    convert an enquiry to start uploading media.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filtered.map((p) => (
                    <Link
                      key={p.id}
                      to={`/projects/${p.id}`}
                      className="bg-white border border-ink/10 rounded-2xl p-6 hover:border-gold transition-colors space-y-4 block"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="w-11 h-11 rounded-xl bg-canvas border border-ink/10 flex items-center justify-center text-gold-deep">
                          <Folder size={20} />
                        </div>
                        <span className="text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-canvas border border-ink/15 text-ink/70">
                          {p.stage.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-serif text-[20px] text-ink">{p.title}</h3>
                        <p className="text-[13px] text-ink/55 mt-0.5">
                          {p.customer_name ?? 'Unassigned Client'} • {p.event_type}
                        </p>
                      </div>
                      <div className="pt-3 border-t border-ink/10 flex items-center justify-between text-[12.5px] text-ink/60">
                        <span>
                          {p.summary?.photos ?? 0} asset(s) • {p.summary?.released ?? 0} released
                        </span>
                        <span className="inline-flex items-center gap-1 text-gold-deep font-medium">
                          Open <ArrowUpRight size={13} />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </main>
        </>
      )}
    </PortalShell>
  );
}
