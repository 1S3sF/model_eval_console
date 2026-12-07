import { ReportsView } from '@/components/reports-view';

export default async function ReportPage({ params }: { params: Promise<{ report_id: string }> }) {
  const { report_id } = await params;
  return <ReportsView reportId={report_id} />;
}
