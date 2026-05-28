import api from './axios';

export type ReportType = 'sales' | 'inventory' | 'hr' | 'finance' | 'custom';
export type ReportFormat = 'pdf' | 'excel';

export interface ReportMeta {
  id: string;
  name: string;
  description: string;
  type: ReportType;
  format: ReportFormat[];
}

export interface ReportDownload {
  url: string;
  filename: string;
  expiresAt: string;
}

export const reportsApi = {
  getReportTypes: () => api.get<ReportMeta[]>('/reports/types'),

  generate: (params: {
    type: ReportType;
    reportId: string;
    from: string;
    to: string;
    format: ReportFormat;
  }) =>
    api.get<ReportDownload>(`/reports/${params.reportId}`, {
      params: { from: params.from, to: params.to, format: params.format },
    }),

  getRecent: () => api.get<ReportDownload[]>('/reports/recent'),
};
