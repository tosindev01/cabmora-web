import { apiFetch } from './client';
import { fetchPage, type QueryValue } from './pagination';

export type CreatorEnquiryStatus =
  | 'new'
  | 'contacted'
  | 'consultation_booked'
  | 'quoted'
  | 'won'
  | 'lost';

export type CreatorMeetingProvider = 'manual' | 'google_meet';

export interface CreatorEnquiryEvent {
  id: string;
  kind: string;
  actor_id: string | null;
  payload: Record<string, unknown>;
  occurred_at: string;
}

export type CreatorConsultationStatus = 'requested' | 'confirmed';

export interface CreatorConsultation {
  id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: CreatorConsultationStatus;
  meeting_url: string | null;
  provider: CreatorMeetingProvider;
  cancelled_at: string | null;
}

export interface CreatorEnquiry {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  whatsapp: string | null;
  email: string;
  phone: string | null;
  event_type: string;
  event_date: string | null;
  deadline: string | null;
  message: string;
  status: CreatorEnquiryStatus;
  allowed_next_statuses: CreatorEnquiryStatus[];
  assigned_to: string | null;
  assigned_to_name: string | null;
  customer_id: string | null;
  converted_project_id: string | null;
  budget_min_minor: number | null;
  budget_max_minor: number | null;
  created_at: string;
}

export interface CreatorExistingAccount {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
  is_customer: boolean;
}

export interface CreatorEnquiryDetail extends CreatorEnquiry {
  events: CreatorEnquiryEvent[];
  consultations: CreatorConsultation[];
  existing_account: CreatorExistingAccount | null;
}

export interface CreatorConversionResult {
  project_id: string;
  customer_id: string | null;
  invite_url: string | null;
  warning: string | null;
}

export interface CreatorEnquiryPatch {
  status?: CreatorEnquiryStatus;
  assigned_to?: string;
  budget_min_minor?: number;
  budget_max_minor?: number;
  first_name?: string;
  last_name?: string;
  phone?: string;
  whatsapp?: string;
  event_type?: string;
  message?: string;
  event_date?: string;
  deadline?: string;
}

export interface CreatorBookedSlot {
  consultation_id: string;
  enquiry_id: string;
  client_name: string;
  event_type: string;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  meeting_url: string | null;
}

export interface CreatorAvailability {
  start: string;
  end: string;
  booked: CreatorBookedSlot[];
}

export const listEnquiries = (params: Record<string, QueryValue>) =>
  fetchPage<CreatorEnquiry>('/creators/me/enquiries', params);

export const getEnquiry = (id: string) =>
  apiFetch<CreatorEnquiryDetail>(`/creators/me/enquiries/${encodeURIComponent(id)}`);

export const updateEnquiry = (id: string, patch: CreatorEnquiryPatch) =>
  apiFetch<CreatorEnquiry>(`/creators/me/enquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });

export const addNote = (id: string, body: string) =>
  apiFetch<CreatorEnquiryEvent>(`/creators/me/enquiries/${encodeURIComponent(id)}/notes`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });

export const scheduleConsultation = (
  id: string,
  body: { scheduled_at: string; duration_minutes?: number; meeting_url?: string },
) =>
  apiFetch<CreatorConsultation>(
    `/creators/me/enquiries/${encodeURIComponent(id)}/consultations`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );

export const confirmConsultation = (
  enquiryId: string,
  consultationId: string,
  body: { scheduled_at?: string; duration_minutes?: number; meeting_url?: string } = {},
) =>
  apiFetch<CreatorConsultation>(
    `/creators/me/enquiries/${encodeURIComponent(enquiryId)}/consultations/${encodeURIComponent(consultationId)}/confirm`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );

export const convertEnquiry = (
  id: string,
  body: {
    first_name: string;
    last_name: string;
    title: string;
    event_type?: string;
    event_date?: string;
    deadline?: string;
  },
) =>
  apiFetch<CreatorConversionResult>(`/creators/me/enquiries/${encodeURIComponent(id)}/convert`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

export const getAvailability = (start: string, end: string) =>
  apiFetch<CreatorAvailability>(
    `/creators/me/enquiries/availability?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
  );
