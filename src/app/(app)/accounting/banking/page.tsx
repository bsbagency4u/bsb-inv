"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Plus, RefreshCw, Upload } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";
import { formatCurrency, formatDate } from "@/lib/utils";

export default function BankingPage() {
  const { business, user } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const [bankName, setBankName] = React.useState("");
  const [accountNumber, setAccountNumber] = React.useState("");
  const [ifsc, setIfsc] = React.useState("");
  const [selectedBankId, setSelectedBankId] = React.useState("");
  const [csvText, setCsvText] = React.useState("");

  const banksQuery = useQuery({
    queryKey: ["accounting-banks", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listBankAccounts(business!.id),
  });

  const activeBankId = selectedBankId || banksQuery.data?.[0]?.id || "";

  const linesQuery = useQuery({
    queryKey: ["accounting-bank-lines", business?.id, activeBankId],
    enabled: Boolean(business && activeBankId),
    queryFn: () =>
      getClientServices().repos.accounting!.listBankStatementLines(business!.id, activeBankId),
  });

  const currency = business?.currency ?? "INR";

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    try {
      await getClientServices().accounting.createBankAccount(business.id, user.id, {
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        ifsc: ifsc.trim() || null,
      });
      setBankName("");
      setAccountNumber("");
      setIfsc("");
      toastSuccess("Bank account added.");
      banksQuery.refetch();
    } catch (err) {
      toastError("Bank error", normalizeError(err).userMessage);
    }
  };

  const handleImport = async () => {
    if (!business || !user || !activeBankId) return;
    try {
      const added = await getClientServices().accounting.importBankStatement(
        business.id,
        user.id,
        activeBankId,
        csvText
      );
      setCsvText("");
      toastSuccess(`Imported ${added.length} new statement lines (duplicates skipped).`);
      linesQuery.refetch();
    } catch (err) {
      toastError("Import failed", normalizeError(err).userMessage);
    }
  };

  return (
    <div>
      <PageHeader
        title="Banking & Statement Reconciliation"
        description="Manage bank/cash accounts, import CSV bank statements with duplicate detection, and reconcile ledger entries."
      />

      <div className="space-y-6 p-6">
        <form onSubmit={handleAddBank} className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-4">
          <Field label="Bank Name" htmlFor="bk-name" required>
            <Input id="bk-name" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="HDFC Bank" required />
          </Field>
          <Field label="Account Number" htmlFor="bk-acc" required>
            <Input id="bk-acc" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="502000123456" required />
          </Field>
          <Field label="IFSC" htmlFor="bk-ifsc">
            <Input id="bk-ifsc" value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} placeholder="HDFC0001234" />
          </Field>
          <div className="flex items-end">
            <Button type="submit" size="sm"><Plus className="size-4" />Add Bank Account</Button>
          </div>
        </form>

        <div className="space-y-3 rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Field label="Select Bank Account" htmlFor="bk-sel" className="w-72">
              <Select id="bk-sel" value={activeBankId} onChange={(e) => setSelectedBankId(e.target.value)}>
                {(banksQuery.data ?? []).map((b) => (
                  <option key={b.id} value={b.id}>{b.bankName} — ••••{b.accountNumber.slice(-4)}</option>
                ))}
              </Select>
            </Field>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!activeBankId}
                onClick={async () => {
                  if (!business || !activeBankId) return;
                  await getClientServices().accounting.autoMatchBankStatement(business.id, activeBankId);
                  toastSuccess("Auto-matching completed.");
                  linesQuery.refetch();
                }}
              >
                <RefreshCw className="size-4" />
                Auto-Match
              </Button>
              <Button size="sm" onClick={handleImport} disabled={!activeBankId || !csvText.trim()}>
                <Upload className="size-4" />
                Import CSV
              </Button>
            </div>
          </div>

          <textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={3}
            placeholder="Paste CSV: date,description,reference,withdrawal,deposit (e.g. 2026-12-18,UPI Receipt,UTR123,0,1500)"
            className="w-full rounded-md border border-border bg-background p-2 font-mono text-xs"
          />
        </div>

        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead className="text-right">Withdrawal</TableHead>
                <TableHead className="text-right">Deposit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(linesQuery.data ?? []).length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center text-xs text-muted-foreground">No statement lines imported yet.</TableCell></TableRow>
              ) : (
                (linesQuery.data ?? []).map((line) => (
                  <TableRow key={line.id}>
                    <TableCell>{formatDate(line.txnDate)}</TableCell>
                    <TableCell className="text-xs">{line.description}</TableCell>
                    <TableCell className="font-mono text-xs">{line.reference ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{line.withdrawal > 0 ? formatCurrency(line.withdrawal, currency) : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{line.deposit > 0 ? formatCurrency(line.deposit, currency) : "—"}</TableCell>
                    <TableCell>
                      <Badge variant={line.status === "reconciled" ? "success" : line.status === "matched" ? "info" : "warning"}>
                        {line.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {line.status !== "reconciled" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            if (!business || !user) return;
                            await getClientServices().accounting.reconcileBankLine(
                              business.id,
                              user.id,
                              line.id,
                              "reconciled",
                              line.matchedJournalLineId
                            );
                            linesQuery.refetch();
                          }}
                        >
                          <CheckCircle2 className="size-3.5" />
                          Reconcile
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
