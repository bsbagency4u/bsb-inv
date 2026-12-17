"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Wallet } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/states/empty-state";
import { LoadingState } from "@/components/states/loading-state";
import { ErrorState } from "@/components/states/error-state";
import { normalizeError } from "@/lib/errors";
import { formatCurrency, formatDate } from "@/lib/utils";
import { todayIsoDate } from "@/lib/document-control";
import { buildUserDailyCollectionReport } from "@/reports/pharmacy-reports";

export default function DailyCollectionReportPage() {
  const { business } = useSession();
  const [fromDate, setFromDate] = React.useState(todayIsoDate);
  const [toDate, setToDate] = React.useState(todayIsoDate);
  const [selectedUserId, setSelectedUserId] = React.useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["report-daily-collection", business?.id],
    queryFn: async () => {
      if (!business) throw new Error("No active business.");
      const services = getClientServices();
      const [payments, team] = await Promise.all([
        services.transactions.listPayments(business.id),
        services.team.getSnapshot(business.id).catch(() => ({ members: [] })),
      ]);
      return { payments, members: team.members };
    },
    enabled: Boolean(business),
  });

  const currency = business?.currency ?? "INR";
  const report = React.useMemo(() => {
    if (!data) return { summaries: [], entries: [] };
    return buildUserDailyCollectionReport(data.payments, data.members, {
      from: fromDate,
      to: toDate,
      userId: selectedUserId || undefined,
    });
  }, [data, fromDate, toDate, selectedUserId]);

  const totals = React.useMemo(
    () =>
      report.summaries.reduce(
        (acc, r) => ({
          cashIn: acc.cashIn + r.cashIn,
          digitalIn: acc.digitalIn + r.upiIn + r.cardIn + r.bankIn,
          totalIn: acc.totalIn + r.totalIn,
          totalOut: acc.totalOut + r.totalOut,
          netCollection: acc.netCollection + r.netCollection,
        }),
        { cashIn: 0, digitalIn: 0, totalIn: 0, totalOut: 0, netCollection: 0 }
      ),
    [report.summaries]
  );

  const exportCsv = () => {
    const header = [
      "User",
      "Receipts",
      "Payouts",
      "Cancelled",
      "Cash In",
      "UPI In",
      "Card In",
      "Bank In",
      "Other In",
      "Total In",
      "Total Out",
      "Net Collection",
    ];
    const lines = [
      header.join(","),
      ...report.summaries.map((r) =>
        [
          `"${r.userName.replace(/"/g, '""')}"`,
          r.receiptCount,
          r.payoutCount,
          r.cancelledCount,
          r.cashIn,
          r.upiIn,
          r.cardIn,
          r.bankIn,
          r.otherIn,
          r.totalIn,
          r.totalOut,
          r.netCollection,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `daily-collection-userwise-${fromDate}-to-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingState label="Loading user-wise daily collection…" />;
  if (isError) {
    return (
      <ErrorState
        error={normalizeError(error).userMessage}
        onRetry={() => refetch()}
        title="Could not load daily collection report"
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Daily collection report (User-wise)"
        description="Defaults to today's date; change From–To to review cash, UPI, card & bank collections by cashier/user."
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <Field label="From">
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </Field>
            <Field label="To">
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </Field>
            <Button
              variant="outline"
              onClick={() => {
                const today = todayIsoDate();
                setFromDate(today);
                setToDate(today);
              }}
            >
              Today
            </Button>
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={report.summaries.length === 0}
            >
              <Download className="size-4" />
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Cash collected</CardDescription>
              <CardTitle className="tabular-nums">{formatCurrency(totals.cashIn, currency)}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>UPI / Card / Bank collected</CardDescription>
              <CardTitle className="tabular-nums">{formatCurrency(totals.digitalIn, currency)}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Total payouts / refunds</CardDescription>
              <CardTitle className="tabular-nums">{formatCurrency(totals.totalOut, currency)}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Net collection</CardDescription>
              <CardTitle className="text-primary tabular-nums">
                {formatCurrency(totals.netCollection, currency)}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <div className="flex items-center justify-between gap-3">
          <Select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="w-60"
          >
            <option value="">All users / cashiers</option>
            {(data?.members ?? []).map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.fullName || member.email}
              </option>
            ))}
          </Select>
        </div>

        {report.summaries.length === 0 ? (
          <Card>
            <CardContent className="py-10">
              <EmptyState
                icon={<Wallet className="size-6" />}
                title="No collections in this date range"
                description="Payments recorded from POS sales, invoices, or supplier payouts will appear here grouped by user."
              />
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User / Cashier</TableHead>
                    <TableHead className="text-right">Receipts</TableHead>
                    <TableHead className="text-right">Cash</TableHead>
                    <TableHead className="text-right">UPI</TableHead>
                    <TableHead className="text-right">Card</TableHead>
                    <TableHead className="text-right">Bank</TableHead>
                    <TableHead className="text-right">Total In</TableHead>
                    <TableHead className="text-right">Payouts</TableHead>
                    <TableHead className="text-right">Net</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.summaries.map((row) => (
                    <TableRow key={row.userId}>
                      <TableCell className="font-medium text-foreground">{row.userName}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.receiptCount}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(row.cashIn, currency)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(row.upiIn, currency)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(row.cardIn, currency)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(row.bankIn, currency)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatCurrency(row.totalIn, currency)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(row.totalOut, currency)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(row.netCollection, currency)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Collection entries ({report.entries.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Voucher</TableHead>
                        <TableHead>User</TableHead>
                        <TableHead>Direction</TableHead>
                        <TableHead>Mode</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.entries.map((entry) => (
                        <TableRow key={entry.id}>
                          <TableCell className="tabular-nums">{formatDate(entry.paymentDate)}</TableCell>
                          <TableCell className="tabular-nums">{entry.documentNo ?? entry.id.slice(0, 8)}</TableCell>
                          <TableCell>{entry.userName}</TableCell>
                          <TableCell>
                            <Badge variant={entry.direction === "in" ? "success" : "warning"}>
                              {entry.direction === "in" ? "In" : "Out"}
                            </Badge>
                          </TableCell>
                          <TableCell className="uppercase text-xs">{entry.mode}</TableCell>
                          <TableCell>
                            <Badge variant={entry.status === "cancelled" ? "destructive" : "secondary"}>
                              {entry.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatCurrency(entry.amount, currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
