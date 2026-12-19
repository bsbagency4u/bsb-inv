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
import { formatCurrency } from "@/lib/utils";

export default function FixedAssetsPage() {
  const { business, user } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const [assetCode, setAssetCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [category, setCategory] = React.useState("Equipment");
  const [cost, setCost] = React.useState("50000");
  const [method, setMethod] = React.useState<"slm" | "wdv">("slm");

  const query = useQuery({
    queryKey: ["accounting-assets", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listFixedAssets(business!.id),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    const today = new Date().toISOString().slice(0, 10);
    try {
      await getClientServices().accounting.createFixedAsset(business.id, user.id, {
        assetCode: assetCode.trim(),
        name: name.trim(),
        category,
        assetAccountId: null,
        purchaseDate: today,
        capitalizationDate: today,
        purchaseCost: Number(cost) || 0,
        salvageValue: 0,
        usefulLifeYears: 5,
        depreciationMethod: method,
        accumulatedDepreciation: 0,
        status: "active",
        disposalDate: null,
        disposalAmount: null,
      });
      setAssetCode("");
      setName("");
      toastSuccess("Fixed asset added.");
      query.refetch();
    } catch (err) {
      toastError("Error", normalizeError(err).userMessage);
    }
  };

  const currency = business?.currency ?? "INR";

  return (
    <div>
      <PageHeader title="Fixed Assets Register" description="Manage capital assets, SLM/WDV depreciation schedules and post depreciation journals." />
      <div className="space-y-6 p-6">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-5">
          <Field label="Asset Code" htmlFor="fa-code" required><Input id="fa-code" value={assetCode} onChange={(e) => setAssetCode(e.target.value)} required /></Field>
          <Field label="Asset Name" htmlFor="fa-name" required><Input id="fa-name" value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label="Category" htmlFor="fa-cat"><Input id="fa-cat" value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
          <Field label="Cost" htmlFor="fa-cost"><Input id="fa-cost" type="number" value={cost} onChange={(e) => setCost(e.target.value)} /></Field>
          <div className="flex items-end gap-2">
            <Select value={method} onChange={(e) => setMethod(e.target.value as "slm" | "wdv")} className="w-24">
              <option value="slm">SLM</option>
              <option value="wdv">WDV</option>
            </Select>
            <Button type="submit" size="sm"><Plus className="size-4" />Add</Button>
          </div>
        </form>

        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead className="text-right">Accum. Dep.</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(query.data ?? []).map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono text-xs">{a.assetCode}</TableCell>
                  <TableCell className="font-medium">{a.name}</TableCell>
                  <TableCell className="uppercase text-xs">{a.depreciationMethod}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(a.purchaseCost, currency)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(a.accumulatedDepreciation, currency)}</TableCell>
                  <TableCell><Badge variant="success">{a.status}</Badge></TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        if (!business || !user) return;
                        try {
                          await getClientServices().accounting.runAssetDepreciation(business.id, user.id, a.id, new Date().toISOString().slice(0, 10));
                          toastSuccess("Depreciation posted.");
                          query.refetch();
                        } catch (err) {
                          toastError("Error", normalizeError(err).userMessage);
                        }
                      }}
                    >
                      Post Depreciation
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
