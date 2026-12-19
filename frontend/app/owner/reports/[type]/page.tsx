'use client';

import { useParams } from 'next/navigation';
import ReportDownloadPanel, {
  ReportMetaConfig,
} from '@/components/ReportDownloadPanel';

const OWNER_REPORTS: Record<string, ReportMetaConfig> = {
  orders: {
    type: 'orders',
    title: 'Restaurant Orders Report',
    description:
      'Download detailed order records for all of your restaurants or filter by a specific restaurant.',
  },
  'revenue-summary': {
    type: 'revenue-summary',
    title: 'Revenue Summary Report',
    description:
      'Daily revenue, completed order count, and cancellations grouped by restaurant.',
  },
  'menu-performance': {
    type: 'menu-performance',
    title: 'Menu Performance Report',
    description:
      'Top-selling menu items ranked by quantity sold and gross sales across your selected restaurant(s).',
  },
};

export default function OwnerReportPage() {
  const params = useParams<{ type: string }>();
  const type = params?.type || 'orders';
  const config = OWNER_REPORTS[type] || OWNER_REPORTS.orders;

  return <ReportDownloadPanel role="owner" config={config} />;
}
