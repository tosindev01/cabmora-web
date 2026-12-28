import { apiFetch } from './client';

export type CollaborationStatus =
  | 'pending_request'
  | 'accepted'
  | 'in_progress'
  | 'awaiting_review'
  | 'completed'
  | 'cancelled';

export type CollaborationPaymentStatus =
  | 'unpaid'
  | 'deposit_paid'
  | 'partially_paid'
  | 'paid';

export type CollaborationPaymentKind = 'deposit' | 'balance' | 'partial' | 'full';

export type CollaborationPaymentMethod =
  | 'bank_transfer'
  | 'card'
  | 'stripe'
  | 'cash'
  | 'other';

export interface ResponsibilityItemDto {
  id: string;
  title: string;
  assignee: 'lead' | 'collaborator' | 'both';
  done: boolean;
}

export interface CollaborateCreatorDto {
  id: string;
  name: string;
  first_name: string;
  email: string;
  studio_name: string;
  handle: string;
  specialty: string;
  location: string;
  avatar_url: string | null;
  initials: string;
  subscription_plan_code: string;
}

export interface CollaborationMilestoneDto {
  key: string;
  label: string;
  state: 'done' | 'pending' | 'active';
}

export interface CollaborationSummaryDto {
  id: string;
  project_id: string | null;
  project_title: string | null;
  project_stage: string | null;
  title: string;
  job_type: string;
  description: string;
  lead_creator: CollaborateCreatorDto;
  collaborator: CollaborateCreatorDto;
  lead_role: string;
  collaborator_role: string;
  viewer_role: 'lead' | 'collaborator';
  initiated_by_id: string;
  responsibilities: ResponsibilityItemDto[];
  shoot_date: string;
  shoot_time: string;
  location: string;
  cover_url: string | null;
  status: CollaborationStatus;
  agreed_fee_minor: number;
  deposit_amount_minor: number;
  deposit_paid_minor: number;
  total_paid_minor: number;
  confirmed_paid_minor: number;
  balance_due_minor: number;
  currency: string;
  payment_status: CollaborationPaymentStatus;
  last_payment_at: string | null;
  progress_percent: number;
  milestones: CollaborationMilestoneDto[];
  files_total: number;
  files_pending_review: number;
  files_approved: number;
  files_released: number;
  unread_messages: number;
  last_message_preview: string | null;
  last_message_at: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CollaborationMessageDto {
  id: string;
  collaboration_id: string;
  sender_id: string;
  sender_name: string;
  sender_avatar_url: string | null;
  sender_initials: string;
  is_me: boolean;
  body: string;
  attachment_url: string | null;
  attachment_filename: string | null;
  read_by_lead: boolean;
  read_by_collaborator: boolean;
  created_at: string;
}

export interface CollaborationFileDto {
  id: string;
  collaboration_id: string;
  project_id: string | null;
  uploader_id: string;
  uploader_name: string;
  uploader_role: 'lead' | 'collaborator' | string;
  filename: string;
  content_type: string;
  byte_size: number;
  assigned_category: string;
  url: string | null;
  download_url: string | null;
  approval_status: 'pending_review' | 'approved' | 'revision_requested';
  review_note: string;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  released_to_client: boolean;
  released_asset_id: string | null;
  released_at: string | null;
  created_at: string;
}

export interface CollaborationPaymentDto {
  id: string;
  collaboration_id: string;
  collaboration_title: string;
  payer_id: string;
  payer_name: string;
  payee_id: string;
  payee_name: string;
  direction: 'income' | 'expense';
  kind: CollaborationPaymentKind;
  amount_minor: number;
  currency: string;
  method: CollaborationPaymentMethod;
  status: 'recorded' | 'confirmed';
  reference: string;
  note: string;
  recorded_by_id: string;
  accepted_by_id: string | null;
  expense_id: string | null;
  paid_at: string;
  created_at: string;
}

export interface CollaborationActivityDto {
  id: string;
  collaboration_id: string;
  actor_id: string;
  actor_name: string;
  kind: string;
  summary: string;
  created_at: string;
}

export interface CollaboratorPartnerCardDto {
  creator: CollaborateCreatorDto;
  collaborations_count: number;
  completed_count: number;
  active_count: number;
  total_volume_minor: number;
  currency: string;
  last_collaboration_title: string | null;
  last_worked_at: string | null;
}

export interface CollaborateDashboardKpiDto {
  active_collaborations: number;
  pending_requests: number;
  completed_jobs: number;
  collaboration_income_minor: number;
  collaboration_expenses_minor: number;
  outstanding_receivable_minor: number;
  outstanding_payable_minor: number;
  currency: string;
}

export interface CollaborateDashboardDto {
  summary: CollaborateDashboardKpiDto;
  collaborations: CollaborationSummaryDto[];
  partners: CollaboratorPartnerCardDto[];
  directory: CollaborateCreatorDto[];
  payments: CollaborationPaymentDto[];
}

export interface CollaborationWorkspaceDto {
  collaboration: CollaborationSummaryDto;
  messages: CollaborationMessageDto[];
  files: CollaborationFileDto[];
  payments: CollaborationPaymentDto[];
  activities: CollaborationActivityDto[];
}

export interface CreateCollaborationPayload {
  collaborator_id: string;
  project_id?: string | null;
  title: string;
  job_type?: string;
  description?: string;
  lead_role?: string;
  collaborator_role?: string;
  responsibilities?: ResponsibilityItemDto[];
  shoot_date?: string;
  shoot_time?: string;
  location?: string;
  agreed_fee_minor: number;
  deposit_amount_minor?: number;
  currency?: string;
  initial_message?: string;
}

export interface UpdateCollaborationPayload {
  status?: CollaborationStatus;
  title?: string;
  job_type?: string;
  description?: string;
  lead_role?: string;
  collaborator_role?: string;
  responsibilities?: ResponsibilityItemDto[];
  shoot_date?: string;
  shoot_time?: string;
  location?: string;
  agreed_fee_minor?: number;
  deposit_amount_minor?: number;
}

export interface RecordCollaborationPaymentPayload {
  kind: CollaborationPaymentKind;
  amount_minor: number;
  method?: CollaborationPaymentMethod;
  reference?: string;
  note?: string;
}

export function getDashboard(): Promise<CollaborateDashboardDto> {
  return apiFetch<CollaborateDashboardDto>('/collaborate/dashboard');
}

export function searchCreators(q = ''): Promise<CollaborateCreatorDto[]> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiFetch<CollaborateCreatorDto[]>(`/collaborate/creators${qs}`);
}

export function createCollaboration(
  payload: CreateCollaborationPayload,
): Promise<CollaborationSummaryDto> {
  return apiFetch<CollaborationSummaryDto>('/collaborate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getWorkspace(collabId: string): Promise<CollaborationWorkspaceDto> {
  return apiFetch<CollaborationWorkspaceDto>(`/collaborate/${collabId}`);
}

export function respondToCollaboration(
  collabId: string,
  action: 'accept' | 'decline',
  note = '',
): Promise<CollaborationWorkspaceDto> {
  return apiFetch<CollaborationWorkspaceDto>(`/collaborate/${collabId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ action, note }),
  });
}

export function updateCollaboration(
  collabId: string,
  payload: UpdateCollaborationPayload,
): Promise<CollaborationWorkspaceDto> {
  return apiFetch<CollaborationWorkspaceDto>(`/collaborate/${collabId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function sendMessage(
  collabId: string,
  body: string,
  file?: File | null,
): Promise<CollaborationMessageDto> {
  const form = new FormData();
  form.append('body', body);
  if (file) {
    form.append('file', file);
  }
  return apiFetch<CollaborationMessageDto>(`/collaborate/${collabId}/messages`, {
    method: 'POST',
    body: form,
  });
}

export function markMessagesRead(collabId: string): Promise<{ marked_read: number }> {
  return apiFetch<{ marked_read: number }>(`/collaborate/${collabId}/messages/read`, {
    method: 'POST',
  });
}

export function uploadFile(
  collabId: string,
  file: File,
  assignedCategory = 'Deliverables',
): Promise<CollaborationFileDto> {
  const form = new FormData();
  form.append('file', file);
  form.append('assigned_category', assignedCategory);
  return apiFetch<CollaborationFileDto>(`/collaborate/${collabId}/files`, {
    method: 'POST',
    body: form,
  });
}

export function reviewFile(
  collabId: string,
  fileId: string,
  action: 'approve' | 'request_revision',
  note = '',
): Promise<CollaborationFileDto> {
  return apiFetch<CollaborationFileDto>(`/collaborate/${collabId}/files/${fileId}/review`, {
    method: 'PATCH',
    body: JSON.stringify({ action, note }),
  });
}

export function releaseFileToClient(
  collabId: string,
  fileId: string,
): Promise<CollaborationFileDto> {
  return apiFetch<CollaborationFileDto>(`/collaborate/${collabId}/files/${fileId}/release`, {
    method: 'POST',
  });
}

export function recordPayment(
  collabId: string,
  payload: RecordCollaborationPaymentPayload,
): Promise<CollaborationPaymentDto> {
  return apiFetch<CollaborationPaymentDto>(`/collaborate/${collabId}/payments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function acceptPayment(
  collabId: string,
  paymentId: string,
): Promise<CollaborationPaymentDto> {
  return apiFetch<CollaborationPaymentDto>(
    `/collaborate/${collabId}/payments/${paymentId}/accept`,
    {
      method: 'POST',
    },
  );
}
