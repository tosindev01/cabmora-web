import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  FileVideo,
  FolderKanban,
  Handshake,
  History,
  Inbox,
  LayoutGrid,
  ListChecks,
  Loader2,
  MapPin,
  MessageSquare,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  ApiError,
  collaborateApi,
  creatorProjectsApi,
  type CollaborateDashboardDto,
  type CollaborationFileDto,
  type CollaborationPaymentDto,
  type CollaborationPaymentKind,
  type CollaborationPaymentMethod,
  type CollaborationPaymentStatus,
  type CollaborationStatus,
  type CollaborationSummaryDto,
  type CollaborationWorkspaceDto,
  type Project,
  type ResponsibilityItemDto,
} from '@cabmora/api-client';
import { Modal } from '@cabmora/ui';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { SubscriptionPlanBadgeIcon } from '@/shared/subscription/SubscriptionPlanBadgeIcon';

type TopTab =
  | 'overview'
  | 'requests'
  | 'collaborators'
  | 'shared_projects'
  | 'chats'
  | 'payments'
  | 'history';

type WorkspaceInnerTab = 'chat' | 'files' | 'responsibilities' | 'payment' | 'activity';

const STATUS_META: Record<
  CollaborationStatus,
  { label: string; badge: string; dot: string }
> = {
  pending_request: {
    label: 'Pending Request',
    badge: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
    dot: 'bg-amber-500',
  },
  accepted: {
    label: 'Accepted',
    badge: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
    dot: 'bg-sky-500',
  },
  in_progress: {
    label: 'In Progress',
    badge: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  awaiting_review: {
    label: 'Awaiting Review',
    badge: 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30',
    dot: 'bg-indigo-500',
  },
  completed: {
    label: 'Completed',
    badge: 'bg-teal-500/15 text-teal-700 border-teal-500/30',
    dot: 'bg-teal-500',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-ink/10 text-ink/60 border-ink/20',
    dot: 'bg-ink/40',
  },
};

const PAYMENT_STATUS_META: Record<
  CollaborationPaymentStatus,
  { label: string; badge: string }
> = {
  unpaid: {
    label: 'Unpaid',
    badge: 'bg-red-500/10 text-red-700 border-red-500/25',
  },
  deposit_paid: {
    label: 'Deposit Paid',
    badge: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
  },
  partially_paid: {
    label: 'Partially Paid',
    badge: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  },
  paid: {
    label: 'Paid',
    badge: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  },
};

const FILE_STATUS_META: Record<
  CollaborationFileDto['approval_status'],
  { label: string; badge: string }
> = {
  pending_review: {
    label: 'Pending Review',
    badge: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
  },
  approved: {
    label: 'Approved',
    badge: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  },
  revision_requested: {
    label: 'Revision Requested',
    badge: 'bg-red-500/15 text-red-700 border-red-500/30',
  },
};

function fmtMoney(minor: number, currency = 'GBP') {
  const sym = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
  return `${sym}${(minor / 100).toLocaleString('en-GB', {
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtMoneyPrecise(minor: number, currency = 'GBP') {
  const sym = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
  return `${sym}${(minor / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function fmtTime(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function fmtBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function padTwo(n: number) {
  return String(n).padStart(2, '0');
}

function CreatorAvatar({
  creator,
  size = 'md',
}: {
  creator: { name: string; avatar_url: string | null; initials: string };
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const dim =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
        ? 'h-8 w-8 text-xs'
        : size === 'lg'
          ? 'h-12 w-12 text-sm'
          : 'h-10 w-10 text-xs';
  if (creator.avatar_url) {
    return (
      <img
        src={creator.avatar_url}
        alt={creator.name}
        className={`${dim} shrink-0 rounded-full object-cover ring-2 ring-gold/30`}
      />
    );
  }
  return (
    <div
      className={`${dim} shrink-0 rounded-full bg-gold/20 text-gold-deep font-semibold flex items-center justify-center ring-2 ring-gold/30`}
    >
      {creator.initials}
    </div>
  );
}

function ProgressGauge({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          className="text-ink/10"
        />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="text-emerald-500 transition-all duration-500"
        />
      </svg>
      <span className="absolute text-sm font-bold text-ink">{clamped}%</span>
    </div>
  );
}

export default function CollaboratePage() {
  const { collabId: routeCollabId } = useParams<{ collabId?: string }>();
  const navigate = useNavigate();

  const [topTab, setTopTab] = useState<TopTab>('overview');
  const [innerTab, setInnerTab] = useState<WorkspaceInnerTab>('chat');

  const [dashboard, setDashboard] = useState<CollaborateDashboardDto | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(routeCollabId ?? null);
  const [workspace, setWorkspace] = useState<CollaborationWorkspaceDto | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);

  const [loading, setLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Chat composer
  const [chatText, setChatText] = useState('');
  const [chatFile, setChatFile] = useState<File | null>(null);
  const [sendingChat, setSendingChat] = useState(false);
  const chatInputFileRef = useRef<HTMLInputElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // File upload
  const [uploadCategory, setUploadCategory] = useState('Deliverables');
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);

  // Responsibility quick add
  const [newRespTitle, setNewRespTitle] = useState('');
  const [newRespAssignee, setNewRespAssignee] = useState<'lead' | 'collaborator' | 'both'>(
    'collaborator',
  );

  // Creator directory search
  const [creatorQuery, setCreatorQuery] = useState('');

  // New Collaboration Modal
  const [newOpen, setNewOpen] = useState(false);
  const [formCollabUserId, setFormCollabUserId] = useState('');
  const [formProjectId, setFormProjectId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formJobType, setFormJobType] = useState('Wedding Photography & Videography');
  const [formLeadRole, setFormLeadRole] = useState('Lead Creator');
  const [formCollabRole, setFormCollabRole] = useState('Second Shooter');
  const [formShootDate, setFormShootDate] = useState('');
  const [formShootTime, setFormShootTime] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formAgreedFee, setFormAgreedFee] = useState('250');
  const [formDeposit, setFormDeposit] = useState('100');
  const [formCurrency, setFormCurrency] = useState('GBP');
  const [formDescription, setFormDescription] = useState('');
  const [formInitialMsg, setFormInitialMsg] = useState('');
  const [formResponsibilities] = useState<string[]>([
    'Lead direction, client communication & final delivery',
    'Second camera coverage & raw/edited file uploads',
  ]);
  const [creatingCollab, setCreatingCollab] = useState(false);

  // Record Payment Modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payTargetCollab, setPayTargetCollab] = useState<CollaborationSummaryDto | null>(null);
  const [payKind, setPayKind] = useState<CollaborationPaymentKind>('deposit');
  const [payAmountMajor, setPayAmountMajor] = useState('');
  const [payMethod, setPayMethod] = useState<CollaborationPaymentMethod>('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  // Revision Modal
  const [revisionFile, setRevisionFile] = useState<CollaborationFileDto | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Action busy tracker
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [dash, projPage] = await Promise.all([
          collaborateApi.getDashboard(),
          creatorProjectsApi.listProjects({ limit: 100, offset: 0 }).catch(() => ({
            items: [] as Project[],
            total: 0,
            limit: 100,
            offset: 0,
          })),
        ]);
        setDashboard(dash);
        setProjects(projPage.items);
        setSelectedId((prev) => {
          if (routeCollabId && dash.collaborations.some((c) => c.id === routeCollabId)) {
            return routeCollabId;
          }
          if (prev && dash.collaborations.some((c) => c.id === prev)) {
            return prev;
          }
          return dash.collaborations[0]?.id ?? null;
        });
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Could not load collaborations.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [routeCollabId],
  );

  const loadWorkspace = useCallback(async (id: string, silent = false) => {
    if (!silent) setWorkspaceLoading(true);
    try {
      const ws = await collaborateApi.getWorkspace(id);
      setWorkspace(ws);
    } catch (err) {
      if (!silent) {
        setError(err instanceof ApiError ? err.message : 'Could not load collaboration workspace.');
      }
    } finally {
      if (!silent) setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    void loadDashboard(false);
  }, [loadDashboard]);

  useEffect(() => {
    if (routeCollabId) {
      setSelectedId(routeCollabId);
    }
  }, [routeCollabId]);

  useEffect(() => {
    if (!selectedId) {
      setWorkspace(null);
      return;
    }
    void loadWorkspace(selectedId, false);
  }, [selectedId, loadWorkspace]);

  // Mark messages read when viewing chat
  useEffect(() => {
    if (!selectedId) return;
    if (topTab === 'chats' || (topTab === 'overview' && innerTab === 'chat')) {
      if ((workspace?.collaboration.unread_messages ?? 0) > 0) {
        void collaborateApi.markMessagesRead(selectedId).then(() => {
          void loadDashboard(true);
        });
      }
    }
  }, [selectedId, topTab, innerTab, workspace?.collaboration.unread_messages, loadDashboard]);

  // Background refresh every 12s for live updates
  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadDashboard(true);
      if (selectedId) {
        void loadWorkspace(selectedId, true);
      }
    }, 12000);
    return () => window.clearInterval(timer);
  }, [loadDashboard, loadWorkspace, selectedId]);

  const selectCollaboration = (id: string, switchToOverview = false) => {
    setSelectedId(id);
    if (switchToOverview) setTopTab('overview');
    if (routeCollabId !== id) {
      navigate(`/collaborate/${id}`, { replace: true });
    }
  };

  const openNewCollabModal = (prefillCreatorId?: string) => {
    setFormCollabUserId(prefillCreatorId ?? dashboard?.directory[0]?.id ?? '');
    setFormProjectId('');
    setFormTitle('');
    setFormJobType('Wedding Photography & Videography');
    setFormLeadRole('Lead Creator');
    setFormCollabRole('Second Shooter');
    setFormShootDate('');
    setFormShootTime('10:00 AM');
    setFormLocation('');
    setFormAgreedFee('250');
    setFormDeposit('100');
    setFormCurrency('GBP');
    setFormDescription('');
    setFormInitialMsg('');
    setNewOpen(true);
  };

  const handleLinkProjectChange = (pid: string) => {
    setFormProjectId(pid);
    const proj = projects.find((p) => p.id === pid);
    if (proj) {
      if (!formTitle.trim()) setFormTitle(proj.title);
      if (proj.event_type) setFormJobType(`${proj.event_type} Coverage`);
      if (proj.location) setFormLocation(proj.location);
      if (proj.event_date) {
        setFormShootDate(fmtDate(proj.event_date));
      }
      if (proj.currency) setFormCurrency(proj.currency);
    }
  };

  const handleCreateCollaboration = async (e: FormEvent) => {
    e.preventDefault();
    if (!formCollabUserId || !formTitle.trim()) return;
    setCreatingCollab(true);
    setError(null);
    try {
      const agreedMinor = Math.max(0, Math.round(Number(formAgreedFee || 0) * 100));
      const depositMinor = Math.max(0, Math.round(Number(formDeposit || 0) * 100));
      const responsibilities: ResponsibilityItemDto[] = formResponsibilities
        .map((t) => t.trim())
        .filter(Boolean)
        .map((title, idx) => ({
          id: `resp-${idx + 1}`,
          title,
          assignee: idx === 0 ? 'lead' : 'collaborator',
          done: false,
        }));

      const created = await collaborateApi.createCollaboration({
        collaborator_id: formCollabUserId,
        project_id: formProjectId || null,
        title: formTitle.trim(),
        job_type: formJobType.trim() || 'Photography & Videography',
        description: formDescription.trim(),
        lead_role: formLeadRole.trim() || 'Lead Creator',
        collaborator_role: formCollabRole.trim() || 'Second Shooter',
        responsibilities,
        shoot_date: formShootDate.trim(),
        shoot_time: formShootTime.trim(),
        location: formLocation.trim(),
        agreed_fee_minor: agreedMinor,
        deposit_amount_minor: depositMinor,
        currency: formCurrency || 'GBP',
        initial_message: formInitialMsg.trim(),
      });
      setNewOpen(false);
      await loadDashboard(true);
      selectCollaboration(created.id, true);
      showToast(`Collaboration request sent to ${created.collaborator.name}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send collaboration request.');
    } finally {
      setCreatingCollab(false);
    }
  };

  const handleRespond = async (collabId: string, action: 'accept' | 'decline') => {
    setBusyAction(`${action}-${collabId}`);
    setError(null);
    try {
      const ws = await collaborateApi.respondToCollaboration(collabId, action);
      setWorkspace(ws);
      await loadDashboard(true);
      if (action === 'accept') {
        selectCollaboration(collabId, true);
        setInnerTab('chat');
        showToast('Collaboration accepted! Private chat and shared project workspace created.');
      } else {
        showToast('Collaboration request declined.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not respond to request.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStatusChange = async (collabId: string, nextStatus: CollaborationStatus) => {
    setBusyAction(`status-${collabId}`);
    setError(null);
    try {
      const ws = await collaborateApi.updateCollaboration(collabId, { status: nextStatus });
      setWorkspace(ws);
      await loadDashboard(true);
      showToast(`Status updated to ${STATUS_META[nextStatus].label}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleResponsibility = async (itemId: string) => {
    if (!workspace) return;
    const updated = workspace.collaboration.responsibilities.map((r) =>
      r.id === itemId ? { ...r, done: !r.done } : r,
    );
    try {
      const ws = await collaborateApi.updateCollaboration(workspace.collaboration.id, {
        responsibilities: updated,
      });
      setWorkspace(ws);
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update responsibility.');
    }
  };

  const handleAddResponsibility = async (e: FormEvent) => {
    e.preventDefault();
    if (!workspace || !newRespTitle.trim()) return;
    const next: ResponsibilityItemDto[] = [
      ...workspace.collaboration.responsibilities,
      {
        id: `resp-${Date.now()}`,
        title: newRespTitle.trim(),
        assignee: newRespAssignee,
        done: false,
      },
    ];
    try {
      const ws = await collaborateApi.updateCollaboration(workspace.collaboration.id, {
        responsibilities: next,
      });
      setWorkspace(ws);
      setNewRespTitle('');
      await loadDashboard(true);
      showToast('Responsibility added.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add responsibility.');
    }
  };

  const handleDeleteResponsibility = async (itemId: string) => {
    if (!workspace) return;
    const next = workspace.collaboration.responsibilities.filter((r) => r.id !== itemId);
    try {
      const ws = await collaborateApi.updateCollaboration(workspace.collaboration.id, {
        responsibilities: next,
      });
      setWorkspace(ws);
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove responsibility.');
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || (!chatText.trim() && !chatFile)) return;
    setSendingChat(true);
    setError(null);
    try {
      const msg = await collaborateApi.sendMessage(selectedId, chatText.trim(), chatFile);
      setWorkspace((prev) =>
        prev ? { ...prev, messages: [...prev.messages, msg] } : prev,
      );
      setChatText('');
      setChatFile(null);
      if (chatInputFileRef.current) chatInputFileRef.current.value = '';
      window.setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send message.');
    } finally {
      setSendingChat(false);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!selectedId || !files || files.length === 0) return;
    setUploadingFile(true);
    setError(null);
    try {
      for (const f of Array.from(files)) {
        await collaborateApi.uploadFile(selectedId, f, uploadCategory);
      }
      await Promise.all([loadWorkspace(selectedId, true), loadDashboard(true)]);
      showToast(
        files.length === 1
          ? `Uploaded ${files[0].name} to Storage Vault.`
          : `Uploaded ${files.length} files to Storage Vault.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not upload file.');
    } finally {
      setUploadingFile(false);
      if (fileUploadInputRef.current) fileUploadInputRef.current.value = '';
    }
  };

  const handleApproveFile = async (file: CollaborationFileDto) => {
    if (!selectedId) return;
    setBusyAction(`approve-${file.id}`);
    setError(null);
    try {
      await collaborateApi.reviewFile(selectedId, file.id, 'approve');
      await Promise.all([loadWorkspace(selectedId, true), loadDashboard(true)]);
      showToast(`Approved "${file.filename}". Ready to release to client.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not approve file.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitRevision = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || !revisionFile) return;
    setSubmittingReview(true);
    setError(null);
    try {
      await collaborateApi.reviewFile(
        selectedId,
        revisionFile.id,
        'request_revision',
        revisionNote.trim() || 'Please revise and re-upload.',
      );
      setRevisionFile(null);
      setRevisionNote('');
      await Promise.all([loadWorkspace(selectedId, true), loadDashboard(true)]);
      showToast('Revision requested and logged in workspace.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not request revision.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleReleaseFile = async (file: CollaborationFileDto) => {
    if (!selectedId) return;
    setBusyAction(`release-${file.id}`);
    setError(null);
    try {
      await collaborateApi.releaseFileToClient(selectedId, file.id);
      await Promise.all([loadWorkspace(selectedId, true), loadDashboard(true)]);
      showToast(`"${file.filename}" released to the shared client gallery.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not release file.');
    } finally {
      setBusyAction(null);
    }
  };

  const openPaymentModal = (
    collab: CollaborationSummaryDto,
    kind: CollaborationPaymentKind,
  ) => {
    setPayTargetCollab(collab);
    setPayKind(kind);
    let suggestedMinor = collab.balance_due_minor;
    if (kind === 'deposit') {
      suggestedMinor =
        collab.deposit_amount_minor > 0
          ? collab.deposit_amount_minor
          : Math.round(collab.agreed_fee_minor * 0.4);
    } else if (kind === 'full') {
      suggestedMinor = collab.agreed_fee_minor;
    }
    setPayAmountMajor(suggestedMinor > 0 ? (suggestedMinor / 100).toFixed(2) : '');
    setPayMethod('bank_transfer');
    setPayRef('');
    setPayNote('');
    setPayModalOpen(true);
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payTargetCollab || !payAmountMajor) return;
    const minor = Math.round(Number(payAmountMajor) * 100);
    if (!Number.isFinite(minor) || minor <= 0) return;
    setSubmittingPay(true);
    setError(null);
    try {
      await collaborateApi.recordPayment(payTargetCollab.id, {
        kind: payKind,
        amount_minor: minor,
        method: payMethod,
        reference: payRef.trim(),
        note: payNote.trim(),
      });
      setPayModalOpen(false);
      await Promise.all([
        loadDashboard(true),
        selectedId ? loadWorkspace(selectedId, true) : Promise.resolve(),
      ]);
      showToast('Payment recorded and synced with Billing & Reports.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record payment.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleAcceptPayment = async (payment: CollaborationPaymentDto) => {
    setBusyAction(`accept-pay-${payment.id}`);
    setError(null);
    try {
      await collaborateApi.acceptPayment(payment.collaboration_id, payment.id);
      await Promise.all([
        loadDashboard(true),
        selectedId ? loadWorkspace(selectedId, true) : Promise.resolve(),
      ]);
      showToast(`Confirmed receipt of ${fmtMoneyPrecise(payment.amount_minor, payment.currency)}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not confirm payment.');
    } finally {
      setBusyAction(null);
    }
  };

  const collaborations = dashboard?.collaborations ?? [];
  const activeCollab = workspace?.collaboration ?? collaborations.find((c) => c.id === selectedId) ?? null;

  const incomingRequests = useMemo(
    () =>
      collaborations.filter(
        (c) => c.status === 'pending_request' && c.viewer_role === 'collaborator',
      ),
    [collaborations],
  );
  const outgoingRequests = useMemo(
    () =>
      collaborations.filter((c) => c.status === 'pending_request' && c.viewer_role === 'lead'),
    [collaborations],
  );
  const historyCollabs = useMemo(
    () => collaborations.filter((c) => c.status === 'completed' || c.status === 'cancelled'),
    [collaborations],
  );
  const sharedProjectCollabs = useMemo(
    () => collaborations.filter((c) => Boolean(c.project_id) || c.status !== 'cancelled'),
    [collaborations],
  );
  const totalUnreadChats = useMemo(
    () => collaborations.reduce((sum, c) => sum + (c.unread_messages || 0), 0),
    [collaborations],
  );
  const filteredDirectory = useMemo(() => {
    const list = dashboard?.directory ?? [];
    const q = creatorQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) =>
      `${c.name} ${c.studio_name} ${c.handle} ${c.specialty} ${c.location} ${c.email}`
        .toLowerCase()
        .includes(q),
    );
  }, [dashboard?.directory, creatorQuery]);

  const kpi = dashboard?.summary;

  const TOP_TABS: Array<{ id: TopTab; label: string; icon: typeof LayoutGrid; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    {
      id: 'requests',
      label: 'Requests',
      icon: Inbox,
      badge: (kpi?.pending_requests ?? 0) > 0 ? kpi?.pending_requests : undefined,
    },
    { id: 'collaborators', label: 'My Collaborators', icon: Users },
    { id: 'shared_projects', label: 'Shared Projects', icon: FolderKanban },
    {
      id: 'chats',
      label: 'Collaboration Chats',
      icon: MessageSquare,
      badge: totalUnreadChats > 0 ? totalUnreadChats : undefined,
    },
    { id: 'payments', label: 'Earnings & Payments', icon: Wallet },
    { id: 'history', label: 'History', icon: History },
  ];

  const isLeadOfActive = activeCollab?.viewer_role === 'lead';
  const partnerOfActive = activeCollab
    ? activeCollab.viewer_role === 'lead'
      ? activeCollab.collaborator
      : activeCollab.lead_creator
    : null;

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Collaborate"
            subtitle="Find, manage and grow your creator partnerships."
            icon={Handshake}
            onToggleSidebar={toggleSidebar}
          >
            <button
              type="button"
              onClick={() => openNewCollabModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0F1B14] shadow-sm hover:bg-gold/90 transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New Collaboration</span>
              <span className="sm:hidden">New</span>
            </button>
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 overflow-y-auto">
            <div className="px-4 sm:px-6 lg:px-8 py-5 space-y-5 max-w-[1600px] mx-auto">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl bg-ink text-white px-4 py-3 text-sm font-medium shadow-xl border border-gold/30">
            <CheckCircle2 className="h-4 w-4 text-gold shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-xs font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ── 4 Top KPI Summary Cards ─────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setTopTab('overview')}
            className="text-left rounded-2xl border border-ink/10 bg-white p-4 sm:p-5 shadow-sm hover:border-gold/50 transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600">
                <Users className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                Live
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-display font-bold text-ink tracking-tight">
              {padTwo(kpi?.active_collaborations ?? 0)}
            </div>
            <div className="mt-1 text-xs font-medium text-ink/60">Active Collaborations</div>
          </button>

          <button
            type="button"
            onClick={() => setTopTab('requests')}
            className="text-left rounded-2xl border border-ink/10 bg-white p-4 sm:p-5 shadow-sm hover:border-gold/50 transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gold/20 text-gold-deep">
                <Clock className="h-4 w-4" />
              </span>
              {(kpi?.pending_requests ?? 0) > 0 && (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                  Action
                </span>
              )}
            </div>
            <div className="text-2xl sm:text-3xl font-display font-bold text-ink tracking-tight">
              {padTwo(kpi?.pending_requests ?? 0)}
            </div>
            <div className="mt-1 text-xs font-medium text-ink/60">Pending Requests</div>
          </button>

          <button
            type="button"
            onClick={() => setTopTab('history')}
            className="text-left rounded-2xl border border-ink/10 bg-white p-4 sm:p-5 shadow-sm hover:border-gold/50 transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-teal-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                Delivered
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-display font-bold text-ink tracking-tight">
              {padTwo(kpi?.completed_jobs ?? 0)}
            </div>
            <div className="mt-1 text-xs font-medium text-ink/60">Completed Jobs</div>
          </button>

          <button
            type="button"
            onClick={() => setTopTab('payments')}
            className="text-left rounded-2xl border border-ink/10 bg-white p-4 sm:p-5 shadow-sm hover:border-gold/50 transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600">
                <Wallet className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                Synced to Billing
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-display font-bold text-ink tracking-tight">
              {fmtMoney(kpi?.collaboration_income_minor ?? 0, kpi?.currency ?? 'GBP')}
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-xs font-medium text-ink/60">
              <span>Collaboration Income</span>
              {(kpi?.collaboration_expenses_minor ?? 0) > 0 && (
                <span className="text-[11px] text-ink/50">
                  Paid out: {fmtMoney(kpi?.collaboration_expenses_minor ?? 0, kpi?.currency ?? 'GBP')}
                </span>
              )}
            </div>
          </button>
        </div>

        {/* ── 7 Top Navigation Pill Tabs ──────────────────────────────────── */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {TOP_TABS.map((t) => {
            const Icon = t.icon;
            const active = topTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTopTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-gold text-[#0F1B14] shadow-sm'
                    : 'bg-white text-ink/70 border border-ink/10 hover:border-gold/40 hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                      active ? 'bg-[#0F1B14]/15 text-[#0F1B14]' : 'bg-gold text-[#0F1B14]'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ── Loading State ───────────────────────────────────────────────── */}
        {loading && !dashboard ? (
          <div className="rounded-2xl border border-ink/10 bg-white p-12 flex flex-col items-center justify-center text-ink/60 gap-3">
            <Loader2 className="h-7 w-7 animate-spin text-gold" />
            <p className="text-sm font-medium">Loading creator collaborations…</p>
          </div>
        ) : null}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 1: OVERVIEW (3-Column Master Workspace matching UI reference)
           ══════════════════════════════════════════════════════════════════ */}
        {!loading && topTab === 'overview' && (
          <>
            {collaborations.length === 0 ? (
              <div className="rounded-2xl border border-ink/10 bg-white p-10 text-center space-y-4">
                <div className="mx-auto h-14 w-14 rounded-2xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold-deep">
                  <Handshake className="h-7 w-7" />
                </div>
                <div className="max-w-md mx-auto space-y-1.5">
                  <h2 className="font-display text-xl font-bold text-ink">
                    Start Your First Creator Collaboration
                  </h2>
                  <p className="text-sm text-ink/65">
                    Invite a second shooter, videographer, or editor onto any studio project. Share
                    the same project without duplicates, chat privately, approve files before client
                    release, and track deposits & balances directly in Billing.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => openNewCollabModal()}
                    className="inline-flex items-center gap-2 rounded-xl bg-gold px-5 py-2.5 text-sm font-semibold text-[#0F1B14] hover:bg-gold/90 transition-all cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    New Collaboration
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopTab('collaborators')}
                    className="inline-flex items-center gap-2 rounded-xl border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold text-ink hover:border-gold/50 transition-all cursor-pointer"
                  >
                    <Users className="h-4 w-4" />
                    Browse Cabmora Creators
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* ── LEFT COLUMN: Your Collaborations ── */}
                <div className="lg:col-span-3 rounded-2xl border border-ink/10 bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-ink">Your Collaborations</h2>
                    <button
                      type="button"
                      onClick={() => setTopTab('shared_projects')}
                      className="text-xs font-semibold text-gold-deep hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      View All <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-0.5">
                    {collaborations.map((c) => {
                      const isSelected = c.id === activeCollab?.id;
                      const st = STATUS_META[c.status] ?? STATUS_META.pending_request;
                      const other = c.viewer_role === 'lead' ? c.collaborator : c.lead_creator;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => selectCollaboration(c.id)}
                          className={`w-full text-left rounded-xl p-2.5 border transition-all flex items-center gap-3 cursor-pointer ${
                            isSelected
                              ? 'border-gold bg-gold/10 ring-1 ring-gold/40 shadow-sm'
                              : 'border-ink/10 bg-canvas/40 hover:border-gold/40'
                          }`}
                        >
                          {c.cover_url ? (
                            <img
                              src={c.cover_url}
                              alt={c.title}
                              className="h-14 w-14 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="h-14 w-14 shrink-0 rounded-lg bg-gold/15 border border-gold/25 flex items-center justify-center text-gold-deep">
                              <Handshake className="h-5 w-5" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold text-ink truncate">{c.title}</span>
                              <ChevronRight className="h-3.5 w-3.5 text-ink/40 shrink-0" />
                            </div>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                            >
                              {st.label}
                            </span>
                            <div className="flex items-center gap-1.5 text-[11px] text-ink/65 truncate">
                              <div className="flex -space-x-1.5">
                                <CreatorAvatar creator={c.lead_creator} size="xs" />
                                <CreatorAvatar creator={c.collaborator} size="xs" />
                              </div>
                              <span className="truncate">You + {other.name}</span>
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-ink/50 truncate">
                              <Calendar className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                {c.shoot_date || 'Date TBD'}
                                {c.location ? ` • ${c.location}` : ''}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ── CENTER COLUMN: Active Collaboration Workspace ── */}
                <div className="lg:col-span-6 rounded-2xl border border-ink/10 bg-white overflow-hidden">
                  {workspaceLoading && !workspace ? (
                    <div className="p-12 flex items-center justify-center text-ink/60 gap-2">
                      <Loader2 className="h-5 w-5 animate-spin text-gold" />
                      <span className="text-sm">Opening workspace…</span>
                    </div>
                  ) : activeCollab ? (
                    <>
                      {/* Pending incoming request accept/decline banner */}
                      {activeCollab.status === 'pending_request' &&
                        activeCollab.viewer_role === 'collaborator' && (
                          <div className="bg-amber-500/15 border-b border-amber-500/30 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-bold text-amber-800 uppercase tracking-wide">
                                Collaboration Invitation
                              </p>
                              <p className="text-xs text-ink/80 mt-0.5">
                                {activeCollab.lead_creator.name} invited you as{' '}
                                <strong>{activeCollab.collaborator_role}</strong> for{' '}
                                <strong>
                                  {fmtMoney(activeCollab.agreed_fee_minor, activeCollab.currency)}
                                </strong>
                                .
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => handleRespond(activeCollab.id, 'accept')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Accept & Open Workspace
                              </button>
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => handleRespond(activeCollab.id, 'decline')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" />
                                Decline
                              </button>
                            </div>
                          </div>
                        )}

                      {/* Workspace Top Header */}
                      <div className="p-5 space-y-4 border-b border-ink/10">
                        <div className="flex flex-col sm:flex-row gap-4">
                          {activeCollab.cover_url ? (
                            <img
                              src={activeCollab.cover_url}
                              alt={activeCollab.title}
                              className="h-28 w-full sm:w-36 shrink-0 rounded-xl object-cover border border-ink/10"
                            />
                          ) : (
                            <div className="h-28 w-full sm:w-36 shrink-0 rounded-xl bg-gradient-to-br from-gold/25 via-gold/10 to-emerald-500/10 border border-gold/25 flex flex-col items-center justify-center text-gold-deep gap-1">
                              <Handshake className="h-7 w-7" />
                              <span className="text-[10px] font-semibold uppercase tracking-wider">
                                Shared Studio
                              </span>
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h2 className="font-display text-lg sm:text-xl font-bold text-ink">
                                    {activeCollab.title}
                                  </h2>
                                  <span
                                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                      (
                                        STATUS_META[activeCollab.status] ??
                                        STATUS_META.pending_request
                                      ).badge
                                    }`}
                                  >
                                    {(
                                      STATUS_META[activeCollab.status] ??
                                      STATUS_META.pending_request
                                    ).label}
                                  </span>
                                </div>
                                <p className="text-xs text-ink/60 mt-0.5">
                                  {activeCollab.job_type}
                                  {activeCollab.project_id && (
                                    <>
                                      {' · '}
                                      <Link
                                        to={`/projects/${activeCollab.project_id}`}
                                        className="font-semibold text-gold-deep hover:underline inline-flex items-center gap-0.5"
                                      >
                                        Shared Project <ExternalLink className="h-3 w-3" />
                                      </Link>
                                    </>
                                  )}
                                </p>
                              </div>

                              {/* Status selector */}
                              {activeCollab.status !== 'pending_request' && (
                                <select
                                  value={activeCollab.status}
                                  disabled={busyAction !== null}
                                  onChange={(e) =>
                                    void handleStatusChange(
                                      activeCollab.id,
                                      e.target.value as CollaborationStatus,
                                    )
                                  }
                                  aria-label="Collaboration Status"
                                  className="rounded-lg border border-ink/15 bg-canvas/50 px-2.5 py-1.5 text-xs font-semibold text-ink focus:border-gold focus:outline-none"
                                >
                                  <option value="accepted">Accepted</option>
                                  <option value="in_progress">In Progress</option>
                                  <option value="awaiting_review">Awaiting Review</option>
                                  {isLeadOfActive && <option value="completed">Completed</option>}
                                  {isLeadOfActive && <option value="cancelled">Cancelled</option>}
                                </select>
                              )}
                            </div>

                            {/* Lead Creator ⇄ Collaborator Strip */}
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                              <div className="flex items-center gap-2.5">
                                <CreatorAvatar creator={activeCollab.lead_creator} size="md" />
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-ink">
                                      {activeCollab.lead_creator.name}
                                    </span>
                                    <SubscriptionPlanBadgeIcon
                                      planCode={activeCollab.lead_creator.subscription_plan_code}
                                      variant="icon"
                                      size="sm"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[11px] text-ink/60">
                                      ({activeCollab.lead_role})
                                    </span>
                                    <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-[#0F1B14]">
                                      Owner
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <ArrowLeftRight className="h-4 w-4 text-ink/40 shrink-0" />

                              <div className="flex items-center gap-2.5">
                                <CreatorAvatar creator={activeCollab.collaborator} size="md" />
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-ink">
                                      {activeCollab.collaborator.name}
                                    </span>
                                    <SubscriptionPlanBadgeIcon
                                      planCode={activeCollab.collaborator.subscription_plan_code}
                                      variant="icon"
                                      size="sm"
                                    />
                                  </div>
                                  <div className="text-[11px] text-ink/60 mt-0.5">
                                    ({activeCollab.collaborator_role})
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Metadata Strip: Shoot Date | Location | Agreed Payment */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-ink/10 bg-canvas/50 p-3">
                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-lg bg-white border border-ink/10 flex items-center justify-center text-ink/70 shrink-0">
                              <Calendar className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[10px] uppercase tracking-wider font-semibold text-ink/50">
                                Shoot Date
                              </div>
                              <div className="text-xs font-bold text-ink truncate">
                                {activeCollab.shoot_date || 'Date TBD'}
                                {activeCollab.shoot_time ? ` · ${activeCollab.shoot_time}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-lg bg-white border border-ink/10 flex items-center justify-center text-ink/70 shrink-0">
                              <MapPin className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[10px] uppercase tracking-wider font-semibold text-ink/50">
                                Location
                              </div>
                              <div className="text-xs font-bold text-ink truncate">
                                {activeCollab.location || 'Location TBD'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-lg bg-white border border-ink/10 flex items-center justify-center text-ink/70 shrink-0">
                              <CreditCard className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[10px] uppercase tracking-wider font-semibold text-ink/50">
                                Agreed Payment
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-ink">
                                  {fmtMoney(activeCollab.agreed_fee_minor, activeCollab.currency)}
                                </span>
                                <span
                                  className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                                    PAYMENT_STATUS_META[activeCollab.payment_status].badge
                                  }`}
                                >
                                  {PAYMENT_STATUS_META[activeCollab.payment_status].label}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {activeCollab.description && (
                          <p className="text-xs text-ink/70 leading-relaxed">
                            {activeCollab.description}
                          </p>
                        )}
                      </div>

                      {/* 5 Inner Workspace Tabs */}
                      <div className="flex items-center gap-1 overflow-x-auto border-b border-ink/10 px-4">
                        {(
                          [
                            {
                              id: 'chat',
                              label: 'Chat',
                              badge:
                                activeCollab.unread_messages > 0
                                  ? activeCollab.unread_messages
                                  : undefined,
                            },
                            {
                              id: 'files',
                              label: 'Project Files',
                              badge:
                                activeCollab.files_total > 0 ? activeCollab.files_total : undefined,
                            },
                            { id: 'responsibilities', label: 'Responsibilities' },
                            { id: 'payment', label: 'Payment' },
                            { id: 'activity', label: 'Activity' },
                          ] as Array<{ id: WorkspaceInnerTab; label: string; badge?: number }>
                        ).map((tab) => {
                          const isAct = innerTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setInnerTab(tab.id)}
                              className={`relative shrink-0 px-3.5 py-3 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                                isAct ? 'text-ink' : 'text-ink/55 hover:text-ink'
                              }`}
                            >
                              <span>{tab.label}</span>
                              {tab.badge !== undefined && (
                                <span className="rounded-full bg-gold/20 text-gold-deep px-1.5 py-0.5 text-[10px] font-bold">
                                  {tab.badge}
                                </span>
                              )}
                              {isAct && (
                                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-gold" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* ── INNER TAB: PRIVATE CHAT ── */}
                      {innerTab === 'chat' && (
                        <div className="flex flex-col h-[400px]">
                          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-canvas/30">
                            {(workspace?.messages ?? []).length === 0 ? (
                              <div className="h-full flex flex-col items-center justify-center text-center text-ink/50 gap-2 py-8">
                                <MessageSquare className="h-7 w-7 text-gold/70" />
                                <p className="text-xs font-medium">
                                  Private creator-to-creator chat with {partnerOfActive?.name}.
                                </p>
                                <p className="text-[11px] text-ink/45">
                                  Separate from Client Messages — coordinate call times, gear, and
                                  uploads here.
                                </p>
                              </div>
                            ) : (
                              (workspace?.messages ?? []).map((m) => (
                                <div
                                  key={m.id}
                                  className={`flex items-end gap-2.5 ${
                                    m.is_me ? 'justify-end' : 'justify-start'
                                  }`}
                                >
                                  {!m.is_me && (
                                    <CreatorAvatar
                                      creator={{
                                        name: m.sender_name,
                                        avatar_url: m.sender_avatar_url,
                                        initials: m.sender_initials,
                                      }}
                                      size="sm"
                                    />
                                  )}
                                  <div
                                    className={`max-w-[78%] space-y-1 ${
                                      m.is_me ? 'items-end flex flex-col' : ''
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 text-[10px] text-ink/50 px-1">
                                      <span className="font-semibold">
                                        {m.is_me ? 'You' : m.sender_name}
                                      </span>
                                      <span>{fmtTime(m.created_at)}</span>
                                    </div>
                                    <div
                                      className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                                        m.is_me
                                          ? 'bg-emerald-700 text-white rounded-br-sm'
                                          : 'bg-white border border-ink/10 text-ink rounded-bl-sm'
                                      }`}
                                    >
                                      {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                                      {m.attachment_url && (
                                        <a
                                          href={m.attachment_url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className={`mt-1.5 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold underline ${
                                            m.is_me
                                              ? 'bg-white/15 text-white'
                                              : 'bg-canvas text-ink'
                                          }`}
                                        >
                                          <Paperclip className="h-3 w-3" />
                                          {m.attachment_filename || 'Attachment'}
                                        </a>
                                      )}
                                      {m.is_me && (
                                        <div className="flex justify-end mt-1">
                                          <CheckCheck className="h-3.5 w-3.5 text-emerald-200" />
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))
                            )}
                            <div ref={chatBottomRef} />
                          </div>

                          <form
                            onSubmit={handleSendChat}
                            className="border-t border-ink/10 p-3 bg-white flex items-center gap-2"
                          >
                            <input
                              ref={chatInputFileRef}
                              type="file"
                              className="hidden"
                              onChange={(e) => setChatFile(e.target.files?.[0] ?? null)}
                            />
                            <button
                              type="button"
                              onClick={() => chatInputFileRef.current?.click()}
                              title="Attach file"
                              className="h-9 w-9 shrink-0 rounded-xl border border-ink/15 flex items-center justify-center text-ink/65 hover:border-gold hover:text-ink cursor-pointer"
                            >
                              <Paperclip className="h-4 w-4" />
                            </button>
                            <div className="flex-1 min-w-0">
                              {chatFile && (
                                <div className="mb-1 inline-flex items-center gap-1.5 rounded-md bg-gold/15 px-2 py-0.5 text-[11px] text-ink">
                                  <span className="truncate max-w-[180px]">{chatFile.name}</span>
                                  <button
                                    type="button"
                                    onClick={() => setChatFile(null)}
                                    className="cursor-pointer"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                              <input
                                type="text"
                                value={chatText}
                                onChange={(e) => setChatText(e.target.value)}
                                placeholder="Type a message..."
                                className="w-full rounded-xl border border-ink/15 bg-canvas/40 px-3.5 py-2 text-xs text-ink placeholder:text-ink/40 focus:border-gold focus:outline-none"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={sendingChat || (!chatText.trim() && !chatFile)}
                              className="h-9 px-3.5 shrink-0 rounded-xl bg-gold text-[#0F1B14] font-semibold text-xs inline-flex items-center justify-center gap-1.5 hover:bg-gold/90 disabled:opacity-45 cursor-pointer"
                            >
                              {sendingChat ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Send className="h-4 w-4" />
                              )}
                            </button>
                          </form>
                        </div>
                      )}

                      {/* ── INNER TAB: PROJECT FILES (Storage Vault + Approval Gate) ── */}
                      {innerTab === 'files' && (
                        <div className="p-4 space-y-4">
                          <div className="rounded-xl border border-dashed border-gold/40 bg-gold/5 p-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-xs font-bold text-ink">
                                Upload Assigned Deliverables (Storage Vault)
                              </p>
                              <p className="text-[11px] text-ink/60">
                                Both creators upload to the same shared workspace. Only files
                                approved by the Lead Creator can be released to the client.
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                value={uploadCategory}
                                onChange={(e) => setUploadCategory(e.target.value)}
                                className="rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-xs font-medium text-ink"
                              >
                                <option value="Deliverables">Deliverables</option>
                                <option value="RAW / Originals">RAW / Originals</option>
                                <option value="Edited Photos">Edited Photos</option>
                                <option value="Video Clips">Video Clips</option>
                                <option value="Audio / LUTs">Audio / LUTs</option>
                              </select>
                              <input
                                ref={fileUploadInputRef}
                                type="file"
                                multiple
                                accept="image/*,video/*,.pdf,.zip"
                                className="hidden"
                                onChange={handleFileUpload}
                              />
                              <button
                                type="button"
                                disabled={uploadingFile}
                                onClick={() => fileUploadInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3 py-1.5 text-xs font-semibold text-[#0F1B14] hover:bg-gold/90 cursor-pointer disabled:opacity-50"
                              >
                                {uploadingFile ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Upload className="h-3.5 w-3.5" />
                                )}
                                Upload Files
                              </button>
                            </div>
                          </div>

                          {(workspace?.files ?? []).length === 0 ? (
                            <div className="py-10 text-center text-ink/55 space-y-1.5">
                              <FileImage className="h-8 w-8 mx-auto text-gold/70" />
                              <p className="text-xs font-semibold text-ink">No files uploaded yet</p>
                              <p className="text-[11px]">
                                Upload photos or videos here to submit them for review and client
                                release.
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
                              {(workspace?.files ?? []).map((f) => {
                                const isImg = (f.content_type || '').startsWith('image/');
                                const isVid = (f.content_type || '').startsWith('video/');
                                const fMeta = FILE_STATUS_META[f.approval_status];
                                return (
                                  <div
                                    key={f.id}
                                    className="rounded-xl border border-ink/10 bg-canvas/40 p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                                  >
                                    <div className="h-14 w-14 shrink-0 rounded-lg overflow-hidden bg-ink/5 border border-ink/10 flex items-center justify-center">
                                      {isImg && f.url ? (
                                        <img
                                          src={f.url}
                                          alt={f.filename}
                                          className="h-full w-full object-cover"
                                        />
                                      ) : isVid ? (
                                        <FileVideo className="h-6 w-6 text-gold-deep" />
                                      ) : (
                                        <FileText className="h-6 w-6 text-ink/50" />
                                      )}
                                    </div>

                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-xs font-bold text-ink truncate max-w-[220px]">
                                          {f.filename}
                                        </span>
                                        <span
                                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${fMeta.badge}`}
                                        >
                                          {fMeta.label}
                                        </span>
                                        {f.released_to_client && (
                                          <span className="rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1">
                                            <Share2 className="h-2.5 w-2.5" /> Released to Client
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-ink/55">
                                        {f.assigned_category} · {fmtBytes(f.byte_size)} · Uploaded by{' '}
                                        <strong className="text-ink/80">{f.uploader_name}</strong> (
                                        {f.uploader_role === 'lead' ? 'Lead' : 'Collaborator'})
                                      </div>
                                      {f.review_note && (
                                        <div className="text-[11px] text-amber-800 bg-amber-500/10 border border-amber-500/20 rounded-md px-2 py-1">
                                          Review note: {f.review_note}
                                        </div>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                      {f.download_url && (
                                        <a
                                          href={f.download_url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="rounded-lg border border-ink/15 bg-white p-1.5 text-ink/70 hover:text-ink"
                                          title="Download file"
                                        >
                                          <Download className="h-3.5 w-3.5" />
                                        </a>
                                      )}

                                      {isLeadOfActive && f.approval_status !== 'approved' && (
                                        <button
                                          type="button"
                                          disabled={busyAction !== null}
                                          onClick={() => handleApproveFile(f)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                                        >
                                          <Check className="h-3 w-3" />
                                          Approve
                                        </button>
                                      )}

                                      {isLeadOfActive && !f.released_to_client && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setRevisionFile(f);
                                            setRevisionNote(f.review_note || '');
                                          }}
                                          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/20 cursor-pointer"
                                        >
                                          <RotateCcw className="h-3 w-3" />
                                          Revision
                                        </button>
                                      )}

                                      {isLeadOfActive && !f.released_to_client && (
                                        <button
                                          type="button"
                                          disabled={
                                            f.approval_status !== 'approved' || busyAction !== null
                                          }
                                          title={
                                            f.approval_status !== 'approved'
                                              ? 'Approve this file first before releasing to client'
                                              : 'Release approved file to the shared client gallery'
                                          }
                                          onClick={() => handleReleaseFile(f)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-gold px-2.5 py-1.5 text-[11px] font-semibold text-[#0F1B14] hover:bg-gold/90 disabled:opacity-40 cursor-pointer"
                                        >
                                          <Share2 className="h-3 w-3" />
                                          Release
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {/* ── INNER TAB: RESPONSIBILITIES ── */}
                      {innerTab === 'responsibilities' && (
                        <div className="p-4 space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="rounded-xl border border-ink/10 bg-canvas/50 p-3">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-gold-deep">
                                Lead Creator (Owner)
                              </div>
                              <div className="text-sm font-bold text-ink mt-0.5">
                                {activeCollab.lead_creator.name}
                              </div>
                              <div className="text-xs text-ink/60">{activeCollab.lead_role}</div>
                            </div>
                            <div className="rounded-xl border border-ink/10 bg-canvas/50 p-3">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                                Collaborator
                              </div>
                              <div className="text-sm font-bold text-ink mt-0.5">
                                {activeCollab.collaborator.name}
                              </div>
                              <div className="text-xs text-ink/60">
                                {activeCollab.collaborator_role}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {activeCollab.responsibilities.length === 0 ? (
                              <p className="text-xs text-ink/55 py-4 text-center">
                                No responsibilities listed yet. Add deliverables below.
                              </p>
                            ) : (
                              activeCollab.responsibilities.map((r) => (
                                <div
                                  key={r.id}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-ink/10 bg-white px-3.5 py-2.5"
                                >
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleResponsibility(r.id)}
                                    className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                                  >
                                    <span
                                      className={`h-5 w-5 shrink-0 rounded-md border flex items-center justify-center transition-colors ${
                                        r.done
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : 'border-ink/25 bg-white'
                                      }`}
                                    >
                                      {r.done && <Check className="h-3.5 w-3.5" />}
                                    </span>
                                    <span
                                      className={`text-xs font-medium ${
                                        r.done ? 'line-through text-ink/45' : 'text-ink'
                                      }`}
                                    >
                                      {r.title}
                                    </span>
                                  </button>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="rounded-full bg-ink/5 border border-ink/10 px-2 py-0.5 text-[10px] font-semibold text-ink/70 capitalize">
                                      {r.assignee === 'lead'
                                        ? activeCollab.lead_role
                                        : r.assignee === 'collaborator'
                                          ? activeCollab.collaborator_role
                                          : 'Both'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteResponsibility(r.id)}
                                      className="text-ink/35 hover:text-red-600 cursor-pointer"
                                      title="Remove"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>

                          <form onSubmit={handleAddResponsibility} className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={newRespTitle}
                              onChange={(e) => setNewRespTitle(e.target.value)}
                              placeholder="Add a responsibility or deliverable..."
                              className="flex-1 min-w-[180px] rounded-xl border border-ink/15 bg-canvas/40 px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
                            />
                            <select
                              value={newRespAssignee}
                              onChange={(e) =>
                                setNewRespAssignee(
                                  e.target.value as 'lead' | 'collaborator' | 'both',
                                )
                              }
                              className="rounded-xl border border-ink/15 bg-white px-2.5 py-2 text-xs text-ink"
                            >
                              <option value="collaborator">Collaborator</option>
                              <option value="lead">Lead Creator</option>
                              <option value="both">Both</option>
                            </select>
                            <button
                              type="submit"
                              disabled={!newRespTitle.trim()}
                              className="rounded-xl bg-gold px-3.5 py-2 text-xs font-semibold text-[#0F1B14] hover:bg-gold/90 disabled:opacity-45 cursor-pointer"
                            >
                              Add
                            </button>
                          </form>
                        </div>
                      )}

                      {/* ── INNER TAB: PAYMENT ── */}
                      {innerTab === 'payment' && (
                        <div className="p-4 space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div className="rounded-xl border border-ink/10 bg-canvas/40 p-3">
                              <div className="text-[10px] font-semibold uppercase text-ink/50">
                                Agreed Fee
                              </div>
                              <div className="text-base font-bold text-ink mt-1">
                                {fmtMoneyPrecise(
                                  activeCollab.agreed_fee_minor,
                                  activeCollab.currency,
                                )}
                              </div>
                            </div>
                            <div className="rounded-xl border border-ink/10 bg-canvas/40 p-3">
                              <div className="text-[10px] font-semibold uppercase text-ink/50">
                                Deposit Paid
                              </div>
                              <div className="text-base font-bold text-emerald-700 mt-1">
                                {fmtMoneyPrecise(
                                  activeCollab.deposit_paid_minor,
                                  activeCollab.currency,
                                )}
                              </div>
                            </div>
                            <div className="rounded-xl border border-ink/10 bg-canvas/40 p-3">
                              <div className="text-[10px] font-semibold uppercase text-ink/50">
                                Balance Due
                              </div>
                              <div className="text-base font-bold text-amber-700 mt-1">
                                {fmtMoneyPrecise(
                                  activeCollab.balance_due_minor,
                                  activeCollab.currency,
                                )}
                              </div>
                            </div>
                            <div className="rounded-xl border border-ink/10 bg-canvas/40 p-3">
                              <div className="text-[10px] font-semibold uppercase text-ink/50">
                                Payment Status
                              </div>
                              <div className="mt-1.5">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                                    PAYMENT_STATUS_META[activeCollab.payment_status].badge
                                  }`}
                                >
                                  {PAYMENT_STATUS_META[activeCollab.payment_status].label}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openPaymentModal(activeCollab, 'deposit')}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-3.5 py-2 text-xs font-semibold text-[#0F1B14] hover:bg-gold/90 cursor-pointer"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Record Deposit
                            </button>
                            <button
                              type="button"
                              onClick={() => openPaymentModal(activeCollab, 'balance')}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-ink/15 bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:border-gold cursor-pointer"
                            >
                              <Wallet className="h-3.5 w-3.5" />
                              Record Balance
                            </button>
                            <Link
                              to="/billing"
                              className="ml-auto text-xs font-semibold text-gold-deep hover:underline inline-flex items-center gap-1"
                            >
                              Synced in Billing <ExternalLink className="h-3 w-3" />
                            </Link>
                          </div>

                          {/* Payment History for this collaboration */}
                          <div className="space-y-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-ink/55">
                              Payment History
                            </h3>
                            {(workspace?.payments ?? []).length === 0 ? (
                              <p className="text-xs text-ink/55 py-5 text-center rounded-xl border border-dashed border-ink/15">
                                No payments recorded yet for this collaboration.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {(workspace?.payments ?? []).map((p) => (
                                  <div
                                    key={p.id}
                                    className="rounded-xl border border-ink/10 bg-canvas/30 p-3 flex flex-wrap items-center justify-between gap-3"
                                  >
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-ink capitalize">
                                          {p.kind} Payment
                                        </span>
                                        <span
                                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                            p.status === 'confirmed'
                                              ? 'bg-emerald-500/15 text-emerald-700'
                                              : 'bg-amber-500/15 text-amber-700'
                                          }`}
                                        >
                                          {p.status === 'confirmed' ? 'Accepted / Confirmed' : 'Recorded'}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-ink/55 mt-0.5">
                                        {fmtDate(p.paid_at)} · {p.method.replace('_', ' ')} · Ref:{' '}
                                        {p.reference}
                                      </div>
                                      {p.note && (
                                        <div className="text-[11px] text-ink/65 mt-0.5">{p.note}</div>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                      <span
                                        className={`text-sm font-bold ${
                                          p.direction === 'income'
                                            ? 'text-emerald-700'
                                            : 'text-ink'
                                        }`}
                                      >
                                        {p.direction === 'income' ? '+' : '-'}
                                        {fmtMoneyPrecise(p.amount_minor, p.currency)}
                                      </span>
                                      {p.direction === 'income' && p.status !== 'confirmed' && (
                                        <button
                                          type="button"
                                          disabled={busyAction !== null}
                                          onClick={() => void handleAcceptPayment(p)}
                                          className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                                        >
                                          Accept Payment
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* ── INNER TAB: ACTIVITY ── */}
                      {innerTab === 'activity' && (
                        <div className="p-4 space-y-3 max-h-[400px] overflow-y-auto">
                          {(workspace?.activities ?? []).length === 0 ? (
                            <p className="text-xs text-ink/55 text-center py-8">
                              No activity recorded yet.
                            </p>
                          ) : (
                            (workspace?.activities ?? []).map((a) => (
                              <div
                                key={a.id}
                                className="flex items-start gap-3 rounded-xl border border-ink/10 bg-canvas/30 p-3"
                              >
                                <div className="h-7 w-7 shrink-0 rounded-full bg-gold/15 text-gold-deep flex items-center justify-center mt-0.5">
                                  <Activity className="h-3.5 w-3.5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs text-ink leading-relaxed">{a.summary}</p>
                                  <p className="text-[10px] text-ink/50 mt-1">
                                    {a.actor_name} · {fmtDate(a.created_at)} {fmtTime(a.created_at)}
                                  </p>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </>
                  ) : null}
                </div>

                {/* ── RIGHT COLUMN: Payment Summary + Project Progress + Mark as Completed ── */}
                {activeCollab && (
                  <div className="lg:col-span-3 space-y-4">
                    {/* Payment Summary Card */}
                    <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-3.5">
                      <div className="flex items-center gap-2 text-sm font-bold text-ink">
                        <Wallet className="h-4 w-4 text-gold-deep" />
                        <span>Payment Summary</span>
                      </div>

                      <div>
                        <div className="text-3xl font-display font-bold text-ink tracking-tight">
                          {fmtMoney(activeCollab.agreed_fee_minor, activeCollab.currency)}
                        </div>
                        <p className="text-xs text-ink/60 mt-0.5">
                          {activeCollab.viewer_role === 'collaborator'
                            ? 'Collaboration Income'
                            : 'Agreed Collaborator Payout'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        {activeCollab.payment_status === 'paid' ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            <div>
                              <div className="font-semibold text-emerald-700">Payment Received</div>
                              <div className="text-[11px] text-ink/50">
                                {fmtDate(activeCollab.last_payment_at)}
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                            <div>
                              <div className="font-semibold text-ink">
                                {PAYMENT_STATUS_META[activeCollab.payment_status].label}
                              </div>
                              <div className="text-[11px] text-ink/55">
                                Balance due:{' '}
                                {fmtMoneyPrecise(
                                  activeCollab.balance_due_minor,
                                  activeCollab.currency,
                                )}
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setInnerTab('payment')}
                        className="w-full rounded-xl border border-ink/15 bg-canvas/50 py-2 text-xs font-semibold text-ink hover:border-gold transition-colors inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        View Details <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Project Progress Card */}
                    <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-ink">
                        <ListChecks className="h-4 w-4 text-gold-deep" />
                        <span>Project Progress</span>
                      </div>

                      <div className="flex items-center gap-4">
                        <ProgressGauge percent={activeCollab.progress_percent} />
                        <div className="space-y-2 min-w-0 flex-1">
                          {activeCollab.milestones.map((ms) => (
                            <div key={ms.key} className="flex items-center gap-2 text-xs">
                              {ms.state === 'done' ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                              ) : ms.state === 'active' ? (
                                <Clock className="h-4 w-4 text-gold-deep shrink-0" />
                              ) : (
                                <span className="h-4 w-4 rounded-full border-2 border-ink/20 shrink-0" />
                              )}
                              <span
                                className={`truncate ${
                                  ms.state === 'done'
                                    ? 'font-semibold text-ink'
                                    : 'text-ink/65'
                                }`}
                              >
                                {ms.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setInnerTab('files')}
                        className="w-full rounded-xl border border-ink/15 bg-canvas/50 py-2 text-xs font-semibold text-ink hover:border-gold transition-colors inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        View Progress <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Lead Creator Mark as Completed CTA */}
                    {isLeadOfActive &&
                      activeCollab.status !== 'completed' &&
                      activeCollab.status !== 'cancelled' &&
                      activeCollab.status !== 'pending_request' && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleStatusChange(activeCollab.id, 'completed')}
                          className="w-full rounded-2xl border-2 border-gold bg-gold/10 py-3.5 px-4 text-sm font-bold text-ink hover:bg-gold hover:text-[#0F1B14] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Mark as Completed
                        </button>
                      )}

                    {activeCollab.status === 'completed' && (
                      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-center">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                          <ShieldCheck className="h-4 w-4" />
                          Collaboration Completed
                        </div>
                        {activeCollab.completed_at && (
                          <p className="text-[11px] text-ink/60 mt-0.5">
                            Closed on {fmtDate(activeCollab.completed_at)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 2: REQUESTS (Incoming & Outgoing)
           ══════════════════════════════════════════════════════════════════ */}
        {!loading && topTab === 'requests' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">Incoming Requests</h2>
                  <p className="text-xs text-ink/60">
                    Accepting automatically creates a private chat and grants access to the shared
                    project workspace.
                  </p>
                </div>
                <span className="rounded-full bg-gold/20 px-2.5 py-0.5 text-xs font-bold text-gold-deep">
                  {incomingRequests.length}
                </span>
              </div>

              {incomingRequests.length === 0 ? (
                <div className="rounded-xl border border-dashed border-ink/15 p-8 text-center text-xs text-ink/55">
                  No pending incoming collaboration requests right now.
                </div>
              ) : (
                <div className="space-y-3">
                  {incomingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-ink/10 bg-canvas/40 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <CreatorAvatar creator={req.lead_creator} size="md" />
                          <div>
                            <h3 className="text-sm font-bold text-ink">{req.title}</h3>
                            <p className="text-xs text-ink/60">
                              From <strong>{req.lead_creator.name}</strong> · Role:{' '}
                              <strong>{req.collaborator_role}</strong>
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-bold text-emerald-700">
                          {fmtMoney(req.agreed_fee_minor, req.currency)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs text-ink/65">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" /> {req.shoot_date || 'TBD'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" /> {req.location || 'TBD'}
                        </span>
                        {req.project_title && (
                          <span className="inline-flex items-center gap-1 text-gold-deep font-semibold">
                            <FolderKanban className="h-3.5 w-3.5" /> Shared Project:{' '}
                            {req.project_title}
                          </span>
                        )}
                      </div>

                      {req.description && (
                        <p className="text-xs text-ink/70 bg-white rounded-lg p-2.5 border border-ink/10">
                          {req.description}
                        </p>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleRespond(req.id, 'accept')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept Collaboration
                        </button>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleRespond(req.id, 'decline')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">Sent Invitations</h2>
                  <p className="text-xs text-ink/60">
                    Requests you have sent awaiting your partner&apos;s confirmation.
                  </p>
                </div>
                <span className="rounded-full bg-ink/10 px-2.5 py-0.5 text-xs font-bold text-ink/70">
                  {outgoingRequests.length}
                </span>
              </div>

              {outgoingRequests.length === 0 ? (
                <div className="rounded-xl border border-dashed border-ink/15 p-8 text-center text-xs text-ink/55">
                  No pending outgoing invitations. Click <strong>+ New Collaboration</strong> to
                  invite a creator.
                </div>
              ) : (
                <div className="space-y-3">
                  {outgoingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-ink/10 bg-canvas/40 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CreatorAvatar creator={req.collaborator} size="md" />
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-ink truncate">{req.title}</h3>
                          <p className="text-xs text-ink/60 truncate">
                            Invited <strong>{req.collaborator.name}</strong> ({req.collaborator_role}
                            ) · {fmtMoney(req.agreed_fee_minor, req.currency)}
                          </p>
                          <p className="text-[11px] text-ink/45 mt-0.5">
                            Sent {fmtDate(req.created_at)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectCollaboration(req.id, true)}
                        className="shrink-0 rounded-xl border border-ink/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:border-gold cursor-pointer"
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 3: MY COLLABORATORS & CREATOR DIRECTORY
           ══════════════════════════════════════════════════════════════════ */}
        {!loading && topTab === 'collaborators' && (
          <div className="space-y-6">
            {/* Existing Partners */}
            <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Your Collaborators</h2>
                <p className="text-xs text-ink/60">
                  Trusted creators you have partnered with on Cabmora Flow.
                </p>
              </div>
              {(dashboard?.partners ?? []).length === 0 ? (
                <p className="text-xs text-ink/55 py-6 text-center rounded-xl border border-dashed border-ink/15">
                  You haven&apos;t partnered with any creators yet. Invite a creator from the
                  directory below.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(dashboard?.partners ?? []).map((p) => (
                    <div
                      key={p.creator.id}
                      className="rounded-2xl border border-ink/10 bg-canvas/40 p-4 space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        <CreatorAvatar creator={p.creator} size="lg" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-sm font-bold text-ink truncate">
                              {p.creator.name}
                            </h3>
                            <SubscriptionPlanBadgeIcon
                              planCode={p.creator.subscription_plan_code}
                              variant="icon"
                              size="sm"
                            />
                          </div>
                          <p className="text-xs text-ink/60 truncate">{p.creator.studio_name}</p>
                          <p className="text-[11px] text-ink/50 truncate">
                            {p.creator.specialty} · {p.creator.location}
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-white border border-ink/10 p-2.5 text-center">
                        <div>
                          <div className="text-sm font-bold text-ink">{p.collaborations_count}</div>
                          <div className="text-[10px] text-ink/55">Jobs</div>
                        </div>
                        <div>
                          <div className="text-sm font-bold text-emerald-700">
                            {p.completed_count}
                          </div>
                          <div className="text-[10px] text-ink/55">Done</div>
                        </div>
                        <div>
                          <div className="text-sm font-bold text-ink">
                            {fmtMoney(p.total_volume_minor, p.currency)}
                          </div>
                          <div className="text-[10px] text-ink/55">Volume</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openNewCollabModal(p.creator.id)}
                          className="flex-1 rounded-xl bg-gold py-2 text-xs font-semibold text-[#0F1B14] hover:bg-gold/90 cursor-pointer"
                        >
                          Collaborate Again
                        </button>
                        <Link
                          to={`/community/creators/${p.creator.id}`}
                          className="rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs font-semibold text-ink hover:border-gold"
                        >
                          Profile
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Discover Creators Directory */}
            <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">
                    Find Cabmora Creators
                  </h2>
                  <p className="text-xs text-ink/60">
                    Search verified photographers, videographers, and editors to invite onto a shoot.
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="h-4 w-4 text-ink/45 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={creatorQuery}
                    onChange={(e) => setCreatorQuery(e.target.value)}
                    placeholder="Search name, city, specialty..."
                    className="w-full rounded-xl border border-ink/15 bg-canvas/50 pl-9 pr-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
                  />
                </div>
              </div>

              {filteredDirectory.length === 0 ? (
                <p className="text-xs text-ink/55 py-6 text-center">
                  No creators matched &ldquo;{creatorQuery}&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredDirectory.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-ink/10 bg-canvas/30 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CreatorAvatar creator={c} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-ink truncate">{c.name}</span>
                            <SubscriptionPlanBadgeIcon
                              planCode={c.subscription_plan_code}
                              variant="icon"
                              size="sm"
                            />
                          </div>
                          <div className="text-[11px] text-ink/60 truncate">{c.studio_name}</div>
                          <div className="text-[10px] text-ink/50 truncate">
                            {c.specialty} · {c.location}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewCollabModal(c.id)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-gold px-3 py-1.5 text-[11px] font-semibold text-[#0F1B14] hover:bg-gold/90 cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Invite
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 4: SHARED PROJECTS (Single shared ProjectModel, no duplicates)
           ══════════════════════════════════════════════════════════════════ */}
        {!loading && topTab === 'shared_projects' && (
          <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Shared Projects</h2>
                <p className="text-xs text-ink/60">
                  Both creators work on the exact same studio project — never duplicated. Only
                  lead-approved files are released to the client.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openNewCollabModal()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-3.5 py-2 text-xs font-semibold text-[#0F1B14] hover:bg-gold/90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Link Project to Collaborator
              </button>
            </div>

            {sharedProjectCollabs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-ink/15 p-10 text-center text-xs text-ink/55">
                No shared project collaborations yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-ink/10 text-[11px] uppercase tracking-wider text-ink/50">
                      <th className="py-2.5 pr-4">Project & Role</th>
                      <th className="py-2.5 pr-4">Partners</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Files (Approved / Released)</th>
                      <th className="py-2.5 pr-4">Payment</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/10">
                    {sharedProjectCollabs.map((c) => {
                      const st = STATUS_META[c.status];
                      const ps = PAYMENT_STATUS_META[c.payment_status];
                      return (
                        <tr key={c.id} className="hover:bg-canvas/40">
                          <td className="py-3 pr-4">
                            <div className="font-bold text-ink">{c.title}</div>
                            <div className="text-[11px] text-ink/55">
                              {c.shoot_date || 'Date TBD'}
                              {c.location ? ` · ${c.location}` : ''}
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-ink">
                              {c.lead_creator.name}{' '}
                              <span className="text-ink/45">({c.lead_role})</span>
                            </div>
                            <div className="text-[11px] text-ink/60">
                              {c.collaborator.name} ({c.collaborator_role})
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-semibold text-ink">
                              {c.files_approved}/{c.files_total} approved
                            </div>
                            <div className="text-[11px] text-emerald-700">
                              {c.files_released} released to client
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-bold text-ink">
                              {fmtMoney(c.agreed_fee_minor, c.currency)}
                            </div>
                            <span
                              className={`inline-flex rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${ps.badge}`}
                            >
                              {ps.label}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              {c.project_id && (
                                <Link
                                  to={`/projects/${c.project_id}`}
                                  className="rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-ink hover:border-gold inline-flex items-center gap-1"
                                >
                                  Studio Project <ExternalLink className="h-3 w-3" />
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={() => selectCollaboration(c.id, true)}
                                className="rounded-lg bg-gold px-2.5 py-1.5 text-[11px] font-semibold text-[#0F1B14] hover:bg-gold/90 cursor-pointer"
                              >
                                Workspace
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 5: COLLABORATION CHATS (Dedicated, Separate from Client Messages)
           ══════════════════════════════════════════════════════════════════ */}
        {!loading && topTab === 'chats' && (
          <div className="rounded-2xl border border-ink/10 bg-white overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-300px)] min-h-[500px]">
            {/* Locked Left Partner List */}
            <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-ink/10 flex flex-col min-h-0 overflow-hidden">
              <div className="p-4 border-b border-ink/10 shrink-0">
                <h2 className="text-sm font-bold text-ink">Collaboration Chats</h2>
                <p className="text-[11px] text-ink/55 mt-0.5">
                  Private creator-to-creator channels (separate from Client Messages).
                </p>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-ink/10">
                {collaborations.length === 0 ? (
                  <p className="p-6 text-xs text-ink/50 text-center">
                    No active collaboration chats yet.
                  </p>
                ) : (
                  collaborations.map((c) => {
                    const other = c.viewer_role === 'lead' ? c.collaborator : c.lead_creator;
                    const active = c.id === activeCollab?.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selectCollaboration(c.id)}
                        className={`w-full text-left p-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                          active ? 'bg-gold/15' : 'hover:bg-canvas/50'
                        }`}
                      >
                        <CreatorAvatar creator={other} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-ink truncate">
                              {other.name}
                            </span>
                            {c.last_message_at && (
                              <span className="text-[10px] text-ink/45 shrink-0">
                                {fmtTime(c.last_message_at)}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-medium text-gold-deep truncate">
                            {c.title}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <span className="text-[11px] text-ink/55 truncate">
                              {c.last_message_preview || 'No messages yet'}
                            </span>
                            {c.unread_messages > 0 && (
                              <span className="h-4 min-w-4 rounded-full bg-gold px-1 text-[10px] font-bold text-[#0F1B14] flex items-center justify-center">
                                {c.unread_messages}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Independently Scrollable Chat Thread */}
            <div className="md:col-span-8 flex flex-col min-h-0 overflow-hidden">
              {activeCollab && partnerOfActive ? (
                <>
                  <div className="p-4 border-b border-ink/10 flex items-center justify-between gap-3 shrink-0 bg-white">
                    <div className="flex items-center gap-3 min-w-0">
                      <CreatorAvatar creator={partnerOfActive} size="md" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-ink truncate">
                          {partnerOfActive.name}
                        </div>
                        <div className="text-xs text-ink/60 truncate">
                          {activeCollab.title} ·{' '}
                          {activeCollab.viewer_role === 'lead'
                            ? activeCollab.collaborator_role
                            : activeCollab.lead_role}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTopTab('overview')}
                      className="rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink hover:border-gold cursor-pointer"
                    >
                      Open Workspace
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-canvas/30">
                    {(workspace?.messages ?? []).map((m) => (
                      <div
                        key={m.id}
                        className={`flex items-end gap-2.5 ${
                          m.is_me ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {!m.is_me && (
                          <CreatorAvatar
                            creator={{
                              name: m.sender_name,
                              avatar_url: m.sender_avatar_url,
                              initials: m.sender_initials,
                            }}
                            size="sm"
                          />
                        )}
                        <div
                          className={`max-w-[75%] space-y-1 ${
                            m.is_me ? 'items-end flex flex-col' : ''
                          }`}
                        >
                          <span className="text-[10px] text-ink/50 px-1">
                            {m.is_me ? 'You' : m.sender_name} · {fmtTime(m.created_at)}
                          </span>
                          <div
                            className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                              m.is_me
                                ? 'bg-emerald-700 text-white rounded-br-sm'
                                : 'bg-white border border-ink/10 text-ink rounded-bl-sm'
                            }`}
                          >
                            {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                            {m.attachment_url && (
                              <a
                                href={m.attachment_url}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-1.5 inline-flex items-center gap-1 underline text-[11px]"
                              >
                                <Paperclip className="h-3 w-3" />
                                {m.attachment_filename || 'Attachment'}
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                    <div ref={chatBottomRef} />
                  </div>

                  <form
                    onSubmit={handleSendChat}
                    className="p-3 border-t border-ink/10 bg-white flex items-center gap-2 shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => chatInputFileRef.current?.click()}
                      className="h-9 w-9 shrink-0 rounded-xl border border-ink/15 flex items-center justify-center text-ink/65 hover:border-gold cursor-pointer"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder={`Message ${partnerOfActive.name}...`}
                      className="flex-1 rounded-xl border border-ink/15 bg-canvas/40 px-3.5 py-2 text-xs text-ink focus:border-gold focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingChat || (!chatText.trim() && !chatFile)}
                      className="h-9 px-4 rounded-xl bg-gold text-[#0F1B14] font-semibold text-xs inline-flex items-center gap-1.5 hover:bg-gold/90 disabled:opacity-45 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" /> Send
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-ink/50">
                  Select a collaboration to open its private chat.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 6: EARNINGS & PAYMENTS (Full Ledger + Billing Integration)
           ══════════════════════════════════════════════════════════════════ */}
        {!loading && topTab === 'payments' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <div className="text-[11px] font-semibold uppercase text-ink/55">
                  Collaboration Income
                </div>
                <div className="text-2xl font-display font-bold text-emerald-700 mt-1">
                  {fmtMoneyPrecise(kpi?.collaboration_income_minor ?? 0, kpi?.currency ?? 'GBP')}
                </div>
                <div className="text-[11px] text-ink/50 mt-0.5">Earned as Collaborator</div>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <div className="text-[11px] font-semibold uppercase text-ink/55">
                  Collaborator Payouts
                </div>
                <div className="text-2xl font-display font-bold text-ink mt-1">
                  {fmtMoneyPrecise(kpi?.collaboration_expenses_minor ?? 0, kpi?.currency ?? 'GBP')}
                </div>
                <div className="text-[11px] text-ink/50 mt-0.5">Logged as Expenses in Billing</div>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <div className="text-[11px] font-semibold uppercase text-ink/55">
                  Balance Receivable
                </div>
                <div className="text-2xl font-display font-bold text-amber-700 mt-1">
                  {fmtMoneyPrecise(kpi?.outstanding_receivable_minor ?? 0, kpi?.currency ?? 'GBP')}
                </div>
                <div className="text-[11px] text-ink/50 mt-0.5">Owed to you</div>
              </div>
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <div className="text-[11px] font-semibold uppercase text-ink/55">
                  Balance Payable
                </div>
                <div className="text-2xl font-display font-bold text-sky-700 mt-1">
                  {fmtMoneyPrecise(kpi?.outstanding_payable_minor ?? 0, kpi?.currency ?? 'GBP')}
                </div>
                <div className="text-[11px] text-ink/50 mt-0.5">Owed to partners</div>
              </div>
            </div>

            {/* Per-Collaboration Payment Balances */}
            <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">
                    Collaboration Fee & Deposit Tracker
                  </h2>
                  <p className="text-xs text-ink/60">
                    Record deposits or final balances. All entries automatically sync to Billing &
                    Reports.
                  </p>
                </div>
                <Link
                  to="/billing?tab=collaborations"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-ink/15 bg-canvas/50 px-3.5 py-2 text-xs font-semibold text-ink hover:border-gold"
                >
                  Open in Billing <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>

              {collaborations.length === 0 ? (
                <p className="text-xs text-ink/55 py-6 text-center">No collaborations yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-ink/10 text-[11px] uppercase text-ink/50">
                        <th className="py-2.5 pr-4">Collaboration</th>
                        <th className="py-2.5 pr-4">Agreed Fee</th>
                        <th className="py-2.5 pr-4">Deposit Paid</th>
                        <th className="py-2.5 pr-4">Outstanding Balance</th>
                        <th className="py-2.5 pr-4">Payment Status</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/10">
                      {collaborations.map((c) => {
                        const pm = PAYMENT_STATUS_META[c.payment_status];
                        return (
                          <tr key={c.id} className="hover:bg-canvas/40">
                            <td className="py-3 pr-4">
                              <div className="font-bold text-ink">{c.title}</div>
                              <div className="text-[11px] text-ink/55">
                                {c.viewer_role === 'lead'
                                  ? `Paying ${c.collaborator.name}`
                                  : `Earning from ${c.lead_creator.name}`}
                              </div>
                            </td>
                            <td className="py-3 pr-4 font-bold text-ink">
                              {fmtMoneyPrecise(c.agreed_fee_minor, c.currency)}
                            </td>
                            <td className="py-3 pr-4 text-emerald-700 font-semibold">
                              {fmtMoneyPrecise(c.deposit_paid_minor, c.currency)}
                            </td>
                            <td className="py-3 pr-4 text-amber-700 font-semibold">
                              {fmtMoneyPrecise(c.balance_due_minor, c.currency)}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${pm.badge}`}
                              >
                                {pm.label}
                              </span>
                            </td>
                            <td className="py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(c, 'deposit')}
                                  className="rounded-lg bg-gold px-2.5 py-1.5 text-[11px] font-semibold text-[#0F1B14] hover:bg-gold/90 cursor-pointer"
                                >
                                  Record Deposit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(c, 'balance')}
                                  className="rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-ink hover:border-gold cursor-pointer"
                                >
                                  Record Balance
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Complete Payment Transaction History */}
            <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-ink">
                Complete Payment Transaction History
              </h2>
              {(dashboard?.payments ?? []).length === 0 ? (
                <p className="text-xs text-ink/55 py-6 text-center rounded-xl border border-dashed border-ink/15">
                  No collaboration payment transactions recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-ink/10 text-[11px] uppercase text-ink/50">
                        <th className="py-2.5 pr-4">Date</th>
                        <th className="py-2.5 pr-4">Collaboration</th>
                        <th className="py-2.5 pr-4">Type & Method</th>
                        <th className="py-2.5 pr-4">Counterparty</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4 text-right">Amount</th>
                        <th className="py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/10">
                      {(dashboard?.payments ?? []).map((p) => (
                        <tr key={p.id} className="hover:bg-canvas/40">
                          <td className="py-3 pr-4 whitespace-nowrap text-ink/70">
                            {fmtDate(p.paid_at)}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-bold text-ink">{p.collaboration_title}</div>
                            <div className="text-[11px] text-ink/50">Ref: {p.reference}</div>
                          </td>
                          <td className="py-3 pr-4 capitalize">
                            <span className="font-semibold text-ink">{p.kind}</span>
                            <div className="text-[11px] text-ink/55">
                              {p.method.replace('_', ' ')}
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-ink/75">
                            {p.direction === 'income'
                              ? `From ${p.payer_name}`
                              : `To ${p.payee_name}`}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                p.status === 'confirmed'
                                  ? 'bg-emerald-500/15 text-emerald-700'
                                  : 'bg-amber-500/15 text-amber-700'
                              }`}
                            >
                              {p.status === 'confirmed' ? 'Accepted' : 'Recorded'}
                            </span>
                          </td>
                          <td
                            className={`py-3 pr-4 text-right font-bold whitespace-nowrap ${
                              p.direction === 'income' ? 'text-emerald-700' : 'text-ink'
                            }`}
                          >
                            {p.direction === 'income' ? '+' : '-'}
                            {fmtMoneyPrecise(p.amount_minor, p.currency)}
                          </td>
                          <td className="py-3 text-right">
                            {p.direction === 'income' && p.status !== 'confirmed' ? (
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => void handleAcceptPayment(p)}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                Accept Payment
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => selectCollaboration(p.collaboration_id, true)}
                                className="text-xs font-semibold text-gold-deep hover:underline cursor-pointer"
                              >
                                View
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 7: HISTORY (Completed & Cancelled Collaborations)
           ══════════════════════════════════════════════════════════════════ */}
        {!loading && topTab === 'history' && (
          <div className="rounded-2xl border border-ink/10 bg-white p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">Collaboration History</h2>
              <p className="text-xs text-ink/60">
                Complete archive of completed and cancelled creator partnerships.
              </p>
            </div>
            {historyCollabs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-ink/15 p-10 text-center text-xs text-ink/55">
                No completed or cancelled collaborations yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {historyCollabs.map((c) => {
                  const st = STATUS_META[c.status];
                  const ps = PAYMENT_STATUS_META[c.payment_status];
                  const other = c.viewer_role === 'lead' ? c.collaborator : c.lead_creator;
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border border-ink/10 bg-canvas/40 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CreatorAvatar creator={other} size="md" />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-ink truncate">{c.title}</span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.badge}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <div className="text-xs text-ink/60 truncate">
                            Partner: {other.name} · {c.shoot_date || fmtDate(c.created_at)}
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="font-bold text-ink">
                              {fmtMoney(c.agreed_fee_minor, c.currency)}
                            </span>
                            <span
                              className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${ps.badge}`}
                            >
                              {ps.label}
                            </span>
                            <span className="text-ink/50">{c.files_released} released files</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectCollaboration(c.id, true)}
                        className="shrink-0 rounded-xl border border-ink/15 bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:border-gold cursor-pointer"
                      >
                        View Record
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
            </div>
          </main>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL: + NEW COLLABORATION
         ══════════════════════════════════════════════════════════════════ */}
      <Modal
        open={newOpen}
        onOpenChange={setNewOpen}
        title="New Creator Collaboration"
        description="Invite a Cabmora creator to collaborate on a shared project with clear roles, deliverables, and payment terms."
        size="lg"
      >
        <form onSubmit={handleCreateCollaboration} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Collaborator *
              </label>
              <select
                required
                value={formCollabUserId}
                onChange={(e) => setFormCollabUserId(e.target.value)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-xs text-ink focus:border-gold focus:outline-none"
              >
                <option value="">Select a creator…</option>
                {(dashboard?.directory ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.studio_name} ({c.location})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Link Shared Studio Project (optional)
              </label>
              <select
                value={formProjectId}
                onChange={(e) => handleLinkProjectChange(e.target.value)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-xs text-ink focus:border-gold focus:outline-none"
              >
                <option value="">Standalone Collaboration (no studio project)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.stage})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Job Title *</label>
              <input
                required
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Johnson Wedding"
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Job Type</label>
              <input
                type="text"
                value={formJobType}
                onChange={(e) => setFormJobType(e.target.value)}
                placeholder="Wedding Photography & Videography"
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Your Role (Lead)</label>
              <input
                type="text"
                value={formLeadRole}
                onChange={(e) => setFormLeadRole(e.target.value)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Collaborator Role
              </label>
              <input
                type="text"
                value={formCollabRole}
                onChange={(e) => setFormCollabRole(e.target.value)}
                placeholder="Second Shooter / Videographer / Editor"
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Shoot Date</label>
              <input
                type="text"
                value={formShootDate}
                onChange={(e) => setFormShootDate(e.target.value)}
                placeholder="e.g. 15 Dec 2026"
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Call Time</label>
              <input
                type="text"
                value={formShootTime}
                onChange={(e) => setFormShootTime(e.target.value)}
                placeholder="e.g. 10:00 AM"
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Location</label>
              <input
                type="text"
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                placeholder="e.g. 123 Main Street, City, Postcode"
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Agreed Fee</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formAgreedFee}
                onChange={(e) => setFormAgreedFee(e.target.value)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Planned Deposit
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formDeposit}
                onChange={(e) => setFormDeposit(e.target.value)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Currency</label>
              <select
                value={formCurrency}
                onChange={(e) => setFormCurrency(e.target.value)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
              >
                <option value="GBP">GBP (£)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Project Brief & Notes
            </label>
            <textarea
              rows={2}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Outline shot list, gear needs, delivery turnaround..."
              className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Initial Message to Collaborator
            </label>
            <input
              type="text"
              value={formInitialMsg}
              onChange={(e) => setFormInitialMsg(e.target.value)}
              placeholder="Hi! Would love to have you on board for this shoot..."
              className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              className="rounded-xl border border-ink/15 px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingCollab || !formCollabUserId || !formTitle.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-5 py-2 text-xs font-semibold text-[#0F1B14] hover:bg-gold/90 disabled:opacity-50 cursor-pointer"
            >
              {creatingCollab ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send Collaboration Request
            </button>
          </div>
        </form>
      </Modal>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL: RECORD DEPOSIT / BALANCE PAYMENT
         ══════════════════════════════════════════════════════════════════ */}
      <Modal
        open={payModalOpen}
        onOpenChange={setPayModalOpen}
        title={
          payKind === 'deposit'
            ? 'Record Collaboration Deposit'
            : payKind === 'balance'
              ? 'Record Collaboration Balance'
              : 'Record Collaboration Payment'
        }
        description={
          payTargetCollab
            ? `${payTargetCollab.title} · Automatically reflected in Billing & Reports.`
            : undefined
        }
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Payment Type</label>
              <select
                value={payKind}
                onChange={(e) => setPayKind(e.target.value as CollaborationPaymentKind)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink"
              >
                <option value="deposit">Deposit</option>
                <option value="balance">Balance Payment</option>
                <option value="partial">Partial Payment</option>
                <option value="full">Full Settlement</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Amount ({payTargetCollab?.currency || 'GBP'}) *
              </label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={payAmountMajor}
                onChange={(e) => setPayAmountMajor(e.target.value)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as CollaborationPaymentMethod)}
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="stripe">Stripe</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Reference</label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g. BACS-9941"
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Note</label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="Optional payment note..."
              className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayModalOpen(false)}
              className="rounded-xl border border-ink/15 px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingPay || !payAmountMajor}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-5 py-2 text-xs font-semibold text-[#0F1B14] hover:bg-gold/90 disabled:opacity-50 cursor-pointer"
            >
              {submittingPay && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Record Payment
            </button>
          </div>
        </form>
      </Modal>

      {/* ══════════════════════════════════════════════════════════════════
          MODAL: REQUEST FILE REVISION
         ══════════════════════════════════════════════════════════════════ */}
      <Modal
        open={revisionFile !== null}
        onOpenChange={(open) => {
          if (!open) setRevisionFile(null);
        }}
        title="Request File Revision"
        description={revisionFile ? `File: ${revisionFile.filename}` : undefined}
      >
        <form onSubmit={handleSubmitRevision} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Revision Notes for Collaborator *
            </label>
            <textarea
              required
              rows={3}
              value={revisionNote}
              onChange={(e) => setRevisionNote(e.target.value)}
              placeholder="Describe the color grading, crop, or export adjustments needed before approval..."
              className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-xs text-ink focus:border-gold focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRevisionFile(null)}
              className="rounded-xl border border-ink/15 px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingReview || !revisionNote.trim()}
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
            >
              Send Revision Request
            </button>
          </div>
        </form>
      </Modal>
        </>
      )}
    </PortalShell>
  );
}
