import { UserRole } from '../users/entities/user.entity';

export type ReportFormat = 'csv' | 'xlsx';

export interface ReportColumn {
  header: string;
  key: string;
  width?: number;
  numFmt?: string;
  align?: 'left' | 'center' | 'right';
}

export interface ReportMeta {
  title: string;
  dateRangeLabel: string;
  scopeLabel?: string;
  generatedBy: string;
  generatedAt: string;
}

export interface ReportResult {
  title: string;
  filePrefix: string;
  columns: ReportColumn[];
  rows: Record<string, any>[];
  totalsRow?: Record<string, any>;
  scopeLabel?: string;
}

export interface ReportQueryOptions {
  format?: string;
  from?: string;
  to?: string;
  restaurantId?: string;
}

export const MAX_ROWS_BY_ROLE: Record<UserRole, number> = {
  [UserRole.ADMIN]: 10000,
  [UserRole.OWNER]: 5000,
  [UserRole.AGENT]: 5000,
  [UserRole.CUSTOMER]: 1000,
};

export const ROLE_ALLOWED_REPORTS: Record<UserRole, string[]> = {
  [UserRole.ADMIN]: [
    'orders',
    'analytics',
    'users',
    'restaurants',
    'delivery-agents',
    'agents',
    'applications',
  ],
  [UserRole.OWNER]: ['orders', 'revenue-summary', 'menu-performance'],
  [UserRole.AGENT]: ['deliveries', 'earnings'],
  [UserRole.CUSTOMER]: ['orders'],
};
