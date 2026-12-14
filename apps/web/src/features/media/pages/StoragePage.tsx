import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Folder, HardDrive, ShieldCheck } from 'lucide-react';
import {
  ApiError,
  creatorProjectsApi,
  subscriptionsApi,
  type CreatorSubscriptionDetailDto,
  type Project,
} from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';

export default function StoragePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [sub, setSub] = useState<CreatorSubscriptionDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [page, subData] = await Promise.all([
        creatorProjectsApi.listProjects({ limit: 100, offset: 0 }),
        subscriptionsApi.getMySubscription().catch(() => null),
      ]);
      setProjects(page.items);
      setSub(subData);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load storage usage.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    void load();
  }, [load]);

  const totalAssets = projects.reduce((sum, p) => sum + (p.summary?.photos ?? 0), 0);
  const totalReleased = projects.reduce((sum, p) => sum + (p.summary?.released ?? 0), 0);

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Storage Vault"
            subtitle="Live studio media vault usage across your PostgreSQL projects."
            icon={HardDrive}
            onToggleSidebar={toggleSidebar}
          >
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1200px] mx-auto space-y-6">
              {error && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-800 px-5 py-3 rounded-xl text-[13.5px]"
                >
                  {error}
                </div>
              )}

              {sub && (
                <div className="bg-white border border-ink/10 rounded-xl p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/50">
                        Cabmora Flow {sub.effective_plan_name} Storage Allowance
                      </div>
                      <div className="font-serif text-[26px] text-ink mt-1 tabular-nums">
                        {sub.usage.storage_gb_used.toFixed(2)} GB{' '}
                        <span className="text-[15px] font-sans text-ink/55">
                          of {sub.usage.storage_limit_gb} GB used ({sub.usage.storage_percent}%)
                        </span>
                      </div>
                    </div>
                    <Link
                      to="/billing?tab=subscription"
                      className="px-4 py-2 rounded-xl bg-forest text-white hover:bg-gold hover:text-ink text-[12px] font-semibold uppercase tracking-[0.12em] transition-colors"
                    >
                      Manage Plan & Storage
                    </Link>
                  </div>
                  <div className="h-2.5 rounded-full bg-ink/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        sub.usage.storage_percent > 90 ? 'bg-red-500' : 'bg-forest'
                      }`}
                      style={{ width: `${Math.min(100, sub.usage.storage_percent)}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white border border-ink/10 rounded-xl p-6">
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/50">
                    Active Project Vaults
                  </div>
                  <div className="font-serif text-[32px] text-ink mt-2 tabular-nums">
                    {loading ? '—' : projects.length}
                  </div>
                  <div className="text-[12.5px] text-ink/55 mt-1">
                    Synced with PostgreSQL projects
                  </div>
                </div>

                <div className="bg-white border border-ink/10 rounded-xl p-6">
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/50">
                    Total Media Assets
                  </div>
                  <div className="font-serif text-[32px] text-ink mt-2 tabular-nums">
                    {loading ? '—' : totalAssets}
                  </div>
                  <div className="text-[12.5px] text-ink/55 mt-1">
                    {totalReleased} released to clients
                  </div>
                </div>

                <div className="bg-white border border-ink/10 rounded-xl p-6">
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/50">
                    Vault Protection
                  </div>
                  <div className="font-serif text-[26px] text-ink mt-2 flex items-center gap-2">
                    <ShieldCheck size={22} className="text-emerald-600" /> Active
                  </div>
                  <div className="text-[12.5px] text-ink/55 mt-1">
                    Per-project watermarks & privacy enabled
                  </div>
                </div>
              </div>

              <div className="bg-white border border-ink/10 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-ink/10 flex items-center justify-between">
                  <h2 className="font-serif text-[20px] text-ink">Project Vault Breakdown</h2>
                  <Link
                    to="/projects"
                    className="text-[12.5px] text-gold-deep hover:underline font-medium"
                  >
                    Open Projects
                  </Link>
                </div>

                {loading ? (
                  <div className="p-10 text-center text-ink/50 text-[14px]">Loading…</div>
                ) : projects.length === 0 ? (
                  <div className="p-12 text-center space-y-2">
                    <Folder size={30} className="mx-auto text-ink/25" strokeWidth={1.3} />
                    <p className="text-[14px] text-ink/55">
                      No project vaults stored yet. Create a project to start storing deliverables.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-ink/10">
                    {projects.map((p) => (
                      <Link
                        key={p.id}
                        to={`/projects/${p.id}`}
                        className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-canvas/60 transition-colors"
                      >
                        <div>
                          <div className="font-medium text-[14.5px] text-ink">{p.title}</div>
                          <div className="text-[12px] text-ink/55">
                            {p.customer_name ?? 'Unassigned Client'} • {p.stage.replace(/_/g, ' ')}
                          </div>
                        </div>
                        <div className="text-[13px] text-ink/70 tabular-nums">
                          {p.summary?.photos ?? 0} asset(s) ({p.summary?.released ?? 0} released)
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </main>
        </>
      )}
    </PortalShell>
  );
}
