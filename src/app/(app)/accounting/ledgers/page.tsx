"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Printer } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LoadingState } from "@/components/states/loading-state";
import { formatCurrency, formatDate } from "@/lib/utils";
import { defaultPeriod } from "@/reports/stock-math";
import { downloadCsv, printReport, reportToCsv } from "@/reports/export";

export default function GeneralLedgerPage() {
  const { business } = useSession();
  const [period, setPeriod] = React.useState(defaultPeriod);
  const [selectedAccountId, setSelectedAccountId] = React.useState("");

  const accountsQuery = useQuery({
    queryKey: ["accounting-coa", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listAccounts(business!.id),
  });

  const activeAccountId = selectedAccountId || accountsQuery.data?.[0]?.id || "";

  const ledgerQuery = useQuery({
    queryKey: ["accounting-gl", business?.id, activeAccountId, period],
    enabled: Boolean(business && activeAccountId),
    queryFn: () => getClientServices().accounting.generalLedger(business!.id, activeAccountId, period.from, period.to),
  });

  const currency = business?.currency ?? "INR";

  return (
    <div>
      <PageHeader
        title="General Ledger"
        description="Chronological debit, credit and running balance per ledger account."
        actions={
          ledgerQuery.data ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const cols = [
                    { key: "date", label: "Date", type: "date" as const },
                    { key: "voucherNo", label: "Voucher No.", type: "text" as const },
                    { key: "voucherType", label: "Type", type: "text" as const },
                    { key: "narration", label: "Narration", type: "text" as const },
                    { key: "debit", label: "Debit", type: "currency" as const },
                    { key: "credit", label: "Credit", type: "currency" as const },
                    { key: "runningBalance", label: "Balance", type: "currency" as const },
                  ];
                  downloadCsv(`ledger-${ledgerQuery.data.account.code}`, reportToCsv({ columns: cols, rows: ledgerQuery.data.rows.map((r) => ({ ...r })) }));
                }}
              >
                <Download className="size-4" />
                CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const cols = [
                    { key: "date", label: "Date", type: "date" as const },
                    { key: "voucherNo", label: "Voucher", type: "text" as const },
                    { key: "narration", label: "Narration", type: "text" as const },
                    { key: "debit", label: "Debit", type: "currency" as const },
                    { key: "credit", label: "Credit", type: "currency" as const },
                    { key: "runningBalance", label: "Balance", type: "currency" as const },
                  ];
                  printReport(`Ledger: ${ledgerQuery.data.account.name}`, cols, ledgerQuery.data.rows.map((r) => ({ ...r })));
                }}
              >
                <Printer className="size-4" />
                Print
              </Button>
            </div>
          ) : null
        }
      />

      <div className="space-y-4 p-6">
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-3">
          <Field label="Account" htmlFor="gl-acc">
            <Select id="gl-acc" value={activeAccountId} onChange={(e) => setSelectedAccountId(e.target.value)}>
              {(accountsQuery.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="From" htmlFor="gl-from">
            <Input id="gl-from" type="date" value={period.from} onChange={(e) => setPeriod((p) => ({ ...p, from: e.target.value }))} />
          </Field>
          <Field label="To" htmlFor="gl-to">
            <Input id="gl-to" type="date" value={period.to} onChange={(e) => setPeriod((p) => ({ ...p, to: e.target.value }))} />
          </Field>
        </div>

        {ledgerQuery.isLoading ? (
          <LoadingState label="Loading ledger…" />
        ) : ledgerQuery.data ? (
          <>
            <div className="flex flex-wrap gap-3">
              <Badge variant="secondary">Opening: {formatCurrency(ledgerQuery.data.openingBalance, currency)}</Badge>
              <Badge variant="info">Closing: {formatCurrency(ledgerQuery.data.closingBalance, currency)}</Badge>
            </div>
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Voucher No.</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Narration</TableHead>
                    <TableHead className="text-right">Debit</TableHead>
                    <TableHead className="text-right">Credit</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledgerQuery.data.rows.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center text-xs text-muted-foreground">No entries in selected period.</TableCell></TableRow>
                  ) : (
                    ledgerQuery.data.rows.map((row, idx) => (
                      <TableRow key={idx}>
                        <TableCell>{formatDate(row.date)}</TableCell>
                        <TableCell className="font-mono text-xs">{row.voucherNo}</TableCell>
                        <TableCell><Badge variant="secondary">{row.voucherType}</Badge></TableCell>
                        <TableCell className="text-xs">{row.narration}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.debit > 0 ? formatCurrency(row.debit, currency) : "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.credit > 0 ? formatCurrency(row.credit, currency) : "—"}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{formatCurrency(row.runningBalance, currency)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
