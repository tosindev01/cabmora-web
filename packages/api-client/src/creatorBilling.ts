import { apiFetch, apiUrl } from './client';
import { fetchPage, type QueryValue } from './pagination';
import type {
  BillingStats,
  Invoice,
  InvoiceDetail,
  Payment,
  PaymentMethod,
  PaymentRow,
  Refund,
} from './types';

export interface CreateCreatorInvoiceRequest {
  project_id: string;
  customer_id?: string | null;
  due_at: string;
  currency?: string;
  notes?: string;
  line_items: {
    description: string;
    quantity: number;
    unit_amount_minor: number;
  }[];
}

export function getBillingStats() {
  return apiFetch<BillingStats>('/admin/billing/stats');
}

export function listInvoices(params: Record<string, QueryValue> = {}) {
  return fetchPage<Invoice>('/admin/invoices', params);
}

export function getInvoice(invoiceId: string) {
  return apiFetch<InvoiceDetail>(`/admin/invoices/${encodeURIComponent(invoiceId)}`);
}

export function createInvoice(body: CreateCreatorInvoiceRequest) {
  return apiFetch<InvoiceDetail>('/admin/invoices', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function issueInvoice(invoiceId: string) {
  return apiFetch<InvoiceDetail>(`/admin/invoices/${encodeURIComponent(invoiceId)}/issue`, {
    method: 'POST',
  });
}

export function voidInvoice(invoiceId: string) {
  return apiFetch<InvoiceDetail>(`/admin/invoices/${encodeURIComponent(invoiceId)}/void`, {
    method: 'POST',
  });
}

export function recordPayment(
  invoiceId: string,
  body: { amount_minor: number; method: PaymentMethod; reference?: string },
) {
  return apiFetch<Payment>(`/admin/invoices/${encodeURIComponent(invoiceId)}/payments`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function listPayments(params: Record<string, QueryValue> = {}) {
  return fetchPage<PaymentRow>('/admin/payments', params);
}

export function confirmPayment(paymentId: string) {
  return apiFetch<Payment>(`/admin/payments/${encodeURIComponent(paymentId)}/confirm`, {
    method: 'POST',
  });
}

export function refundPayment(
  paymentId: string,
  body: { amount_minor: number; reason: string },
) {
  return apiFetch<Refund>(`/admin/payments/${encodeURIComponent(paymentId)}/refunds`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function invoicePdfUrl(invoiceId: string) {
  return apiUrl(`/admin/invoices/${encodeURIComponent(invoiceId)}/pdf`);
}
