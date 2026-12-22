import { apiFetch, apiUrl } from './client';

export type ReportPeriod = 'weekly' | 'monthly' | 'yearly';

export interface ReportProjectRowDto {
  id: string;
  title: string;
  client_name: string;
  event_type: string;
  stage: string;
  progress_percent: number;
  event_date?: string | null;
  deadline?: string | null;
  is_due: boolean;
}

export interface CreatorExpenseDto {
  id: string;
  category: string;
  description: string;
  amount_minor: number;
  currency: string;
  project_id?: string | null;
  expense_date: string;
  created_at: string;
}

export interface DailyActivityItemDto {
  id: string;
  date_label: string;
  timestamp_iso: string;
  kind: 'project' | 'booking' | 'income' | 'expense' | 'task' | 'message';
  title: string;
  detail: string;
  status: string;
  amount_minor?: number | null;
}

export interface DailyActivityGroupDto {
  date: string;
  completed_count: number;
  ongoing_count: number;
  items: DailyActivityItemDto[];
}

export interface CashFlowBucketDto {
  label: string;
  inflow_minor: number;
  outflow_minor: number;
  net_minor: number;
}

export interface CashFlowEntryDto {
  id: string;
  date: string;
  timestamp_iso: string;
  direction: 'in' | 'out';
  category: string;
  title: string;
  reference: string;
  amount_minor: number;
  running_balance_minor: number;
}

export interface ReportInvoiceRowDto {
  id: string;
  number: string;
  project_id: string;
  project_title: string;
  client_name: string;
  status: string;
  settlement: string;
  total_minor: number;
  paid_minor: number;
  balance_due_minor: number;
  currency: string;
  due_at?: string | null;
  created_at: string;
}

export interface CreatorReportDto {
  period: ReportPeriod;
  period_label: string;
  start_date: string;
  end_date: string;
  currency: string;
  clients_booked: number;
  projects_worked_on: number;
  completed_projects: number;
  upcoming_projects: number;
  projects_due: number;
  overall_progress_percent: number;
  projects: ReportProjectRowDto[];
  total_income_minor: number;
  total_expenses_minor: number;
  net_profit_minor: number;
  outstanding_minor: number;
  expenses: CreatorExpenseDto[];
  cash_flow_series: CashFlowBucketDto[];
  cash_flow_entries: CashFlowEntryDto[];
  invoices: ReportInvoiceRowDto[];
  completed_activities_count: number;
  ongoing_activities_count: number;
  daily_activities: DailyActivityGroupDto[];
}

export function getCreatorReport(period: ReportPeriod = 'monthly') {
  return apiFetch<CreatorReportDto>(`/creators/me/reports?period=${encodeURIComponent(period)}`);
}

export function reportPdfUrl(period: ReportPeriod = 'monthly') {
  return apiUrl(`/creators/me/reports/pdf?period=${encodeURIComponent(period)}`);
}

export function reportCsvUrl(period: ReportPeriod = 'monthly') {
  return apiUrl(`/creators/me/reports/csv?period=${encodeURIComponent(period)}`);
}

export function createCreatorExpense(payload: {
  category: string;
  description: string;
  amount_minor: number;
  currency?: string;
  project_id?: string | null;
  expense_date?: string | null;
}) {
  return apiFetch<CreatorExpenseDto>('/creators/me/expenses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteCreatorExpense(expenseId: string) {
  return apiFetch<void>(`/creators/me/expenses/${encodeURIComponent(expenseId)}`, {
    method: 'DELETE',
  });
}
