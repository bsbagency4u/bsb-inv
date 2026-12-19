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
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";
import type { CostCentreCategory } from "@/types/accounting";

export default function CostCentresPage() {
  const { business, user } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [category, setCategory] = React.useState<CostCentreCategory>("branch");

  const query = useQuery({
    queryKey: ["accounting-cc", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listCostCentres(business!.id),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    try {
      await getClientServices().accounting.createCostCentre(business.id, user.id, { code: code.trim(), name: name.trim(), category });
      setCode("");
      setName("");
      toastSuccess("Cost centre created.");
      query.refetch();
    } catch (err) {
      toastError("Error", normalizeError(err).userMessage);
    }
  };

  return (
    <div>
      <PageHeader title="Cost Centres" description="Track expenses and revenue by Branch, Department, Counter, Employee, or Project." />
      <div className="space-y-6 p-6">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-4">
          <Field label="Code" htmlFor="cc-code" required><Input id="cc-code" value={code} onChange={(e) => setCode(e.target.value)} required /></Field>
          <Field label="Name" htmlFor="cc-name" required><Input id="cc-name" value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label="Category" htmlFor="cc-cat">
            <Select id="cc-cat" value={category} onChange={(e) => setCategory(e.target.value as CostCentreCategory)}>
              <option value="branch">Branch</option>
              <option value="department">Department</option>
              <option value="counter">Counter</option>
              <option value="employee">Employee</option>
              <option value="salesperson">Salesperson</option>
              <option value="project">Project</option>
              <option value="business_unit">Business Unit</option>
            </Select>
          </Field>
          <div className="flex items-end"><Button type="submit" size="sm"><Plus className="size-4" />Add Cost Centre</Button></div>
        </form>

        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <Table>
            <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Name</TableHead><TableHead>Category</TableHead></TableRow></TableHeader>
            <TableBody>
              {(query.data ?? []).map((c) => (
                <TableRow key={c.id}><TableCell className="font-mono text-xs">{c.code}</TableCell><TableCell className="font-medium">{c.name}</TableCell><TableCell><Badge variant="secondary">{c.category}</Badge></TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
