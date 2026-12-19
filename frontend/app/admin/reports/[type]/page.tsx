'use client';

import { useParams } from 'next/navigation';
import ReportDownloadPanel, {
  ReportMetaConfig,
} from '@/components/ReportDownloadPanel';

const ADMIN_REPORTS: Record<string, ReportMetaConfig> = {
  orders: {
    type: 'orders',
    title: 'Platform Orders Report',
    description:
      'Export all orders across QuickBite with restaurant, customer, delivery agent, payment status, and fee breakdown.',
  },
  analytics: {
    type: 'analytics',
    title: 'Revenue & Analytics Report',
    description:
      'Daily aggregated order volume, gross revenue, and platform fee totals.',
  },
  users: {
    type: 'users',
    title: 'Users Report',
    description:
      'Export registered platform users including role, approval status, contact details, and join date.',
  },
  restaurants: {
    type: 'restaurants',
    title: 'Restaurants Report',
    description:
      'Export active partner restaurants with cuisine, owner, verification status, and ratings.',
  },
  'delivery-agents': {
    type: 'delivery-agents',
    title: 'Delivery Agents Report',
    description:
      'Export all delivery agents, their approval status, contact details, and onboarding dates.',
  },
  applications: {
    type: 'applications',
    title: 'Pending Applications Report',
    description:
      'Export pending restaurant owner and delivery agent applications awaiting admin review.',
  },
};

export default function AdminReportPage() {
  const params = useParams<{ type: string }>();
  const type = params?.type || 'orders';
  const config = ADMIN_REPORTS[type] || ADMIN_REPORTS.orders;

  return <ReportDownloadPanel role="admin" config={config} />;
}
