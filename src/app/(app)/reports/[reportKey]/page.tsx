import { EnterpriseReportViewer } from "@/components/reports/enterprise-report-viewer";

export default async function EnterpriseReportPage({
  params,
}: {
  params: Promise<{ reportKey: string }>;
}) {
  const { reportKey } = await params;
  return <EnterpriseReportViewer reportKey={reportKey} />;
}
