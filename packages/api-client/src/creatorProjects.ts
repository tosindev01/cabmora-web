import { apiFetch } from './client';
import { fetchPage, type QueryValue } from './pagination';
import type { Project, ProjectDetail, ProjectStage } from './types';

export interface CreatorCustomerOption {
  id: string;
  full_name: string;
  email: string;
}

export interface CreatorCustomerCreate {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
}

export interface CreatorCustomerCreateResult {
  id: string;
  full_name: string;
  email: string;
  invite_url?: string | null;
  already_existed?: boolean;
}

export interface ProjectClientInviteRequest {
  email?: string;
  first_name?: string;
  last_name?: string;
}

export interface ProjectClientInviteResult {
  customer_id: string;
  full_name: string;
  email: string;
  invite_url: string;
  link_kind: 'invite' | 'portal';
  already_existed: boolean;
}

export interface CreatorProjectCreate {
  title: string;
  event_type: string;
  customer_id?: string | null;
  description?: string;
  location?: string;
  event_date?: string | null;
  deadline?: string | null;
  price_minor?: number | null;
  currency?: string;
  stage?: ProjectStage;
}

export interface CreatorProjectPatch {
  title?: string;
  event_type?: string;
  customer_id?: string | null;
  description?: string;
  location?: string;
  event_date?: string | null;
  deadline?: string | null;
  price_minor?: number | null;
  currency?: string;
  watermark_policy?: 'until_paid' | 'always' | 'never';
  release_mode?: 'selective' | 'all_at_once';
  require_approval_before_delivery?: boolean;
  require_payment_before_delivery?: boolean;
  allow_client_sharing?: boolean;
  allow_downloads?: boolean;
}

export function listProjects(params: Record<string, QueryValue> = {}) {
  return fetchPage<Project>('/creators/me/projects', params);
}

export function listCustomers(q?: string) {
  const query = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiFetch<CreatorCustomerOption[]>(`/creators/me/projects/customers${query}`);
}

export function createCustomer(body: CreatorCustomerCreate) {
  return apiFetch<CreatorCustomerCreateResult>('/creators/me/projects/customers', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function createProject(body: CreatorProjectCreate) {
  return apiFetch<Project>('/creators/me/projects', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getProject(projectId: string) {
  return apiFetch<ProjectDetail>(`/creators/me/projects/${encodeURIComponent(projectId)}`);
}

export function updateProject(projectId: string, patch: CreatorProjectPatch) {
  return apiFetch<Project>(`/creators/me/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function changeProjectStage(projectId: string, stage: ProjectStage) {
  return apiFetch<Project>(`/creators/me/projects/${encodeURIComponent(projectId)}/stage`, {
    method: 'POST',
    body: JSON.stringify({ stage }),
  });
}

export function assignProjectClientInvite(
  projectId: string,
  body: ProjectClientInviteRequest = {},
) {
  return apiFetch<ProjectClientInviteResult>(
    `/creators/me/projects/${encodeURIComponent(projectId)}/client-invite`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}
