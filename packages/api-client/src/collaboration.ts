import { apiFetch } from './client';

export type TaskStatus = 'todo' | 'in_progress' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface ProjectTaskDto {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_at: string | null;
  assignee_id: string | null;
  created_by: string;
  created_at: string;
}

export type CallStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'completed';

export interface ProjectCallDto {
  id: string;
  project_id: string;
  project_title: string;
  requester_id: string;
  requester_name: string;
  recipient_id: string;
  recipient_name: string;
  title: string;
  notes: string;
  proposed_at: string;
  duration_minutes: number;
  status: CallStatus;
  meeting_room_id: string | null;
  meeting_url: string | null;
  responded_at: string | null;
  created_at: string;
}

export interface BriefingActionItemDto {
  kind: 'revision' | 'task' | 'deadline' | 'call' | 'comment';
  title: string;
  subtitle: string;
  project_id: string;
  project_title: string;
  url: string;
  priority: 'urgent' | 'high' | 'normal';
}

export interface CreatorReferralEntryDto {
  id: string;
  referred_name: string;
  referred_email: string;
  role: 'creator' | 'client';
  status: 'Invited' | 'Joined Studio' | 'First Project Booked' | 'Reward Paid';
  date: string;
  reward_amount: number;
  bonus_storage_gb: number;
}

export interface CreatorReferralSummaryDto {
  referral_code: string;
  referral_link: string;
  tier: string;
  next_tier: string;
  tier_progress_percent: number;
  total_earnings: number;
  pending_payouts: number;
  bonus_storage_gb: number;
  conversion_rate: number;
  referrals: CreatorReferralEntryDto[];
}

export interface AiGeneratedInvoiceApiDto {
  id: string;
  number?: string | null;
  project_id?: string | null;
  client: string;
  client_email: string;
  project: string;
  issued: string;
  due: string;
  amount: number;
  subtotal: number;
  total_minor?: number;
  currency?: string;
  tax_rate: number;
  tax_amount: number;
  status: 'Draft' | 'Issued' | 'Paid' | 'Outstanding' | 'Overdue';
  invoice_status?: string;
  pdf_url?: string | null;
  shared_with_client?: boolean;
  notes: string;
  generated_by_ai: boolean;
  line_items: {
    id: string;
    description: string;
    quantity: number;
    unit_price: number;
  }[];
}

export interface AiConversationSummaryDto {
  id: string;
  title: string;
  preview: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface AiMessageDto {
  id: string;
  conversation_id: string;
  sender: 'user' | 'ai';
  body: string;
  suggested_links: BriefingActionItemDto[];
  generated_invoice?: AiGeneratedInvoiceApiDto | null;
  created_at: string;
}

export interface AiConversationDetailDto {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: AiMessageDto[];
}

export interface ScreenSecurityStatusDto {
  session_token: string;
  locked: boolean;
  violation_count: number;
  reason: string | null;
  triggered_at: string | null;
}

export interface ClientBriefingDto {
  headline: string;
  summary_text: string;
  active_projects_count: number;
  photos_ready_count: number;
  pending_approvals_count: number;
  upcoming_calls_count: number;
  next_project_title: string;
  next_project_venue: string;
  venue_distance_km: number;
  venue_travel_time: string;
  deadline_iso: string;
  deadline_warning: string;
  action_items: BriefingActionItemDto[];
}

export interface CommunityCommentDto {
  id: string;
  author_id?: string | null;
  author_name: string;
  author_role: 'creator' | 'client';
  author_avatar: string;
  text: string;
  created_at: string;
  created_at_iso?: string | null;
}

export interface CommunityPostDto {
  id: string;
  project_id: string;
  project_title: string;
  project_type: string;
  client_name: string;
  location: string;
  venue_distance_km: number;
  completed_date: string;
  deliverables_summary: string;
  creator_id: string;
  creator_name: string;
  creator_handle: string;
  creator_specialization: string;
  creator_avatar: string;
  creator_subscription_plan_code?: string;
  creator_subscription_plan_name?: string;
  caption: string;
  media_urls: string[];
  likes_count: number;
  liked_by_me: boolean;
  is_archived?: boolean;
  comments: CommunityCommentDto[];
  created_at: string;
  created_at_iso?: string | null;
}

export interface CommunityMediaUploadDto {
  storage_ref: string;
  preview_url: string;
  media_type: 'image' | 'video';
  filename: string;
}

export interface CommunityFollowerDto {
  id: string;
  name: string;
  handle: string;
  role: 'creator' | 'client';
  specialization: string;
  avatar: string;
  followed_at: string;
  followed_at_iso?: string | null;
  auto_followed_via_like: boolean;
}

export interface CommunityCollaborationRequestDto {
  id: string;
  post_id: string;
  project_title: string;
  requester_name: string;
  requester_role: 'creator' | 'client';
  requester_avatar: string;
  target_creator_id: string;
  target_creator_name: string;
  proposed_role: string;
  proposed_date: string;
  budget_or_split: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined';
  direction: 'incoming' | 'outgoing';
  created_at: string;
}

export interface CommunityFeedDto {
  posts: CommunityPostDto[];
  followers: CommunityFollowerDto[];
  followers_count: number;
  collaborations: CommunityCollaborationRequestDto[];
  auto_followed_creator_ids: string[];
}

export interface CommunityFollowersDto {
  followers: CommunityFollowerDto[];
  followers_count: number;
}

export interface CommunityCreatorPortfolioItemDto {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  media_type: string;
  media_url: string;
  description: string;
  client_name: string;
  location: string;
  shoot_year: string;
  featured: boolean;
  gallery_images: string[];
}

export interface CommunityCreatorProfileDto {
  creator_id: string;
  name: string;
  studio_name: string;
  slug: string;
  handle: string;
  avatar_url: string;
  cover_url: string;
  specialization: string;
  categories: string[];
  bio: string;
  city: string;
  country: string;
  location: string;
  experience_years: number;
  team_size: string;
  currency: string;
  day_rate: number;
  socials: Record<string, string>;
  is_published: boolean;
  is_verified: boolean;
  joined_at: string;
  subscription_plan_code?: string;
  subscription_plan_name?: string;
  subscription_status?: string;
  followers_count: number;
  completed_jobs_count: number;
  posts_count: number;
  total_likes: number;
  followed_by_me: boolean;
  is_own_profile: boolean;
  posts: CommunityPostDto[];
  portfolio_items: CommunityCreatorPortfolioItemDto[];
  photos: string[];
  followers: CommunityFollowerDto[];
}

export interface StudioTeamMemberApiDto {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  role: 'coordinator' | 'admin' | 'creator' | 'customer';
  status: 'active' | 'pending' | 'suspended';
  joined: string;
  avatar_url?: string | null;
}

export interface StudioTeamMemberCreateApiResponse {
  member: StudioTeamMemberApiDto;
  invite_url: string;
}

export interface ProjectTeamAssignmentDto {
  member_id: string;
  /** ['all'] or empty means assigned to the whole project; otherwise specific stages. */
  stages: string[];
  role_note: string;
}

export interface ProjectSettingsApiDto {
  project_id: string;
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
  team_assignments?: ProjectTeamAssignmentDto[];
}

export interface WeatherDaySlotApiDto {
  label: string;
  temp_c: number;
  condition: string;
  wind_kmh: number;
  precip_chance: number;
}

export interface NextProjectWeatherApiDto {
  project_id: string;
  project_title: string;
  client_name: string;
  location: string;
  shoot_date: string;
  days_until_shoot: number;
  temp_c: number;
  temp_f: number;
  condition: string;
  humidity: number;
  wind_kmh: number;
  wind_direction: string;
  drone_status: string;
  uv_index: string;
  golden_hour: string;
  blue_hour: string;
  ai_lighting_note: string;
  location_image: string;
  hourly_slots: WeatherDaySlotApiDto[];
}

export interface ProjectLogisticsDto {
  project_id: string;
  project_title: string;
  location: string;
  studio_base: string;
  venue_distance_km: number;
  venue_travel_time: string;
  event_date_iso?: string | null;
  deadline_iso?: string | null;
  hours_remaining?: number | null;
  days_until_shoot?: number | null;
  deadline_level: 'critical' | 'warning' | 'on_track' | 'completed' | 'none';
  deadline_warning: string;
  weather?: NextProjectWeatherApiDto | null;
}

export interface CreatorBriefingDto {
  headline: string;
  summary_text: string;
  projects_in_progress: number;
  pending_tasks_count: number;
  revision_requests_count: number;
  unread_comments_count: number;
  upcoming_deadlines_count: number;
  pending_calls_count: number;
  action_items: BriefingActionItemDto[];
  next_project_weather?: NextProjectWeatherApiDto | null;
  new_clients?: {
    id: string;
    client_name: string;
    client_email: string;
    project_title: string;
    project_type: string;
    shoot_date: string;
    status: string;
    received_at: string;
    notes: string;
  }[];
  pending_messages?: {
    id: string;
    client_name: string;
    client_email: string;
    project_id: string;
    project_title: string;
    preview: string;
    received_at: string;
    unread: boolean;
  }[];
  referrals_summary?: CreatorReferralSummaryDto | null;
}

export interface ProjectCommentDto {
  id: string;
  project_id: string;
  asset_id: string | null;
  parent_id: string | null;
  point_x: number | null;
  point_y: number | null;
  author_id: string;
  author_name: string;
  author_avatar_url?: string | null;
  author_role?: string | null;
  body: string;
  kind: 'comment' | 'amendment';
  resolved: boolean;
  needs_action: boolean;
  created_at: string;
}

export function listProjectTasks(projectId: string) {
  return apiFetch<ProjectTaskDto[]>(`/projects/${encodeURIComponent(projectId)}/tasks`);
}

export function createProjectTask(
  projectId: string,
  payload: {
    title: string;
    description?: string;
    priority?: TaskPriority;
    due_at?: string | null;
  },
) {
  return apiFetch<ProjectTaskDto>(`/projects/${encodeURIComponent(projectId)}/tasks`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProjectTask(
  taskId: string,
  payload: {
    title?: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    due_at?: string | null;
  },
) {
  return apiFetch<ProjectTaskDto>(`/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteProjectTask(taskId: string) {
  return apiFetch<void>(`/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
}

export function listMyCalls() {
  return apiFetch<ProjectCallDto[]>('/calls');
}

export function listProjectCalls(projectId: string) {
  return apiFetch<ProjectCallDto[]>(`/projects/${encodeURIComponent(projectId)}/calls`);
}

export function requestProjectCall(
  projectId: string,
  payload: {
    title: string;
    proposed_at: string;
    duration_minutes?: number;
    notes?: string;
  },
) {
  return apiFetch<ProjectCallDto>(`/projects/${encodeURIComponent(projectId)}/calls`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function respondToProjectCall(
  callId: string,
  payload: {
    action: 'accept' | 'decline' | 'cancel' | 'complete' | 'reschedule';
    proposed_at?: string;
  },
) {
  return apiFetch<ProjectCallDto>(`/calls/${encodeURIComponent(callId)}/respond`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getCreatorBriefing() {
  return apiFetch<CreatorBriefingDto>('/creators/me/briefing');
}

export interface BriefingChatResponseDto {
  reply: string;
  conversation_id?: string | null;
  conversation_title?: string | null;
  suggested_links: BriefingActionItemDto[];
  generated_invoice?: AiGeneratedInvoiceApiDto | null;
  images?: { url: string; caption: string; tag: string }[];
}

export function listAiConversations() {
  return apiFetch<AiConversationSummaryDto[]>('/ai/conversations');
}

export function createAiConversation(title = 'New conversation') {
  return apiFetch<AiConversationSummaryDto>('/ai/conversations', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function getAiConversation(conversationId: string) {
  return apiFetch<AiConversationDetailDto>(
    `/ai/conversations/${encodeURIComponent(conversationId)}`,
  );
}

export function deleteAiConversation(conversationId: string) {
  return apiFetch<void>(`/ai/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
  });
}

export function shareAiInvoiceToClient(invoiceId: string) {
  return apiFetch<AiGeneratedInvoiceApiDto>(
    `/ai/invoices/${encodeURIComponent(invoiceId)}/share`,
    { method: 'POST' },
  );
}

export function chatCreatorBriefing(
  message: string,
  images: string[] = [],
  conversationId?: string | null,
) {
  return apiFetch<BriefingChatResponseDto>('/creators/me/briefing/chat', {
    method: 'POST',
    body: JSON.stringify({
      message,
      images,
      conversation_id: conversationId ?? null,
    }),
  });
}

export function createAiGeneratedInvoice(payload: {
  client_name: string;
  client_email: string;
  project_title: string;
  amount: number;
  include_drone?: boolean;
  include_rehearsal?: boolean;
  custom_description?: string;
}) {
  return apiFetch<AiGeneratedInvoiceApiDto>('/creators/me/invoices/ai-generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function listAiGeneratedInvoices() {
  return apiFetch<AiGeneratedInvoiceApiDto[]>('/creators/me/invoices/ai');
}

export function getMyCreatorReferrals() {
  return apiFetch<CreatorReferralSummaryDto>('/creators/me/referrals');
}

export function inviteCreatorReferral(payload: {
  name: string;
  email: string;
  role: 'creator' | 'client';
  personal_note?: string;
}) {
  return apiFetch<CreatorReferralSummaryDto>('/creators/me/referrals/invite', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function recordScreenSecurityViolation(payload: {
  event_type:
    | 'screenshot_shortcut'
    | 'focus_loss'
    | 'qr_camera_trap'
    | 'context_menu'
    | 'camera_detected';
  route: string;
  details?: string;
  session_token: string;
}) {
  return apiFetch<ScreenSecurityStatusDto>('/security/screen-violation', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function triggerOpticalQrCameraTrap(sessionToken: string) {
  return apiFetch<ScreenSecurityStatusDto>(
    `/security/camera-trap/${encodeURIComponent(sessionToken)}`,
  );
}

export function getOpticalQrCameraTrapStatus(sessionToken: string) {
  return apiFetch<ScreenSecurityStatusDto>(
    `/security/camera-trap/${encodeURIComponent(sessionToken)}/status`,
  );
}

export function resetOpticalQrCameraTrap(sessionToken: string) {
  return apiFetch<ScreenSecurityStatusDto>(
    `/security/camera-trap/${encodeURIComponent(sessionToken)}/reset`,
    { method: 'POST' },
  );
}

export function getClientBriefing() {
  return apiFetch<ClientBriefingDto>('/clients/me/briefing');
}

export function chatClientBriefing(
  message: string,
  images: string[] = [],
  conversationId?: string | null,
) {
  return apiFetch<BriefingChatResponseDto>('/clients/me/briefing/chat', {
    method: 'POST',
    body: JSON.stringify({
      message,
      images,
      conversation_id: conversationId ?? null,
    }),
  });
}

export function getCommunityFeed() {
  return apiFetch<CommunityFeedDto>('/community/feed');
}

export function getCommunityCreatorProfile(creatorId: string) {
  return apiFetch<CommunityCreatorProfileDto>(
    `/community/creators/${encodeURIComponent(creatorId)}`,
  );
}

export function toggleFollowCommunityCreator(creatorId: string) {
  return apiFetch<CommunityCreatorProfileDto>(
    `/community/creators/${encodeURIComponent(creatorId)}/follow`,
    { method: 'POST' },
  );
}

export function shareCompletedJobToCommunity(payload: {
  project_id: string;
  project_title: string;
  project_type?: string;
  client_name?: string;
  location?: string;
  deliverables_summary?: string;
  caption: string;
  media_urls?: string[];
  asset_ids?: string[];
}) {
  return apiFetch<CommunityFeedDto>('/community/posts/share-completed-job', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function uploadCommunityMedia(file: File) {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<CommunityMediaUploadDto>('/community/media/upload', {
    method: 'POST',
    body: form,
  });
}

export function toggleLikeCommunityPost(postId: string) {
  return apiFetch<CommunityFeedDto>(`/community/posts/${encodeURIComponent(postId)}/like`, {
    method: 'POST',
  });
}

export function commentOnCommunityPost(
  postId: string,
  payload: { text: string; author_role?: 'creator' | 'client' },
) {
  return apiFetch<CommunityFeedDto>(`/community/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCommunityPost(
  postId: string,
  payload: {
    caption?: string;
    project_title?: string;
    project_type?: string;
    location?: string;
    deliverables_summary?: string;
  },
) {
  return apiFetch<CommunityFeedDto>(`/community/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function archiveCommunityPost(postId: string, archived: boolean) {
  return apiFetch<CommunityFeedDto>(`/community/posts/${encodeURIComponent(postId)}/archive`, {
    method: 'POST',
    body: JSON.stringify({ archived }),
  });
}

export function deleteCommunityPost(postId: string) {
  return apiFetch<CommunityFeedDto>(`/community/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });
}

export function requestCommunityCollaboration(payload: {
  post_id: string;
  project_title: string;
  target_creator_id: string;
  target_creator_name: string;
  proposed_role: string;
  proposed_date: string;
  budget_or_split: string;
  message: string;
  requester_role?: 'creator' | 'client';
}) {
  return apiFetch<CommunityFeedDto>('/community/collaborations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function respondCommunityCollaboration(
  collabId: string,
  action: 'accept' | 'decline',
) {
  return apiFetch<CommunityFeedDto>(
    `/community/collaborations/${encodeURIComponent(collabId)}/respond`,
    {
      method: 'POST',
      body: JSON.stringify({ action }),
    },
  );
}

export function listProjectComments(projectId: string) {
  return apiFetch<ProjectCommentDto[]>(`/projects/${encodeURIComponent(projectId)}/comments`);
}

export function addProjectComment(
  projectId: string,
  payload: {
    body: string;
    asset_id?: string | null;
    parent_id?: string | null;
    point_x?: number | null;
    point_y?: number | null;
    kind?: 'comment' | 'amendment';
  },
) {
  return apiFetch<ProjectCommentDto>(`/projects/${encodeURIComponent(projectId)}/comments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resolveComment(commentId: string) {
  return apiFetch<ProjectCommentDto>(`/comments/${encodeURIComponent(commentId)}/resolve`, {
    method: 'POST',
  });
}

export function reopenComment(commentId: string) {
  return apiFetch<ProjectCommentDto>(`/comments/${encodeURIComponent(commentId)}/reopen`, {
    method: 'POST',
  });
}

export function getCommunityFollowers(creatorId?: string) {
  const query = creatorId ? `?creator_id=${encodeURIComponent(creatorId)}` : '';
  return apiFetch<CommunityFollowersDto>(`/community/followers${query}`);
}

export function listCreatorTeamMembers() {
  return apiFetch<StudioTeamMemberApiDto[]>('/creators/me/team');
}

export function createCreatorTeamMember(payload: {
  first_name: string;
  last_name: string;
  email: string;
  role: 'coordinator' | 'admin' | 'creator' | 'customer';
}) {
  return apiFetch<StudioTeamMemberCreateApiResponse>('/creators/me/team', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCreatorTeamMember(
  memberId: string,
  payload: {
    role?: 'coordinator' | 'admin' | 'creator' | 'customer';
    status?: 'active' | 'pending' | 'suspended';
  },
) {
  return apiFetch<StudioTeamMemberApiDto>(`/creators/me/team/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function listAllProjectSettings() {
  return apiFetch<ProjectSettingsApiDto[]>('/projects/settings/all');
}

export function getProjectSettings(projectId: string) {
  return apiFetch<ProjectSettingsApiDto>(`/projects/${encodeURIComponent(projectId)}/settings`);
}

export function updateProjectSettings(
  projectId: string,
  payload: Omit<ProjectSettingsApiDto, 'project_id'>,
) {
  return apiFetch<ProjectSettingsApiDto>(`/projects/${encodeURIComponent(projectId)}/settings`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function updateProjectTeamAssignments(
  projectId: string,
  teamAssignments: ProjectTeamAssignmentDto[],
) {
  return apiFetch<ProjectSettingsApiDto>(
    `/projects/${encodeURIComponent(projectId)}/team-assignments`,
    {
      method: 'PUT',
      body: JSON.stringify({ team_assignments: teamAssignments }),
    },
  );
}

export interface DirectMessageItemDto {
  id: string;
  project_id: string;
  sender_id: string;
  sender_role: 'customer' | 'creator' | 'admin';
  sender_name: string;
  body: string;
  attachment_url?: string | null;
  created_at: string;
}

export interface DirectMessageThreadDto {
  project_id: string;
  project_title: string;
  client_id?: string | null;
  client_name: string;
  client_email: string;
  stage: string;
  unread_count: number;
  last_message_preview: string;
  last_message_at?: string | null;
  messages: DirectMessageItemDto[];
}

export interface MessageAutoReplySettingDto {
  enabled: boolean;
  updated_at?: string | null;
}

export function listMessageThreads() {
  return apiFetch<DirectMessageThreadDto[]>('/messages/threads');
}

export function sendDirectMessage(projectId: string, body: string, attachmentUrl?: string) {
  return apiFetch<DirectMessageItemDto>(
    `/messages/threads/${encodeURIComponent(projectId)}`,
    {
      method: 'POST',
      body: JSON.stringify({
        body,
        attachment_url: attachmentUrl ?? null,
      }),
    },
  );
}

export function markThreadRead(projectId: string) {
  return apiFetch<void>(`/messages/threads/${encodeURIComponent(projectId)}/read`, {
    method: 'POST',
  });
}

export function getMessageAutoReply() {
  return apiFetch<MessageAutoReplySettingDto>('/messages/auto-reply');
}

export function updateMessageAutoReply(enabled: boolean) {
  return apiFetch<MessageAutoReplySettingDto>('/messages/auto-reply', {
    method: 'PUT',
    body: JSON.stringify({ enabled }),
  });
}

export function getProjectLogistics(projectId: string) {
  return apiFetch<ProjectLogisticsDto>(
    `/projects/${encodeURIComponent(projectId)}/logistics`,
  );
}

// ── Gallery Design, Media, Folders & Sharing ────────────────────────────────

export type GalleryLookAndFeel =
  | 'classic'
  | 'fine'
  | 'minimal'
  | 'airy'
  | 'spotlight'
  | 'editorial'
  | 'expressive'
  | 'folk'
  | 'soft'
  | 'storyline'
  | 'organized'
  | 'curated';

export type GalleryColorPalette =
  | 'noir-gold'
  | 'ivory-forest'
  | 'warm-sand'
  | 'obsidian-silver'
  | 'espresso-cream'
  | 'slate-mist'
  | 'champagne-noir'
  | 'sage-linen'
  | 'pure-white'
  | 'midnight-ink'
  | 'custom';

export interface GalleryCustomColorsDto {
  background: string;
  surface: string;
  text: string;
  accent: string;
}

export type GalleryCoverStyle = 'framed' | 'full-bleed' | 'split' | 'minimal';
export type GallerySceneHeaderStyle = 'editorial' | 'centered' | 'minimal' | 'banner';
export type GalleryGridStyle = 'masonry' | 'editorial' | 'uniform' | 'large';

export interface GalleryDesignDto {
  project_id: string;
  look_and_feel: GalleryLookAndFeel;
  color_palette: GalleryColorPalette;
  custom_colors?: GalleryCustomColorsDto;
  cover_style: GalleryCoverStyle;
  scene_header_style: GallerySceneHeaderStyle;
  grid_style: GalleryGridStyle;
  cover_asset_id: string | null;
  gallery_title: string;
  gallery_subtitle: string;
  event_date_label: string;
  welcome_note: string;
  status: 'offline' | 'live';
  allow_guest_comments: boolean;
  allow_favorites: boolean;
  template_name: string;
}

export type GalleryDesignUpdateDto = Omit<GalleryDesignDto, 'project_id'>;

export interface SendGalleryToClientRequestDto {
  release_all?: boolean;
  share_label?: string;
  message?: string;
}

export interface SendGalleryToClientResponseDto {
  share_id: string;
  share_url: string;
  released_count: number;
  status: 'live';
  notified_message_id: string | null;
}

export interface ProjectAssetDto {
  id: string;
  project_id: string;
  filename: string;
  kind: string;
  content_hash: string;
  renditions_ready: boolean;
  released: boolean;
  folder_id: string | null;
  url: string | null;
  is_original: boolean;
  content_type: string | null;
  preview_pending?: boolean;
  preview_failed?: boolean;
  supersedes_count?: number;
}

export interface ProjectFolderDto {
  id: string;
  name: string;
  position: number;
  asset_count: number;
}

export interface ProjectUploadRequestDto {
  content_hash: string;
  filename: string;
  content_type: string;
  byte_size: number;
}

export interface ProjectUploadAuthorisationDto {
  key: string;
  ticket: {
    upload_id: string;
    part_size: number;
    part_urls: string[];
  } | null;
  asset: ProjectAssetDto | null;
}

export interface ProjectShareDto {
  id: string;
  label: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  last_viewed_at: string | null;
  views: number;
  active: boolean;
  photograph_count: number | null;
}

export interface IssuedProjectShareDto extends ProjectShareDto {
  url: string;
}

export function getProjectGalleryDesign(projectId: string) {
  return apiFetch<GalleryDesignDto>(
    `/projects/${encodeURIComponent(projectId)}/gallery-design`,
  );
}

export function updateProjectGalleryDesign(
  projectId: string,
  payload: GalleryDesignUpdateDto,
) {
  return apiFetch<GalleryDesignDto>(
    `/projects/${encodeURIComponent(projectId)}/gallery-design`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export function sendGalleryToClient(
  projectId: string,
  payload: SendGalleryToClientRequestDto = {},
) {
  return apiFetch<SendGalleryToClientResponseDto>(
    `/projects/${encodeURIComponent(projectId)}/gallery/send-to-client`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function listProjectAssets(projectId: string) {
  return apiFetch<ProjectAssetDto[]>(`/projects/${encodeURIComponent(projectId)}/assets`);
}

export function requestProjectUpload(projectId: string, body: ProjectUploadRequestDto) {
  return apiFetch<ProjectUploadAuthorisationDto>(
    `/projects/${encodeURIComponent(projectId)}/uploads`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export function confirmProjectUpload(
  projectId: string,
  body: ProjectUploadRequestDto & {
    upload_id: string;
    etags: string[];
    replaces?: string;
  },
) {
  return apiFetch<ProjectAssetDto>(
    `/projects/${encodeURIComponent(projectId)}/uploads/confirm`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export function releaseProjectAssets(
  projectId: string,
  assetIds: string[] | null,
  released = true,
  message = '',
) {
  return apiFetch<ProjectAssetDto[]>(
    `/projects/${encodeURIComponent(projectId)}/assets/release`,
    {
      method: 'POST',
      body: JSON.stringify({
        asset_ids: assetIds,
        released,
        message: message || undefined,
      }),
    },
  );
}

export function deleteProjectAsset(projectId: string, assetId: string) {
  return apiFetch<{ removed: number }>(
    `/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(assetId)}`,
    { method: 'DELETE' },
  );
}

export function listProjectFolders(projectId: string) {
  return apiFetch<ProjectFolderDto[]>(`/projects/${encodeURIComponent(projectId)}/folders`);
}

export function createProjectFolder(projectId: string, name: string) {
  return apiFetch<ProjectFolderDto>(`/projects/${encodeURIComponent(projectId)}/folders`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function renameProjectFolder(projectId: string, folderId: string, name: string) {
  return apiFetch<ProjectFolderDto>(
    `/projects/${encodeURIComponent(projectId)}/folders/${encodeURIComponent(folderId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    },
  );
}

export function deleteProjectFolder(projectId: string, folderId: string) {
  return apiFetch<{ moved: number }>(
    `/projects/${encodeURIComponent(projectId)}/folders/${encodeURIComponent(folderId)}`,
    { method: 'DELETE' },
  );
}

export function fileProjectAssets(
  projectId: string,
  assetIds: string[],
  folderId: string | null,
) {
  return apiFetch<{ moved: number }>(
    `/projects/${encodeURIComponent(projectId)}/folders/assets`,
    {
      method: 'PUT',
      body: JSON.stringify({ asset_ids: assetIds, folder_id: folderId }),
    },
  );
}

export function listProjectShares(projectId: string) {
  return apiFetch<ProjectShareDto[]>(`/projects/${encodeURIComponent(projectId)}/shares`);
}

export function createProjectShare(
  projectId: string,
  label = '',
  assetIds: string[] | null = null,
) {
  return apiFetch<IssuedProjectShareDto>(
    `/projects/${encodeURIComponent(projectId)}/shares`,
    {
      method: 'POST',
      body: JSON.stringify({ label, asset_ids: assetIds }),
    },
  );
}

export function revokeProjectShare(projectId: string, shareId: string) {
  return apiFetch<ProjectShareDto>(
    `/projects/${encodeURIComponent(projectId)}/shares/${encodeURIComponent(shareId)}`,
    { method: 'DELETE' },
  );
}

export interface DistanceCalculateResponseDto {
  origin: string;
  destination: string;
  origin_resolved: string;
  destination_resolved: string;
  distance_km: number;
  distance_miles: number;
  duration_minutes: number;
  duration_text: string;
  route_type: 'driving' | 'estimated_driving';
  google_maps_url: string;
}

export function calculateDrivingDistance(origin: string, destination: string) {
  return apiFetch<DistanceCalculateResponseDto>('/projects/calculate-distance', {
    method: 'POST',
    body: JSON.stringify({ origin, destination }),
  });
}

export interface WatermarkSettingsApiDto {
  config: Record<string, unknown>;
  updated_at?: string | null;
}

export function getWatermarkSettings() {
  return apiFetch<WatermarkSettingsApiDto>('/creators/me/watermark-settings');
}

export function updateWatermarkSettings(config: Record<string, unknown>) {
  return apiFetch<WatermarkSettingsApiDto>('/creators/me/watermark-settings', {
    method: 'PUT',
    body: JSON.stringify({ config }),
  });
}

export interface GalleryFavoritesDto {
  my_favorite_asset_ids: string[];
  favorite_counts: Record<string, number>;
  total_favorites?: number;
  asset_id?: string;
  favorited?: boolean;
}

export function listProjectFavorites(projectId: string) {
  return apiFetch<GalleryFavoritesDto>(
    `/projects/${encodeURIComponent(projectId)}/favorites`,
  );
}

export function toggleProjectFavorite(projectId: string, assetId: string) {
  return apiFetch<GalleryFavoritesDto>(
    `/projects/${encodeURIComponent(projectId)}/favorites/${encodeURIComponent(assetId)}/toggle`,
    { method: 'POST' },
  );
}

export function listSharedGalleryFavorites(token: string, guestKey = '') {
  const qs = guestKey ? `?guest_key=${encodeURIComponent(guestKey)}` : '';
  return apiFetch<GalleryFavoritesDto>(
    `/shared/${encodeURIComponent(token)}/favorites${qs}`,
  );
}

export function toggleSharedGalleryFavorite(
  token: string,
  assetId: string,
  guestKey = '',
  guestName = '',
) {
  return apiFetch<GalleryFavoritesDto>(
    `/shared/${encodeURIComponent(token)}/favorites/${encodeURIComponent(assetId)}/toggle`,
    {
      method: 'POST',
      body: JSON.stringify({ guest_key: guestKey, guest_name: guestName }),
    },
  );
}

export function getCallIceServers() {
  return apiFetch<{ ice_servers: RTCIceServer[]; turn_configured: boolean }>(
    '/calls/ice-servers',
  );
}
