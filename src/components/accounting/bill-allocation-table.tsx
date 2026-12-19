"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  autoAllocateBills,
  summarizeBillAllocations,
  updateSingleBillAllocation,
  type AllocationStrategy,
  type BillAllocationLine,
} from "@/lib/bill-allocation";

export function BillAllocationTable({
  voucherAmount,
  bills,
  onChange,
  currency,
  advanceBalance = 0,
  partyLabel = "Party",
  isAmountAutoSynced = false,
  advanceAccepted = false,
  onAdvanceAcceptedChange,
}: {
  voucherAmount: number;
  bills: BillAllocationLine[];
  onChange: (next: BillAllocationLine[]) => void;
  currency: string;
  advanceBalance?: number;
  partyLabel?: string;
  isAmountAutoSynced?: boolean;
  advanceAccepted?: boolean;
  onAdvanceAcceptedChange?: (accepted: boolean) => void;
}) {
  const [mode, setMode] = React.useState<"bill_wise" | "party_wise">("bill_wise");
  const summary = React.useMemo(
    () => summarizeBillAllocations(voucherAmount, bills),
    [voucherAmount, bills]
  );

  const applyStrategy = (strategy: Exclude<AllocationStrategy, "manual">) => {
    onChange(autoAllocateBills(voucherAmount, bills, strategy));
  };

  const clearAll = () => {
    onChange(
      bills.map((b) => ({
        ...b,
        selected: false,
        adjustmentAmount: 0,
        remainingBalance: b.outstandingAmount,
      }))
    );
  };

  const toggleSelect = (bill: BillAllocationLine, checked: boolean) => {
    if (!checked) {
      onChange(updateSingleBillAllocation(bills, bill.invoiceId, 0));
      return;
    }
    const maxAllowed =
      voucherAmount <= 0 || isAmountAutoSynced
        ? bill.outstandingAmount
        : Math.max(0, Math.min(bill.outstandingAmount, summary.remainingToAllocate));
    onChange(updateSingleBillAllocation(bills, bill.invoiceId, maxAllowed));
  };

  const totalOutstanding = bills.reduce((s, b) => s + b.outstandingAmount, 0);
  const remainingOutstanding = Math.max(0, Math.round((totalOutstanding - summary.allocatedAmount) * 100) / 100);
  const needsAdvanceConfirmation = summary.isValid && summary.unallocatedAmount > 0 && voucherAmount > 0;

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Bill-wise & Party-wise Adjustment ({bills.length} pending)
          </h3>
          <p className="text-xs text-muted-foreground">
            Total {partyLabel} Outstanding: <strong>{formatCurrency(totalOutstanding, currency)}</strong> · Available Advance: <strong>{formatCurrency(advanceBalance, currency)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode("bill_wise")}
              className={`rounded px-2.5 py-1 font-medium ${mode === "bill_wise" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Bill-wise (Manual)
            </button>
            <button
              type="button"
              onClick={() => setMode("party_wise")}
              className={`rounded px-2.5 py-1 font-medium ${mode === "party_wise" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Party-wise (Auto)
            </button>
          </div>

          <Button type="button" variant="outline" size="sm" onClick={() => applyStrategy("fifo")} disabled={bills.length === 0 || voucherAmount <= 0}>
            FIFO (Oldest First)
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => applyStrategy("due_date")} disabled={bills.length === 0 || voucherAmount <= 0}>
            Due-Date Priority
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={clearAll} disabled={bills.length === 0}>
            Clear
          </Button>
        </div>
      </div>

      {/* Allocation Summary Bar */}
      <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/30 p-3 text-xs sm:grid-cols-6">
        <div>
          <span className="text-muted-foreground">Voucher Amount</span>
          <div className="font-semibold tabular-nums">
            {formatCurrency(summary.voucherAmount, currency)}
            {isAmountAutoSynced && summary.voucherAmount > 0 ? (
              <span className="ml-1 text-[10px] font-normal text-primary">(auto)</span>
            ) : null}
          </div>
        </div>
        <div>
          <span className="text-muted-foreground">Allocated Amount</span>
          <div className="font-semibold tabular-nums text-primary">{formatCurrency(summary.allocatedAmount, currency)}</div>
        </div>
        <div>
          <span className="text-muted-foreground">Unallocated (Advance)</span>
          <div className="font-semibold tabular-nums">{formatCurrency(summary.unallocatedAmount, currency)}</div>
        </div>
        <div>
          <span className="text-muted-foreground">Previous Advance Bal.</span>
          <div className="font-semibold tabular-nums">{formatCurrency(advanceBalance, currency)}</div>
        </div>
        <div>
          <span className="text-muted-foreground">Remaining Outstanding</span>
          <div className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {formatCurrency(remainingOutstanding, currency)}
          </div>
        </div>
        <div>
          <span className="text-muted-foreground">Status</span>
          <div className="mt-0.5">
            {summary.isValid ? (
              needsAdvanceConfirmation && !advanceAccepted ? (
                <Badge variant="warning" className="gap-1">
                  <AlertTriangle className="size-3" />
                  Confirm Advance
                </Badge>
              ) : (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="size-3" />
                  {summary.unallocatedAmount > 0 && bills.length > 0
                    ? "Partial + Advance"
                    : bills.length === 0
                      ? "Advance / On-Account"
                      : "Valid"}
                </Badge>
              )
            ) : (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="size-3" />
                Over-allocated
              </Badge>
            )}
          </div>
        </div>
      </div>

      {needsAdvanceConfirmation && onAdvanceAcceptedChange ? (
        <label className="flex cursor-pointer items-start gap-2 rounded-md border border-amber-300 bg-amber-50/70 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <input
            type="checkbox"
            checked={advanceAccepted}
            onChange={(e) => onAdvanceAcceptedChange(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <strong>{formatCurrency(summary.unallocatedAmount, currency)}</strong> is unallocated against any bill.
            I confirm recording this amount as <strong>Advance / On-Account</strong> for {partyLabel}.
          </span>
        </label>
      ) : null}

      {summary.errors.length > 0 ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
          {summary.errors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      ) : null}

      {bills.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          No pending invoices for this party. Saving this voucher records an <strong>Advance / On-Account</strong> entry of {formatCurrency(voucherAmount, currency)}.
        </div>
      ) : (
        <div className="overflow-x-auto rounded border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">Select</TableHead>
                <TableHead>Invoice No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Original</TableHead>
                <TableHead className="text-right">Prev. Paid</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead className="w-36 text-right">Adjustment (₹)</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bills.map((bill) => (
                <TableRow key={bill.invoiceId}>
                  <TableCell>
                    <input
                      type="checkbox"
                      checked={bill.selected}
                      onChange={(e) => toggleSelect(bill, e.target.checked)}
                      aria-label={`Select ${bill.invoiceNo}`}
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs font-medium">{bill.invoiceNo}</TableCell>
                  <TableCell className="text-xs">{formatDate(bill.invoiceDate)}</TableCell>
                  <TableCell className="text-xs">{bill.dueDate ? formatDate(bill.dueDate) : "—"}</TableCell>
                  <TableCell className="text-right text-xs tabular-nums">{formatCurrency(bill.originalAmount, currency)}</TableCell>
                  <TableCell className="text-right text-xs tabular-nums">{formatCurrency(bill.previouslyPaid, currency)}</TableCell>
                  <TableCell className="text-right text-xs font-medium tabular-nums">{formatCurrency(bill.outstandingAmount, currency)}</TableCell>
                  <TableCell className="text-right">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      max={bill.outstandingAmount}
                      value={bill.adjustmentAmount === 0 ? "" : bill.adjustmentAmount}
                      placeholder="0.00"
                      onChange={(e) =>
                        onChange(updateSingleBillAllocation(bills, bill.invoiceId, Number(e.target.value) || 0))
                      }
                      className="h-8 text-right tabular-nums text-xs"
                    />
                  </TableCell>
                  <TableCell className="text-right text-xs font-semibold tabular-nums">
                    {formatCurrency(bill.remainingBalance, currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
