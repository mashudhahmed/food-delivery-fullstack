'use client';

import { useParams } from 'next/navigation';
import ReportDownloadPanel, {
  ReportMetaConfig,
} from '@/components/ReportDownloadPanel';

const AGENT_REPORTS: Record<string, ReportMetaConfig> = {
  deliveries: {
    type: 'deliveries',
    title: 'Delivery History Report',
    description:
      'Export your assigned delivery history with pickup restaurants, drop-off addresses, statuses, and fees.',
  },
  earnings: {
    type: 'earnings',
    title: 'Delivery Earnings Report',
    description:
      'Export completed deliveries and total delivery fee earnings over your selected date range.',
  },
};

export default function AgentReportPage() {
  const params = useParams<{ type: string }>();
  const type = params?.type || 'deliveries';
  const config = AGENT_REPORTS[type] || AGENT_REPORTS.deliveries;

  return <ReportDownloadPanel role="agent" config={config} />;
}
