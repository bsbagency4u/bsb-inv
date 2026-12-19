"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";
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
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";
import { formatCurrency } from "@/lib/utils";
import { downloadCsv, reportToCsv } from "@/reports/export";
import type { AccountGroup, NormalBalance } from "@/types/accounting";

export default function ChartOfAccountsPage() {
  const { business, user } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const [search, setSearch] = React.useState("");
  const [groupFilter, setGroupFilter] = React.useState<string>("all");
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [group, setGroup] = React.useState<AccountGroup>("expense");
  const [subgroup, setSubgroup] = React.useState("Other Expenses");
  const [opening, setOpening] = React.useState("0");

  const query = useQuery({
    queryKey: ["accounting-coa", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listAccounts(business!.id),
  });

  const filtered = React.useMemo(() => {
    const list = query.data ?? [];
    return list.filter((a) => {
      if (groupFilter !== "all" && a.accountGroup !== groupFilter) return false;
      if (search.trim()) {
        const needle = search.trim().toLowerCase();
        if (!`${a.code} ${a.name} ${a.subgroup}`.toLowerCase().includes(needle)) return false;
      }
      return true;
    });
  }, [query.data, groupFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    try {
      const normalBalance: NormalBalance =
        group === "asset" || group === "expense" ? "debit" : "credit";
      await getClientServices().accounting.createAccount(business.id, user.id, {
        code: code.trim(),
        name: name.trim(),
        accountGroup: group,
        subgroup: subgroup.trim() || group,
        normalBalance,
        openingBalance: Number(opening) || 0,
        openingBalanceType: normalBalance,
      });
      setCode("");
      setName("");
      setOpening("0");
      toastSuccess("Ledger account created.");
      query.refetch();
    } catch (err) {
      toastError("Could not create account", normalizeError(err).userMessage);
    }
  };

  return (
    <div>
      <PageHeader
        title="Chart of Accounts"
        description="Hierarchical ledger accounts across Assets, Liabilities, Equity, Income & Expenses."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const cols = [
                { key: "code", label: "Code", type: "text" as const },
                { key: "name", label: "Name", type: "text" as const },
                { key: "accountGroup", label: "Group", type: "text" as const },
                { key: "subgroup", label: "Subgroup", type: "text" as const },
                { key: "normalBalance", label: "Nature", type: "text" as const },
                { key: "openingBalance", label: "Opening", type: "currency" as const },
              ];
              downloadCsv(
                "chart-of-accounts",
                reportToCsv({
                  columns: cols,
                  rows: filtered.map((a) => ({
                    code: a.code,
                    name: a.name,
                    accountGroup: a.accountGroup,
                    subgroup: a.subgroup,
                    normalBalance: a.normalBalance,
                    openingBalance: a.openingBalance,
                  })),
                })
              );
            }}
          >
            <Download className="size-4" />
            Export CSV
          </Button>
        }
      />

      <div className="space-y-6 p-6">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-6">
          <Field label="Code" htmlFor="coa-code" required>
            <Input id="coa-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. 5310" required />
          </Field>
          <Field label="Account Name" htmlFor="coa-name" required className="lg:col-span-2">
            <Input id="coa-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Shop Maintenance" required />
          </Field>
          <Field label="Primary Group" htmlFor="coa-group">
            <Select id="coa-group" value={group} onChange={(e) => setGroup(e.target.value as AccountGroup)}>
              <option value="asset">Assets</option>
              <option value="liability">Liabilities</option>
              <option value="equity">Equity</option>
              <option value="income">Income</option>
              <option value="expense">Expenses</option>
            </Select>
          </Field>
          <Field label="Subgroup" htmlFor="coa-sub">
            <Input id="coa-sub" value={subgroup} onChange={(e) => setSubgroup(e.target.value)} />
          </Field>
          <div className="flex items-end gap-2">
            <Field label="Opening" htmlFor="coa-open" className="flex-1">
              <Input id="coa-open" type="number" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} />
            </Field>
            <Button type="submit" size="sm" className="mb-0.5"><Plus className="size-4" />Add</Button>
          </div>
        </form>

        <div className="flex flex-wrap gap-3">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search code, name, subgroup…" className="max-w-xs" />
          <Select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="w-44">
            <option value="all">All Groups</option>
            <option value="asset">Assets</option>
            <option value="liability">Liabilities</option>
            <option value="equity">Equity</option>
            <option value="income">Income</option>
            <option value="expense">Expenses</option>
          </Select>
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading accounts…" />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Account Name</TableHead>
                  <TableHead>Group</TableHead>
                  <TableHead>Subgroup</TableHead>
                  <TableHead>Nature</TableHead>
                  <TableHead className="text-right">Opening Balance</TableHead>
                  <TableHead>Type</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((acc) => (
                  <TableRow key={acc.id}>
                    <TableCell className="font-mono text-xs">{acc.code}</TableCell>
                    <TableCell className="font-medium">{acc.name}</TableCell>
                    <TableCell><Badge variant="secondary">{acc.accountGroup}</Badge></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{acc.subgroup}</TableCell>
                    <TableCell className="text-xs uppercase">{acc.normalBalance}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(acc.openingBalance, business?.currency ?? "INR")}
                    </TableCell>
                    <TableCell>
                      {acc.isSystem ? <Badge variant="info">System</Badge> : <Badge variant="secondary">Custom</Badge>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
