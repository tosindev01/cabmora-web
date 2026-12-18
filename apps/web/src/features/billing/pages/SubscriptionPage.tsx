import { Link } from 'react-router-dom';
import { CreditCard, ShieldCheck } from 'lucide-react';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { SubscriptionManagementPanel } from '../components/SubscriptionManagementPanel';

/**
 * Dedicated Creator Subscription Management section (/subscription).
 * Clearly separates the creator's active Cabmora Flow subscription and
 * available monthly/yearly plans from Client Billing & Invoices.
 */
export default function SubscriptionPage() {
  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Subscription"
            subtitle="Manage your active Cabmora Flow plan, switch between monthly and yearly billing, and monitor studio usage."
            icon={ShieldCheck}
            onToggleSidebar={toggleSidebar}
          >
            <Link
              to="/billing"
              className="px-3.5 py-2 rounded-lg border border-ink/15 bg-white text-[12px] font-semibold text-ink/80 hover:border-gold hover:text-ink transition-colors inline-flex items-center gap-1.5"
            >
              <CreditCard size={14} />
              <span>Client Billing &amp; Invoices</span>
            </Link>
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-5 sm:p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1240px] mx-auto">
              <SubscriptionManagementPanel />
            </div>
          </main>
        </>
      )}
    </PortalShell>
  );
}
