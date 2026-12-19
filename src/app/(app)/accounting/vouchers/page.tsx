"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Plus, RotateCcw, Trash2 } from "lucide-react";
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
import { formatCurrency, formatDate } from "@/lib/utils";
import type { VoucherType } from "@/types/accounting";

interface LineDraft {
  accountId: string;
  debit: string;
  credit: string;
  description: string;
}

export default function VouchersPage() {
  const { business, user } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const [voucherType, setVoucherType] = React.useState<VoucherType>("journal");
  const [voucherDate, setVoucherDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = React.useState("");
  const [narration, setNarration] = React.useState("");
  const [lines, setLines] = React.useState<LineDraft[]>([
    { accountId: "", debit: "0", credit: "0", description: "" },
    { accountId: "", debit: "0", credit: "0", description: "" },
  ]);

  const accountsQuery = useQuery({
    queryKey: ["accounting-coa", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listAccounts(business!.id),
  });

  const entriesQuery = useQuery({
    queryKey: ["accounting-vouchers", business?.id],
    enabled: Boolean(business),
    queryFn: () => getClientServices().accounting.listJournalEntries(business!.id),
  });

  const totalDr = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCr = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const balanced = totalDr > 0 && Math.abs(totalDr - totalCr) < 0.01;
  const currency = business?.currency ?? "INR";

  const submitVoucher = async (status: "draft" | "pending_approval" | "posted") => {
    if (!business || !user) return;
    try {
      await getClientServices().accounting.createVoucher(business.id, user.id, {
        voucherType,
        voucherDate,
        referenceNo: referenceNo.trim() || null,
        narration: narration.trim() || null,
        status,
        lines: lines.map((l) => ({
          accountId: l.accountId || accountsQuery.data?.[0]?.id || "",
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          description: l.description.trim() || null,
        })),
      });
      setNarration("");
      setReferenceNo("");
      toastSuccess(`Voucher saved (${status}).`);
      entriesQuery.refetch();
    } catch (err) {
      toastError("Voucher error", normalizeError(err).userMessage);
    }
  };

  return (
    <div>
      <PageHeader
        title="Accounting Vouchers"
        description="Create Payment, Receipt, Contra, Journal, Debit/Credit Notes, Expenses, and Fixed Asset vouchers."
      />

      <div className="space-y-6 p-6">
        <div className="space-y-4 rounded-lg border border-border bg-surface p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Field label="Voucher Type" htmlFor="v-type">
              <Select id="v-type" value={voucherType} onChange={(e) => setVoucherType(e.target.value as VoucherType)}>
                <option value="payment">Payment Voucher</option>
                <option value="receipt">Receipt Voucher</option>
                <option value="contra">Contra Voucher</option>
                <option value="journal">Journal Voucher</option>
                <option value="debit_note">Debit Note</option>
                <option value="credit_note">Credit Note</option>
                <option value="expense">Expense Voucher</option>
                <option value="opening_balance">Opening Balance</option>
                <option value="bank_charges">Bank Charges</option>
                <option value="fixed_asset_purchase">Fixed Asset Purchase</option>
                <option value="depreciation">Depreciation Journal</option>
                <option value="loan_interest">Loan & Interest</option>
              </Select>
            </Field>
            <Field label="Voucher Date" htmlFor="v-date">
              <Input id="v-date" type="date" value={voucherDate} onChange={(e) => setVoucherDate(e.target.value)} />
            </Field>
            <Field label="Reference No." htmlFor="v-ref">
              <Input id="v-ref" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="Cheque / Ref #" />
            </Field>
            <Field label="Narration" htmlFor="v-nar">
              <Input id="v-nar" value={narration} onChange={(e) => setNarration(e.target.value)} placeholder="Description…" />
            </Field>
          </div>

          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <Select
                    value={line.accountId || accountsQuery.data?.[0]?.id || ""}
                    onChange={(e) =>
                      setLines((curr) => curr.map((item, i) => (i === idx ? { ...item, accountId: e.target.value } : item)))
                    }
                  >
                    {(accountsQuery.data ?? []).map((a) => (
                      <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Debit"
                    value={line.debit}
                    onChange={(e) =>
                      setLines((curr) => curr.map((item, i) => (i === idx ? { ...item, debit: e.target.value, credit: Number(e.target.value) > 0 ? "0" : item.credit } : item)))
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Credit"
                    value={line.credit}
                    onChange={(e) =>
                      setLines((curr) => curr.map((item, i) => (i === idx ? { ...item, credit: e.target.value, debit: Number(e.target.value) > 0 ? "0" : item.debit } : item)))
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    placeholder="Line note"
                    value={line.description}
                    onChange={(e) =>
                      setLines((curr) => curr.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item)))
                    }
                  />
                </div>
                <div className="flex items-center sm:col-span-1">
                  {lines.length > 2 ? (
                    <Button variant="ghost" size="sm" onClick={() => setLines((c) => c.filter((_, i) => i !== idx))}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLines((c) => [...c, { accountId: "", debit: "0", credit: "0", description: "" }])}
              >
                <Plus className="size-4" />
                Add Line
              </Button>
              <Badge variant={balanced ? "success" : "destructive"}>
                Dr {formatCurrency(totalDr, currency)} | Cr {formatCurrency(totalCr, currency)}
              </Badge>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => submitVoucher("draft")}>Save Draft</Button>
              <Button variant="outline" size="sm" onClick={() => submitVoucher("pending_approval")}>Submit Approval</Button>
              <Button size="sm" onClick={() => submitVoucher("posted")} disabled={!balanced}>Post Voucher</Button>
            </div>
          </div>
        </div>

        {entriesQuery.isLoading ? (
          <LoadingState label="Loading vouchers…" />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Voucher No.</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Narration</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(entriesQuery.data ?? []).map((entry) => {
                  const amt = entry.lines.reduce((s, l) => s + l.debit, 0);
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>{formatDate(entry.voucherDate)}</TableCell>
                      <TableCell className="font-mono text-xs">{entry.voucherNo}</TableCell>
                      <TableCell><Badge variant="secondary">{entry.voucherType}</Badge></TableCell>
                      <TableCell className="text-xs">{entry.narration ?? "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(amt, currency)}</TableCell>
                      <TableCell>
                        <Badge variant={entry.status === "posted" ? "success" : entry.status === "reversed" ? "destructive" : "warning"}>
                          {entry.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {entry.status === "draft" || entry.status === "pending_approval" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!business || !user) return;
                                await getClientServices().accounting.approveAndPost(business.id, user.id, entry.id);
                                entriesQuery.refetch();
                              }}
                            >
                              <Check className="size-3.5" />
                              Post
                            </Button>
                          ) : null}
                          {entry.status === "posted" ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                if (!business || !user) return;
                                await getClientServices().accounting.reverseEntry(business.id, user.id, entry.id, "Manual reversal");
                                entriesQuery.refetch();
                              }}
                            >
                              <RotateCcw className="size-3.5" />
                              Reverse
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
