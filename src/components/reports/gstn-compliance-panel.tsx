"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Download, FileJson, FileSpreadsheet, Printer, Upload } from "lucide-react";
import { getClientServices } from "@/services";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingState } from "@/components/states/loading-state";
import { ErrorState } from "@/components/states/error-state";
import { normalizeError } from "@/lib/errors";
import { formatCurrency } from "@/lib/utils";
import { buildGstr1JsonPayload, type ImsStatus, type Recon2bSummary } from "@/lib/gstn-compliance";
import { downloadCsv, downloadExcel, printReport } from "@/reports/export";
import type { ReportPeriod } from "@/types/domain";

export function GstnCompliancePanel({
  businessId,
  currency,
  period,
  financialYear,
}: {
  businessId: string;
  currency: string;
  period: ReportPeriod;
  financialYear: string;
}) {
  const [subTab, setSubTab] = React.useState("gstr1");
  const [compRate, setCompRate] = React.useState("1");
  const [portalText, setPortalText] = React.useState("");
  const [imsOverrides, setImsOverrides] = React.useState<Record<string, ImsStatus>>({});
  const [reconResult, setReconResult] = React.useState<Recon2bSummary | null>(null);
  const [reconError, setReconError] = React.useState<string | null>(null);

  const packQuery = useQuery({
    queryKey: ["gstn-compliance-pack", businessId, period, compRate, financialYear],
    queryFn: () =>
      getClientServices().reports.gstnCompliancePack(businessId, period, {
        compositionRatePct: Number(compRate) || 1,
        financialYear,
      }),
  });

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPortalText(text);
  };

  const runRecon = async (nextOverrides = imsOverrides) => {
    try {
      setReconError(null);
      const res = await getClientServices().reports.reconcileGstr2bFromText(
        businessId,
        period,
        portalText,
        nextOverrides
      );
      setReconResult(res);
    } catch (err) {
      setReconError(normalizeError(err).userMessage);
    }
  };

  const handleDownloadJson = () => {
    if (!packQuery.data) return;
    const fp = `${period.from.slice(5, 7)}${period.from.slice(0, 4)}`;
    const json = buildGstr1JsonPayload(packQuery.data.businessGstin, fp, packQuery.data.gstr1);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `GSTR1_${fp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (packQuery.isLoading) return <LoadingState label="Computing GSTN compliance pack…" />;
  if (packQuery.isError) {
    return (
      <ErrorState
        title="Could not load GSTN compliance pack"
        error={normalizeError(packQuery.error).userMessage}
        onRetry={() => packQuery.refetch()}
      />
    );
  }

  const pack = packQuery.data!;

  return (
    <div className="space-y-4 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-foreground">GSTN Compliance & Return Preparation</h2>
            <Badge variant="warning">DRAFT — NOT FILED ON GSTN</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Registration: <strong>{pack.registrationType}</strong> · GSTIN: <strong>{pack.businessGstin || "Unregistered"}</strong> · Period: {period.from} to {period.to}
          </p>
        </div>
        <Tabs
          tabs={[
            { value: "gstr1", label: "GSTR-1 Tables" },
            { value: "gstr3b", label: "GSTR-3B" },
            { value: "recon2b", label: "GSTR-2A/2B & IMS" },
            { value: "composition", label: "CMP-08 / GSTR-4" },
            { value: "gstr9", label: "GSTR-9 / 9C" },
          ]}
          value={subTab}
          onValueChange={setSubTab}
        />
      </div>

      {/* ── GSTR-1 ────────────────────────────────────────────────────────── */}
      {subTab === "gstr1" ? (
        !pack.gstr1.applicable ? (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            {pack.gstr1.reason}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-3 text-xs">
                <Badge variant="secondary">4A/B/C B2B: {pack.gstr1.b2b.length}</Badge>
                <Badge variant="secondary">5 B2CL (&gt;₹1L): {pack.gstr1.b2cl.length}</Badge>
                <Badge variant="secondary">6 Exp/SEZ: {pack.gstr1.exp.length}</Badge>
                <Badge variant="secondary">7 B2CS: {pack.gstr1.b2cs.length}</Badge>
                <Badge variant="secondary">9B CDN: {pack.gstr1.cdn.length}</Badge>
                <Badge variant="secondary">12 HSN B2B/B2C: {pack.gstr1.hsnB2b.length}/{pack.gstr1.hsnB2c.length}</Badge>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleDownloadJson}>
                  <FileJson className="size-4" />
                  GSTR-1 JSON
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const cols = [
                      { key: "table", label: "Table", type: "text" as const },
                      { key: "gstin", label: "GSTIN", type: "text" as const },
                      { key: "partyName", label: "Party", type: "text" as const },
                      { key: "invoiceNo", label: "Invoice", type: "text" as const },
                      { key: "invoiceDate", label: "Date", type: "date" as const },
                      { key: "taxableValue", label: "Taxable", type: "currency" as const },
                      { key: "cgst", label: "CGST", type: "currency" as const },
                      { key: "sgst", label: "SGST", type: "currency" as const },
                      { key: "igst", label: "IGST", type: "currency" as const },
                      { key: "invoiceValue", label: "Total", type: "currency" as const },
                    ];
                    const rows = pack.gstr1.b2b.map((r) => ({ ...r, reverseCharge: r.reverseCharge ? "Y" : "N" }));
                    downloadExcel(`GSTR1-B2B-${period.from}`, "GSTR-1 Table 4 B2B", cols, rows);
                  }}
                >
                  <FileSpreadsheet className="size-4" />
                  Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const cols = [
                      { key: "table", label: "Table", type: "text" as const },
                      { key: "gstin", label: "GSTIN", type: "text" as const },
                      { key: "partyName", label: "Party", type: "text" as const },
                      { key: "invoiceNo", label: "Invoice", type: "text" as const },
                      { key: "invoiceDate", label: "Date", type: "date" as const },
                      { key: "taxableValue", label: "Taxable", type: "currency" as const },
                      { key: "cgst", label: "CGST", type: "currency" as const },
                      { key: "sgst", label: "SGST", type: "currency" as const },
                      { key: "igst", label: "IGST", type: "currency" as const },
                      { key: "invoiceValue", label: "Total", type: "currency" as const },
                    ];
                    printReport("GSTR-1 Preparation (Draft)", cols, pack.gstr1.b2b.map((r) => ({ ...r, reverseCharge: r.reverseCharge ? "Y" : "N" })), {
                      subtitle: `Period: ${period.from} to ${period.to} — NOT FILED ON GSTN`,
                    });
                  }}
                >
                  <Printer className="size-4" />
                  Print / PDF
                </Button>
              </div>
            </div>

            {pack.gstr1.validations.length > 0 ? (
              <div className="space-y-1 rounded-md border border-amber-300 bg-amber-50/50 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/20">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="size-4" />
                  GSTN Pre-filing Validations ({pack.gstr1.validations.length})
                </div>
                {pack.gstr1.validations.slice(0, 8).map((v, i) => (
                  <div key={i}>
                    <Badge variant={v.severity === "error" ? "destructive" : "warning"} className="mr-1.5">
                      Table {v.table}
                    </Badge>
                    {v.message}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-emerald-600">
                <CheckCircle2 className="size-4" />
                No GSTR-1 validation errors detected.
              </div>
            )}

            <div className="overflow-x-auto rounded border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Table</TableHead>
                    <TableHead>Recipient GSTIN</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead>Invoice No.</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Taxable</TableHead>
                    <TableHead className="text-right">CGST</TableHead>
                    <TableHead className="text-right">SGST</TableHead>
                    <TableHead className="text-right">IGST</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pack.gstr1.b2b.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center text-xs text-muted-foreground">
                        No B2B invoices in this period. Totals across all tables: Taxable {formatCurrency(pack.gstr1.totals.taxableValue, currency)}, Tax {formatCurrency(pack.gstr1.totals.totalTax, currency)}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pack.gstr1.b2b.map((r) => (
                      <TableRow key={r.invoiceNo}>
                        <TableCell><Badge variant="secondary">{r.table}</Badge></TableCell>
                        <TableCell className="font-mono text-xs">{r.gstin}</TableCell>
                        <TableCell>{r.partyName}</TableCell>
                        <TableCell>{r.invoiceNo}</TableCell>
                        <TableCell>{r.invoiceDate}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.taxableValue, currency)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.cgst, currency)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.sgst, currency)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.igst, currency)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.invoiceValue, currency)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )
      ) : null}

      {/* ── GSTR-3B ───────────────────────────────────────────────────────── */}
      {subTab === "gstr3b" ? (
        !pack.gstr3b.applicable ? (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            {pack.gstr3b.reason}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded border border-border p-3">
                <div className="text-xs text-muted-foreground">Calculated Output Tax</div>
                <div className="text-base font-semibold">{formatCurrency(pack.gstr3b.section61.calculatedOutputTax.total, currency)}</div>
              </div>
              <div className="rounded border border-border p-3">
                <div className="text-xs text-muted-foreground">Eligible ITC (Books)</div>
                <div className="text-base font-semibold">{formatCurrency(pack.gstr3b.section61.eligibleItc.total, currency)}</div>
              </div>
              <div className="rounded border border-border p-3">
                <div className="text-xs text-muted-foreground">RCM Cash Payable</div>
                <div className="text-base font-semibold">{formatCurrency(pack.gstr3b.section61.rcmPayableCash, currency)}</div>
              </div>
              <div className="rounded border border-border p-3">
                <div className="text-xs text-muted-foreground">Est. Net Payable (Not Paid)</div>
                <div className="text-base font-semibold">{formatCurrency(pack.gstr3b.section61.netTaxPayableEstimate, currency)}</div>
              </div>
            </div>

            <div className="overflow-x-auto rounded border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Section</TableHead>
                    <TableHead>Nature of Supply / ITC</TableHead>
                    <TableHead className="text-right">Taxable Value</TableHead>
                    <TableHead className="text-right">IGST</TableHead>
                    <TableHead className="text-right">CGST</TableHead>
                    <TableHead className="text-right">SGST</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...pack.gstr3b.section31, ...pack.gstr3b.section311, ...pack.gstr3b.section4].map((row) => (
                    <TableRow key={row.section}>
                      <TableCell className="font-mono text-xs font-semibold">{row.section}</TableCell>
                      <TableCell className="text-xs">{row.description}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(row.taxableValue, currency)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(row.igst, currency)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(row.cgst, currency)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(row.sgst, currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )
      ) : null}

      {/* ── GSTR-2A/2B & IMS RECONCILIATION ───────────────────────────────── */}
      {subTab === "recon2b" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded border border-border p-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Import GSTR-2A / GSTR-2B (GSTN JSON or CSV)</p>
              <p className="text-xs text-muted-foreground">
                Upload the official GSTN JSON or CSV (`gstin,supplierName,invoiceNo,invoiceDate,taxableValue,cgst,sgst,igst,invoiceValue`). Portal values are never fabricated.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">
                <Upload className="size-3.5" />
                Upload JSON / CSV
                <input type="file" accept=".json,.csv,.txt" onChange={handleFileUpload} className="hidden" />
              </label>
              <Button size="sm" onClick={() => runRecon()} disabled={!portalText.trim()}>
                Reconcile 2B
              </Button>
            </div>
          </div>

          <textarea
            value={portalText}
            onChange={(e) => setPortalText(e.target.value)}
            rows={4}
            placeholder="Paste GSTR-2B JSON or CSV here…"
            className="w-full rounded-md border border-border bg-background p-2 font-mono text-xs"
          />

          {reconError ? <ErrorState title="Invalid 2B format" error={reconError} /> : null}

          {reconResult ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge variant="success">Matched: {reconResult.matched}</Badge>
                <Badge variant="warning">Mismatched: {reconResult.mismatched}</Badge>
                <Badge variant="destructive">Missing in Books: {reconResult.missingInBooks}</Badge>
                <Badge variant="destructive">Missing in 2B: {reconResult.missingInPortal}</Badge>
                <Badge variant="secondary">Ineligible: {reconResult.ineligible}</Badge>
                <Badge variant="info">Books ITC: {formatCurrency(reconResult.booksItcTotal, currency)}</Badge>
                <Badge variant="info">2B ITC: {formatCurrency(reconResult.portalItcTotal, currency)}</Badge>
              </div>
              <div className="overflow-x-auto rounded border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Status</TableHead>
                      <TableHead>Bill / 2B Invoice</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Differences</TableHead>
                      <TableHead>IMS Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reconResult.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <Badge
                            variant={
                              item.category === "matched"
                                ? "success"
                                : item.category.startsWith("missing") || item.category === "ineligible_itc"
                                  ? "destructive"
                                  : "warning"
                            }
                          >
                            {item.category}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {item.books?.billNo ?? item.portal?.invoiceNo ?? "—"} ({item.books?.invoiceDate ?? item.portal?.invoiceDate ?? "—"})
                        </TableCell>
                        <TableCell className="text-xs">
                          {item.books?.supplierName ?? item.portal?.supplierName ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.differences.join("; ") || "Exact match"}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={item.imsStatus}
                            onChange={(e) => {
                              const next = { ...imsOverrides, [item.id]: e.target.value as ImsStatus };
                              setImsOverrides(next);
                              runRecon(next);
                            }}
                          >
                            <option value="pending">Pending</option>
                            <option value="accepted">Accepted</option>
                            <option value="rejected">Rejected</option>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ── COMPOSITION (CMP-08 / GSTR-4) ─────────────────────────────────── */}
      {subTab === "composition" ? (
        !pack.composition.applicable ? (
          <div className="rounded-md border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
            Current business registration is <strong>{pack.registrationType}</strong>. CMP-08 / GSTR-4 applies only to Composition dealers.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-end gap-3">
              <Field label="Composition Levy Rate (%)" htmlFor="comp-rate" className="w-52">
                <Select id="comp-rate" value={compRate} onChange={(e) => setCompRate(e.target.value)}>
                  <option value="1">1% (Trader / Manufacturer)</option>
                  <option value="5">5% (Restaurant)</option>
                  <option value="6">6% (Service Provider)</option>
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded border border-border p-3">
                <div className="text-xs text-muted-foreground">Bill of Supply Turnover</div>
                <div className="text-base font-semibold">{formatCurrency(pack.composition.outwardTurnover, currency)}</div>
              </div>
              <div className="rounded border border-border p-3">
                <div className="text-xs text-muted-foreground">Composition Tax ({pack.composition.levyRatePct}%)</div>
                <div className="text-base font-semibold">{formatCurrency(pack.composition.compositionTaxPayable, currency)}</div>
              </div>
              <div className="rounded border border-border p-3">
                <div className="text-xs text-muted-foreground">Inward RCM Liability</div>
                <div className="text-base font-semibold">{formatCurrency(pack.composition.inwardRcmTax, currency)}</div>
              </div>
              <div className="rounded border border-border p-3">
                <div className="text-xs text-muted-foreground">Purchase GST (No ITC)</div>
                <div className="text-base font-semibold">{formatCurrency(pack.composition.purchaseTaxWithoutItc, currency)}</div>
              </div>
            </div>
          </div>
        )
      ) : null}

      {/* ── ANNUAL RETURNS (GSTR-9 / 9C) ──────────────────────────────────── */}
      {subTab === "gstr9" ? (
        <div className="space-y-3">
          <div className="rounded border border-border bg-muted/30 p-3 text-xs space-y-1">
            <div><strong>GSTR-9 Applicability:</strong> {pack.gstr9.gstr9OptionalNotice}</div>
            <div><strong>GSTR-9C Applicability:</strong> {pack.gstr9.gstr9cApplicableNotice}</div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Table 4 Taxable Outward</div>
              <div className="text-base font-semibold">{formatCurrency(pack.gstr9.table4OutwardTaxable.taxable, currency)}</div>
            </div>
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Table 5 Nil/Exempt/Non-GST</div>
              <div className="text-base font-semibold">{formatCurrency(pack.gstr9.table5OutwardExemptNil, currency)}</div>
            </div>
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Table 6 ITC Availed (Books)</div>
              <div className="text-base font-semibold">{formatCurrency(pack.gstr9.table6ItcAvailedBooks.total, currency)}</div>
            </div>
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">HSN Reconciled Taxable</div>
              <div className="text-base font-semibold">{formatCurrency(pack.gstr9.hsnReconciledTotal, currency)}</div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
