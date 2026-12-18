import {
  collaborationApi,
  creatorLandingApi,
  type ClientBriefingDto,
  type CommunityCollaborationRequestDto,
  type CommunityFeedDto,
  type CommunityFollowerDto,
  type CommunityPostDto,
  type CreatorBookingRequestDto,
  type CreatorBriefingDto,
  type CreatorReferralEntryDto,
  type CreatorReferralSummaryDto,
  type ProjectCallDto,
} from '@cabmora/api-client';

export type { CommunityFollowerDto };

export interface NewClientNotification {
  id: string;
  clientName: string;
  clientEmail: string;
  avatar: string;
  projectTitle: string;
  projectType: 'Wedding' | 'Editorial' | 'Corporate' | 'Commercial' | 'Portrait';
  location: string;
  shootDate: string;
  packageAmount: number;
  status: 'New Booking' | 'Contract Signed' | 'New Enquiry';
  receivedAt: string;
  notes: string;
  acknowledged?: boolean;
}

export interface WeatherDaySlot {
  label: string;
  tempC: number;
  condition: 'Sunny' | 'Golden Clear' | 'Soft Overcast' | 'Light Mist';
  windKmh: number;
  precipChance: number;
}

export interface NextProjectWeatherForecast {
  projectId: string;
  projectTitle: string;
  clientName: string;
  location: string;
  shootDate: string;
  daysUntilShoot: number;
  tempC: number;
  tempF: number;
  condition: string;
  humidity: number;
  windKmh: number;
  windDirection: string;
  droneStatus: 'Optimal for 4K Aerials' | 'Caution — Gusty' | 'Indoor Recommended';
  uvIndex: string;
  goldenHour: string;
  blueHour: string;
  aiLightingNote: string;
  locationImage: string;
  hourlyOrMultiDay: WeatherDaySlot[];
}

export interface PendingClientMessage {
  id: string;
  clientName: string;
  clientEmail: string;
  clientAvatar: string;
  projectId: string;
  projectTitle: string;
  preview: string;
  receivedAt: string;
  unread: boolean;
  category: 'Invoice Request' | 'Revision Note' | 'New Client' | 'Logistics';
  suggestedInvoiceAmount?: number;
  replies: {
    id: string;
    sender: 'client' | 'creator';
    text: string;
    time: string;
    imageUrl?: string;
    callEvent?: {
      mode: 'video' | 'audio';
      status: 'completed' | 'scheduled' | 'live';
      duration: string;
      roomUrl?: string;
    };
  }[];
}

export interface CreatorInvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface CreatorGeneratedInvoice {
  id: string;
  client: string;
  clientEmail: string;
  project: string;
  issued: string;
  due: string;
  amount: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  status: 'Paid' | 'Outstanding' | 'Overdue';
  notes: string;
  generatedByAi?: boolean;
  lineItems: CreatorInvoiceLineItem[];
}

const INVOICES_STORAGE_KEY = 'cabmora_creator_invoices_live_v1';
const MESSAGES_STORAGE_KEY = 'cabmora_creator_messages_live_v1';
const CALLS_STORAGE_KEY = 'cabmora_creator_calls_live_v1';
const NEW_CLIENTS_STORAGE_KEY = 'cabmora_creator_new_clients_live_v1';
const REFERRALS_STORAGE_KEY = 'cabmora_creator_referrals_live_v1';
const COMMUNITY_STORAGE_KEY = 'cabmora_community_feed_live_v1';
const BOOKINGS_STORAGE_KEY = 'cabmora_client_bookings_live_v1';
export const TEAM_STORAGE_KEY = 'cabmora_creator_team_members_live_v1';
export const STUDIO_WORKSPACE_EVENT = 'cabmora:studio-workspace-updated';

function notifyUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STUDIO_WORKSPACE_EVENT));
  }
}

export const INITIAL_NEW_CLIENTS: NewClientNotification[] = [];
export const PROJECT_WEATHER_FORECASTS: NextProjectWeatherForecast[] = [];
export const INITIAL_STUDIO_CALLS: ProjectCallDto[] = [];
export const INITIAL_PENDING_MESSAGES: PendingClientMessage[] = [];
export const INITIAL_CREATOR_INVOICES: CreatorGeneratedInvoice[] = [];
export const INITIAL_CREATOR_REFERRALS: CreatorReferralEntryDto[] = [];
export const INITIAL_CLIENT_BOOKINGS: CreatorBookingRequestDto[] = [];

export const INITIAL_COMMUNITY_FEED: CommunityFeedDto = {
  posts: [],
  followers: [],
  followers_count: 0,
  collaborations: [],
  auto_followed_creator_ids: [],
};

export function getStudioInvoices(): CreatorGeneratedInvoice[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(INVOICES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CreatorGeneratedInvoice[]) : [];
  } catch {
    return [];
  }
}

export function saveStudioInvoice(invoice: CreatorGeneratedInvoice): CreatorGeneratedInvoice[] {
  const existing = getStudioInvoices();
  const next = [invoice, ...existing.filter((inv) => inv.id !== invoice.id)];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  if (invoice.generatedByAi) {
    void collaborationApi
      .createAiGeneratedInvoice({
        client_name: invoice.client,
        client_email: invoice.clientEmail,
        project_title: invoice.project,
        amount: invoice.amount,
        custom_description: invoice.lineItems[0]?.description,
      })
      .catch(() => undefined);
  }
  return next;
}

export function getCreatorReferralSummary(firstName?: string | null): CreatorReferralSummaryDto {
  let entries: CreatorReferralEntryDto[] = [];
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(REFERRALS_STORAGE_KEY);
      if (raw) entries = JSON.parse(raw) as CreatorReferralEntryDto[];
    } catch {
      entries = [];
    }
  }
  const prefix = (firstName || 'STUDIO').toUpperCase().replace(/\s+/g, '').slice(0, 8);
  const code = `${prefix}-CABMORA-VIP`;
  const totalEarnings = entries.reduce((sum, r) => sum + r.reward_amount, 0);
  const pendingPayouts = entries
    .filter((r) => r.status !== 'Reward Paid')
    .reduce((sum, r) => sum + r.reward_amount, 0);
  const bonusStorage = entries.reduce((sum, r) => sum + r.bonus_storage_gb, 0);
  return {
    referral_code: code,
    referral_link: `${typeof window !== 'undefined' ? window.location.origin : 'https://cabmoramedia.com'}/flow/apply?ref=${code}`,
    tier: entries.length >= 3 ? 'Gold Studio Ambassador' : 'Studio Ambassador',
    next_tier: 'Platinum Partner (0% Platform Fee)',
    tier_progress_percent: Math.min(100, entries.length * 20),
    total_earnings: totalEarnings,
    pending_payouts: pendingPayouts,
    bonus_storage_gb: bonusStorage,
    conversion_rate: entries.length > 0 ? 100 : 0,
    referrals: entries,
  };
}

export function addCreatorReferralInvite(
  payload: {
    name: string;
    email: string;
    role: 'creator' | 'client';
    personalNote?: string;
    firstName?: string | null;
  },
  firstName?: string | null,
): CreatorReferralSummaryDto {
  const effectiveFirstName = firstName ?? payload.firstName;
  const current = getCreatorReferralSummary(effectiveFirstName);
  const entry: CreatorReferralEntryDto = {
    id: `ref-${Date.now()}`,
    referred_name: payload.name.trim(),
    referred_email: payload.email.trim(),
    role: payload.role,
    status: 'Invited',
    date: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    }),
    reward_amount: payload.role === 'creator' ? 350 : 250,
    bonus_storage_gb: 250,
  };
  const next = [entry, ...current.referrals];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(REFERRALS_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  void collaborationApi
    .inviteCreatorReferral({
      name: payload.name,
      email: payload.email,
      role: payload.role,
      personal_note: payload.personalNote,
    })
    .catch(() => undefined);
  return getCreatorReferralSummary(firstName);
}

export function markStudioInvoicePaid(invoiceId: string): CreatorGeneratedInvoice[] {
  const next = getStudioInvoices().map((inv) =>
    inv.id === invoiceId ? { ...inv, status: 'Paid' as const } : inv,
  );
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  return next;
}

export function buildAiInvoiceDraft(params: {
  clientName: string;
  clientEmail: string;
  projectTitle: string;
  amount: number;
  includeDrone?: boolean;
  includeRehearsal?: boolean;
  customDescription?: string;
}): CreatorGeneratedInvoice {
  const existing = getStudioInvoices();
  const nextNum = 100 + existing.length + 1;
  const id = `INV-${new Date().getFullYear()}-${nextNum}`;
  const base = Math.round(params.amount * 0.7);
  const post = Math.max(0, params.amount - base);
  const lineItems: CreatorInvoiceLineItem[] = [
    {
      id: `li-${nextNum}-1`,
      description:
        params.customDescription ||
        `${params.projectTitle} — Lead Photography & Cinema Coverage`,
      quantity: 1,
      unitPrice: base,
    },
    {
      id: `li-${nextNum}-2`,
      description: 'Master Color Grading, High-Res Proofing Vault & Delivery',
      quantity: 1,
      unitPrice: post,
    },
  ];
  if (params.includeDrone) {
    lineItems.push({
      id: `li-${nextNum}-3`,
      description: '4K Aerial Drone Cinematography Add-On',
      quantity: 1,
      unitPrice: 650,
    });
  }
  if (params.includeRehearsal) {
    lineItems.push({
      id: `li-${nextNum}-4`,
      description: 'Rehearsal Dinner Coverage (2 Hours)',
      quantity: 2,
      unitPrice: 350,
    });
  }
  const subtotal = lineItems.reduce((sum, li) => sum + li.quantity * li.unitPrice, 0);
  const now = new Date();
  const due = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  return {
    id,
    client: params.clientName,
    clientEmail: params.clientEmail,
    project: params.projectTitle,
    issued: fmt(now),
    due: fmt(due),
    amount: subtotal,
    subtotal,
    taxRate: 0,
    taxAmount: 0,
    status: 'Outstanding',
    notes: `Generated invoice for ${params.clientName} (${params.projectTitle}).`,
    generatedByAi: true,
    lineItems,
  };
}

export function getPendingMessages(): PendingClientMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MESSAGES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingClientMessage[]) : [];
  } catch {
    return [];
  }
}

export function replyToPendingMessage(
  messageId: string,
  replyText: string,
  imageUrl?: string,
  sender: 'creator' | 'client' = 'creator',
): PendingClientMessage[] {
  const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const next = getPendingMessages().map((m) =>
    m.id === messageId
      ? {
          ...m,
          unread: sender === 'client',
          preview: replyText,
          receivedAt: 'Just now',
          replies: [
            ...m.replies,
            { id: `r-${Date.now()}`, sender, text: replyText, time: nowLabel, imageUrl },
          ],
        }
      : m,
  );
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  return next;
}

export function markMessageRead(messageId: string): PendingClientMessage[] {
  const next = getPendingMessages().map((m) =>
    m.id === messageId ? { ...m, unread: false } : m,
  );
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  return next;
}

export function getStudioCalls(apiCalls?: ProjectCallDto[]): ProjectCallDto[] {
  if (apiCalls) return apiCalls;
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CALLS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ProjectCallDto[]) : [];
  } catch {
    return [];
  }
}

export function updateStudioCallStatus(
  callId: string,
  action: 'accept' | 'decline' | ProjectCallDto['status'],
): ProjectCallDto[] {
  const mapped: ProjectCallDto['status'] =
    action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : action;
  const next = getStudioCalls().map((c) => (c.id === callId ? { ...c, status: mapped } : c));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CALLS_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  return next;
}

export function getNewClientNotifications(): NewClientNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(NEW_CLIENTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as NewClientNotification[]) : [];
  } catch {
    return [];
  }
}

export function acknowledgeNewClient(id: string): NewClientNotification[] {
  const next = getNewClientNotifications().map((c) =>
    c.id === id ? { ...c, acknowledged: true } : c,
  );
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(NEW_CLIENTS_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  return next;
}

export function ensureRichBriefing(
  data: CreatorBriefingDto | null,
  firstName?: string | null,
): CreatorBriefingDto {
  if (data) return data;
  return {
    headline: `Welcome back${firstName ? `, ${firstName}` : ''}.`,
    summary_text: 'Your live studio projects, enquiries, calls, and messages appear here in real time.',
    projects_in_progress: 0,
    pending_tasks_count: 0,
    revision_requests_count: 0,
    unread_comments_count: 0,
    upcoming_deadlines_count: 0,
    pending_calls_count: 0,
    action_items: [],
  };
}

export interface ProjectLogisticsMeta {
  projectId: string;
  venueDistanceKm: number;
  venueTravelTime: string;
  venueRouteSummary: string;
  targetOffsetHours: number;
  deadlineWarningLevel: 'critical' | 'warning' | 'on_track' | 'completed';
  deadlineWarningText: string;
}

export function getProjectLogisticsMeta(
  projectId: string | number,
  _stage?: string,
): ProjectLogisticsMeta {
  return {
    projectId: String(projectId),
    venueDistanceKm: 0,
    venueTravelTime: '',
    venueRouteSummary: '',
    targetOffsetHours: 0,
    deadlineWarningLevel: 'on_track',
    deadlineWarningText: '',
  };
}

export function formatLiveCountdown(offsetHours: number, tickSeconds: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  mins: number;
  secs: number;
  label: string;
  isUrgent: boolean;
} {
  const totalSecs = Math.max(0, Math.floor(offsetHours * 3600) - tickSeconds);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const minutes = Math.floor((totalSecs % 3600) / 60);
  const seconds = totalSecs % 60;
  return {
    days,
    hours,
    minutes,
    seconds,
    mins: minutes,
    secs: seconds,
    label: `${days}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`,
    isUrgent: totalSecs > 0 && totalSecs < 72 * 3600,
  };
}

export function ensureRichClientBriefing(
  data: ClientBriefingDto | null,
  firstName?: string | null,
): ClientBriefingDto {
  if (data) return data;
  return {
    headline: `Welcome back${firstName ? `, ${firstName}` : ''}.`,
    summary_text: 'Your live studio projects and updates appear here in real time.',
    active_projects_count: 0,
    photos_ready_count: 0,
    pending_approvals_count: 0,
    upcoming_calls_count: 0,
    next_project_title: 'No active project',
    next_project_venue: 'TBD',
    venue_distance_km: 0,
    venue_travel_time: '',
    deadline_iso: new Date().toISOString(),
    deadline_warning: '',
    action_items: [],
  };
}

export function getCommunityState(): CommunityFeedDto {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(COMMUNITY_STORAGE_KEY);
      window.localStorage.removeItem('cabmora_community_feed_v2');
      window.localStorage.removeItem('cabmora_community_feed_v1');
    } catch {
      // ignore
    }
  }
  return INITIAL_COMMUNITY_FEED;
}

function saveCommunityState(next: CommunityFeedDto): CommunityFeedDto {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COMMUNITY_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  return next;
}

export function hydrateCommunityState(serverFeed: CommunityFeedDto): CommunityFeedDto {
  return saveCommunityState(serverFeed);
}

export function shareCompletedProjectToCommunity(params: {
  projectId: string;
  projectTitle: string;
  projectType: string;
  clientName: string;
  location: string;
  deliverablesSummary: string;
  caption: string;
  mediaUrls: string[];
  creatorName?: string;
  creatorHandle?: string;
  creatorAvatar?: string;
}): CommunityFeedDto {
  const current = getCommunityState();
  const newPost: CommunityPostDto = {
    id: `post-${Date.now()}`,
    project_id: params.projectId,
    project_title: params.projectTitle,
    project_type: params.projectType,
    client_name: params.clientName,
    location: params.location,
    venue_distance_km: 0,
    completed_date: 'Completed & Delivered',
    deliverables_summary: params.deliverablesSummary,
    creator_id: 'creator-me',
    creator_name: params.creatorName || 'Studio Creator',
    creator_handle: params.creatorHandle || '@studio',
    creator_specialization: 'Cabmora Creator Studio',
    creator_avatar: params.creatorAvatar || '',
    caption: params.caption,
    media_urls: params.mediaUrls,
    likes_count: 0,
    liked_by_me: false,
    comments: [],
    created_at: 'Just now',
  };
  void collaborationApi
    .shareCompletedJobToCommunity({
      project_id: params.projectId,
      project_title: params.projectTitle,
      project_type: params.projectType,
      client_name: params.clientName,
      location: params.location,
      deliverables_summary: params.deliverablesSummary,
      caption: params.caption,
      media_urls: params.mediaUrls,
    })
    .then((serverFeed) => saveCommunityState(serverFeed))
    .catch(() => undefined);

  return saveCommunityState({
    ...current,
    posts: [newPost, ...current.posts],
  });
}

export function toggleCommunityPostLike(postId: string): {
  state: CommunityFeedDto;
  autoFollowedCreatorName: string | null;
} {
  const current = getCommunityState();
  let autoFollowedCreatorName: string | null = null;
  let nextAutoFollowed = [...current.auto_followed_creator_ids];
  const nextFollowers: CommunityFollowerDto[] = [...current.followers];

  const nextPosts = current.posts.map((post) => {
    if (post.id !== postId) return post;
    const willLike = !post.liked_by_me;
    if (willLike && !nextAutoFollowed.includes(post.creator_id)) {
      nextAutoFollowed.push(post.creator_id);
      autoFollowedCreatorName = post.creator_name;
    }
    return {
      ...post,
      liked_by_me: willLike,
      likes_count: Math.max(0, post.likes_count + (willLike ? 1 : -1)),
    };
  });

  void collaborationApi
    .toggleLikeCommunityPost(postId)
    .then((serverFeed) => saveCommunityState(serverFeed))
    .catch(() => undefined);

  return {
    state: saveCommunityState({
      ...current,
      posts: nextPosts,
      followers: nextFollowers,
      followers_count: nextFollowers.length,
      auto_followed_creator_ids: nextAutoFollowed,
    }),
    autoFollowedCreatorName,
  };
}

export function addCommunityPostComment(params: {
  postId: string;
  text: string;
  authorName: string;
  authorRole: 'creator' | 'client';
  authorAvatar?: string;
}): CommunityFeedDto {
  const current = getCommunityState();
  const nextPosts = current.posts.map((post) =>
    post.id === params.postId
      ? {
          ...post,
          comments: [
            ...post.comments,
            {
              id: `cc-${Date.now()}`,
              author_name: params.authorName,
              author_role: params.authorRole,
              author_avatar: params.authorAvatar || '',
              text: params.text,
              created_at: 'Just now',
            },
          ],
        }
      : post,
  );
  void collaborationApi
    .commentOnCommunityPost(params.postId, {
      text: params.text,
      author_role: params.authorRole,
    })
    .then((serverFeed) => saveCommunityState(serverFeed))
    .catch(() => undefined);

  return saveCommunityState({ ...current, posts: nextPosts });
}

export function createCommunityCollaborationRequest(params: {
  postId: string;
  projectTitle: string;
  targetCreatorId: string;
  targetCreatorName: string;
  requesterName: string;
  requesterRole: 'creator' | 'client';
  requesterAvatar?: string;
  proposedRole: string;
  proposedDate: string;
  budgetOrSplit: string;
  message: string;
}): CommunityFeedDto {
  const current = getCommunityState();
  const req: CommunityCollaborationRequestDto = {
    id: `collab-${Date.now()}`,
    post_id: params.postId,
    project_title: params.projectTitle,
    requester_name: params.requesterName,
    requester_role: params.requesterRole,
    requester_avatar: params.requesterAvatar || '',
    target_creator_id: params.targetCreatorId,
    target_creator_name: params.targetCreatorName,
    proposed_role: params.proposedRole,
    proposed_date: params.proposedDate,
    budget_or_split: params.budgetOrSplit,
    message: params.message,
    status: 'pending',
    direction: 'outgoing',
    created_at: 'Just now',
  };
  void collaborationApi
    .requestCommunityCollaboration({
      post_id: params.postId,
      project_title: params.projectTitle,
      target_creator_id: params.targetCreatorId,
      target_creator_name: params.targetCreatorName,
      proposed_role: params.proposedRole,
      proposed_date: params.proposedDate,
      budget_or_split: params.budgetOrSplit,
      message: params.message,
      requester_role: params.requesterRole,
    })
    .then((serverFeed) => saveCommunityState(serverFeed))
    .catch(() => undefined);

  return saveCommunityState({
    ...current,
    collaborations: [req, ...current.collaborations],
  });
}

export function respondToCommunityCollaboration(
  requestId: string,
  action: 'accept' | 'decline',
): CommunityFeedDto {
  const current = getCommunityState();
  const mapped: 'accepted' | 'declined' = action === 'accept' ? 'accepted' : 'declined';
  const nextReqs = current.collaborations.map((r) =>
    r.id === requestId ? { ...r, status: mapped } : r,
  );
  void collaborationApi
    .respondCommunityCollaboration(requestId, action)
    .then((serverFeed) => saveCommunityState(serverFeed))
    .catch(() => undefined);
  return saveCommunityState({ ...current, collaborations: nextReqs });
}

export function getClientBookingsList(): CreatorBookingRequestDto[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BOOKINGS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CreatorBookingRequestDto[]) : [];
  } catch {
    return [];
  }
}

export function updateClientBookingItemStatus(
  bookingId: string,
  status: CreatorBookingRequestDto['status'],
): CreatorBookingRequestDto[] {
  const next = getClientBookingsList().map((b) => (b.id === bookingId ? { ...b, status } : b));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  void creatorLandingApi.updateMyCreatorBookingStatus(bookingId, status).catch(() => undefined);
  return next;
}

export type StudioTeamRole = 'coordinator' | 'admin' | 'creator' | 'customer';
export type StudioTeamStatus = 'active' | 'pending' | 'suspended';

export interface StudioTeamMember {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  role: StudioTeamRole;
  status: StudioTeamStatus;
  joined: string;
  avatar_url?: string | null;
}

export const INITIAL_STUDIO_TEAM_MEMBERS: StudioTeamMember[] = [];

export function getStudioTeamMembers(): StudioTeamMember[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TEAM_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StudioTeamMember[]) : [];
  } catch {
    return [];
  }
}

export function saveStudioTeamMembers(next: StudioTeamMember[]): StudioTeamMember[] {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TEAM_STORAGE_KEY, JSON.stringify(next));
      notifyUpdate();
    } catch {
      // ignore
    }
  }
  return next;
}
