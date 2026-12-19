"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";
import { formatCurrency } from "@/lib/utils";
import { indianFinancialYearForDate } from "@/lib/accounting-engine";

export default function BudgetsPage() {
  const { business, user } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const fy = React.useMemo(() => indianFinancialYearForDate(new Date().toISOString().slice(0, 10)), []);
  const [accountId, setAccountId] = React.useState("");
  const [amount, setAmount] = React.useState("0");

  const accountsQuery = useQuery({
    queryKey: ["accounting-coa", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listAccounts(business!.id),
  });

  const budgetsQuery = useQuery({
    queryKey: ["accounting-budgets", business?.id, fy],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listBudgets(business!.id, fy),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    try {
      await getClientServices().accounting.createBudget(business.id, user.id, {
        financialYear: fy,
        periodMonth: null,
        accountId: accountId || accountsQuery.data?.[0]?.id || "",
        costCentreId: null,
        amount: Number(amount) || 0,
      });
      setAmount("0");
      toastSuccess("Budget saved.");
      budgetsQuery.refetch();
    } catch (err) {
      toastError("Error", normalizeError(err).userMessage);
    }
  };

  const currency = business?.currency ?? "INR";

  return (
    <div>
      <PageHeader title="Budgets & Variance" description={`Annual & monthly budgets vs actual ledger postings (FY ${fy}).`} />
      <div className="space-y-6 p-6">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-3">
          <Field label="Account" htmlFor="bdg-acc">
            <Select id="bdg-acc" value={accountId || accountsQuery.data?.[0]?.id || ""} onChange={(e) => setAccountId(e.target.value)}>
              {(accountsQuery.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Budget Amount" htmlFor="bdg-amt">
            <Input id="bdg-amt" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <div className="flex items-end"><Button type="submit" size="sm"><Plus className="size-4" />Set Budget</Button></div>
        </form>

        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead className="text-right">Budget</TableHead>
                <TableHead className="text-right">Actual</TableHead>
                <TableHead className="text-right">Variance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(budgetsQuery.data?.variance ?? []).map((row) => (
                <TableRow key={row.budgetId}>
                  <TableCell className="font-medium">{row.accountName}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(row.budgetAmount, currency)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(row.actualAmount, currency)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(row.variance, currency)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
