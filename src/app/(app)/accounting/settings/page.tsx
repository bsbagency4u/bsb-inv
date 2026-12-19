"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock, Unlock } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";
import { indianFinancialYearForDate } from "@/lib/accounting-engine";

export default function AccountingSettingsPage() {
  const { business, user } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const [fy, setFy] = React.useState(() => indianFinancialYearForDate(new Date().toISOString().slice(0, 10)));

  const query = useQuery({
    queryKey: ["accounting-periods", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listPeriods(business!.id),
  });

  const toggleLock = async (targetFy: string, isLocked: boolean) => {
    if (!business || !user) return;
    try {
      await getClientServices().accounting.setPeriodLock(business.id, user.id, targetFy, { isLocked });
      toastSuccess(`FY ${targetFy} ${isLocked ? "locked" : "unlocked"}.`);
      query.refetch();
    } catch (err) {
      toastError("Permission / Lock error", normalizeError(err).userMessage);
    }
  };

  return (
    <div>
      <PageHeader title="Accounting Settings & Period Locks" description="Manage Indian Financial Year periods (Apr 1 – Mar 31) and prevent backdated postings." />
      <div className="space-y-6 p-6">
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4">
          <Field label="Financial Year (e.g. 2026-27)" htmlFor="fy-in" className="w-52">
            <Input id="fy-in" value={fy} onChange={(e) => setFy(e.target.value)} />
          </Field>
          <Button size="sm" onClick={() => toggleLock(fy, true)}><Lock className="size-4" />Lock FY</Button>
          <Button variant="outline" size="sm" onClick={() => toggleLock(fy, false)}><Unlock className="size-4" />Unlock FY</Button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Financial Year</TableHead>
                <TableHead>Start Date</TableHead>
                <TableHead>End Date</TableHead>
                <TableHead>Accounting Lock</TableHead>
                <TableHead>GST Lock</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(query.data ?? []).map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.financialYear}</TableCell>
                  <TableCell>{p.startDate}</TableCell>
                  <TableCell>{p.endDate}</TableCell>
                  <TableCell><Badge variant={p.isLocked ? "destructive" : "success"}>{p.isLocked ? "Locked" : "Open"}</Badge></TableCell>
                  <TableCell><Badge variant={p.gstLocked ? "destructive" : "secondary"}>{p.gstLocked ? "Locked" : "Open"}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
