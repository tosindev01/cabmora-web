import type { CreatorEnquiryStatus } from '@cabmora/api-client';

export const ENQUIRY_STATUS_LABEL: Record<CreatorEnquiryStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  consultation_booked: 'Consultation booked',
  quoted: 'Quoted',
  won: 'Won',
  lost: 'Lost',
};

export const ENQUIRY_STATUS_PILL: Record<CreatorEnquiryStatus, string> = {
  new: 'bg-blue-50 text-blue-800 border border-blue-200',
  contacted: 'bg-purple-50 text-purple-800 border border-purple-200',
  consultation_booked: 'bg-gold/20 text-ink border border-gold/40',
  quoted: 'bg-amber-50 text-amber-900 border border-amber-200',
  won: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  lost: 'bg-ink/8 text-ink/50 border border-ink/10',
};

export const ENQUIRY_EVENT_LABEL: Record<string, string> = {
  received: 'Enquiry received',
  assigned: 'Assigned',
  status_changed: 'Status changed',
  details_changed: 'Details updated',
  note_added: 'Note',
  consultation_booked: 'Consultation booked',
  consultation_cancelled: 'Consultation cancelled',
  won: 'Won — project created',
  lost: 'Marked lost',
};

export function nameCase(value: string): string {
  return value
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatEnquiryDate(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatEnquiryDateTime(value: string): string {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatEnquiryBudget(min: number | null, max: number | null): string | null {
  if (min === null && max === null) return null;
  const money = (minor: number) =>
    (minor / 100).toLocaleString('en-GB', {
      style: 'currency',
      currency: 'GBP',
      maximumFractionDigits: 0,
    });
  if (min !== null && max !== null) {
    return min === max ? money(min) : `${money(min)} – ${money(max)}`;
  }
  return min !== null ? `From ${money(min)}` : `Up to ${money(max!)}`;
}
