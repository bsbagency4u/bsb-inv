import type { AllocationRequest, OutstandingRow } from "@/lib/party-ledger";
import type { Payment } from "@/types/domain";

function toPaise(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export type AllocationStrategy = "fifo" | "due_date" | "manual";

export interface BillAllocationLine {
  invoiceId: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string | null;
  originalAmount: number;
  previouslyPaid: number;
  outstandingAmount: number;
  adjustmentAmount: number;
  remainingBalance: number;
  selected: boolean;
}

export interface AllocationSummary {
  voucherAmount: number;
  allocatedAmount: number;
  unallocatedAmount: number;
  remainingToAllocate: number;
  isValid: boolean;
  errors: string[];
}

export interface VoucherAmountSyncResult {
  nextVoucherAmount: number;
  isAutoSynced: boolean;
}

/**
 * Computes the next voucher amount when bill allocations change:
 * - If the current amount is 0 (empty) or was previously auto-synced, mirror the total allocated amount.
 * - If the user manually entered a voucher amount, preserve it untouched so validation/unallocated UX applies.
 * - If all allocations are cleared and the amount was auto-synced, reset voucher amount to 0.
 */
export function syncVoucherAmountWithAllocations(
  currentVoucherAmount: number,
  isCurrentlyAutoSynced: boolean,
  nextBills: BillAllocationLine[]
): VoucherAmountSyncResult {
  const nextAllocatedPaise = nextBills.reduce(
    (sum, b) => sum + Math.max(0, toPaise(b.adjustmentAmount)),
    0
  );
  const currentPaise = Math.max(0, toPaise(currentVoucherAmount));

  if (currentPaise === 0 || isCurrentlyAutoSynced) {
    return {
      nextVoucherAmount: fromPaise(nextAllocatedPaise),
      isAutoSynced: nextAllocatedPaise > 0,
    };
  }

  return {
    nextVoucherAmount: fromPaise(currentPaise),
    isAutoSynced: false,
  };
}

export function buildInitialBillLines(rows: OutstandingRow[]): BillAllocationLine[] {
  return rows.map((row) => ({
    invoiceId: row.invoiceId,
    invoiceNo: row.invoiceNo,
    invoiceDate: row.invoiceDate,
    dueDate: row.dueDate,
    originalAmount: row.total,
    previouslyPaid: fromPaise(toPaise(row.paid) + toPaise(row.adjustments)),
    outstandingAmount: row.balance,
    adjustmentAmount: 0,
    remainingBalance: row.balance,
    selected: false,
  }));
}

export function autoAllocateBills(
  voucherAmount: number,
  bills: BillAllocationLine[],
  strategy: Exclude<AllocationStrategy, "manual">
): BillAllocationLine[] {
  const sorted = [...bills].sort((a, b) => {
    if (strategy === "due_date") {
      const da = (a.dueDate || a.invoiceDate).slice(0, 10);
      const db = (b.dueDate || b.invoiceDate).slice(0, 10);
      return da.localeCompare(db) || a.invoiceNo.localeCompare(b.invoiceNo);
    }
    // FIFO: oldest invoiceDate first
    return a.invoiceDate.slice(0, 10).localeCompare(b.invoiceDate.slice(0, 10)) || a.invoiceNo.localeCompare(b.invoiceNo);
  });

  let remainingPaise = Math.max(0, toPaise(voucherAmount));
  const allocatedById = new Map<string, number>();

  for (const bill of sorted) {
    if (remainingPaise <= 0) {
      allocatedById.set(bill.invoiceId, 0);
      continue;
    }
    const duePaise = Math.max(0, toPaise(bill.outstandingAmount));
    const applyPaise = Math.min(remainingPaise, duePaise);
    allocatedById.set(bill.invoiceId, applyPaise);
    remainingPaise -= applyPaise;
  }

  return bills.map((bill) => {
    const adjPaise = allocatedById.get(bill.invoiceId) ?? 0;
    const duePaise = toPaise(bill.outstandingAmount);
    return {
      ...bill,
      selected: adjPaise > 0,
      adjustmentAmount: fromPaise(adjPaise),
      remainingBalance: fromPaise(Math.max(0, duePaise - adjPaise)),
    };
  });
}

export function updateSingleBillAllocation(
  bills: BillAllocationLine[],
  invoiceId: string,
  adjustmentAmount: number
): BillAllocationLine[] {
  const adjPaise = Math.max(0, toPaise(adjustmentAmount));
  return bills.map((bill) => {
    if (bill.invoiceId !== invoiceId) return bill;
    const duePaise = toPaise(bill.outstandingAmount);
    return {
      ...bill,
      selected: adjPaise > 0,
      adjustmentAmount: fromPaise(adjPaise),
      remainingBalance: fromPaise(Math.max(0, duePaise - adjPaise)),
    };
  });
}

export function summarizeBillAllocations(
  voucherAmount: number,
  bills: BillAllocationLine[]
): AllocationSummary {
  const voucherPaise = Math.max(0, toPaise(voucherAmount));
  let allocatedPaise = 0;
  const errors: string[] = [];

  for (const bill of bills) {
    const adjPaise = toPaise(bill.adjustmentAmount);
    const duePaise = toPaise(bill.outstandingAmount);
    if (adjPaise < 0) {
      errors.push(`${bill.invoiceNo}: adjustment cannot be negative.`);
    }
    if (adjPaise > duePaise) {
      errors.push(
        `${bill.invoiceNo}: adjustment (${fromPaise(adjPaise)}) exceeds outstanding (${bill.outstandingAmount}).`
      );
    }
    allocatedPaise += adjPaise;
  }

  if (allocatedPaise > voucherPaise) {
    errors.push(
      `Total allocated (${fromPaise(allocatedPaise)}) exceeds voucher amount (${fromPaise(voucherPaise)}).`
    );
  }

  const unallocatedPaise = Math.max(0, voucherPaise - allocatedPaise);
  return {
    voucherAmount: fromPaise(voucherPaise),
    allocatedAmount: fromPaise(allocatedPaise),
    unallocatedAmount: fromPaise(unallocatedPaise),
    remainingToAllocate: fromPaise(unallocatedPaise),
    isValid: errors.length === 0,
    errors,
  };
}

export function toAllocationRequests(
  bills: BillAllocationLine[],
  partyType: "customer" | "supplier"
): AllocationRequest[] {
  return bills
    .filter((b) => b.adjustmentAmount > 0)
    .map((b) => ({
      salesInvoiceId: partyType === "customer" ? b.invoiceId : null,
      purchaseInvoiceId: partyType === "supplier" ? b.invoiceId : null,
      amount: fromPaise(toPaise(b.adjustmentAmount)),
    }));
}

export function computePartyUnallocatedAdvance(
  partyId: string,
  partyType: "customer" | "supplier",
  payments: Payment[]
): { totalAdvance: number; unallocatedPayments: Array<{ payment: Payment; unallocated: number }> } {
  const unallocatedPayments: Array<{ payment: Payment; unallocated: number }> = [];
  let totalPaise = 0;

  for (const p of payments) {
    if (p.status === "cancelled") continue;
    if (p.partyType !== partyType || p.partyId !== partyId) continue;
    const allocatedPaise = (p.allocations ?? []).reduce((s, a) => s + toPaise(a.amount), 0);
    // Also count legacy single-invoice link when allocations array is empty
    const legacyLinked =
      (p.allocations?.length ?? 0) === 0 && (p.salesInvoiceId || p.purchaseInvoiceId)
        ? toPaise(p.amount)
        : 0;
    const usedPaise = Math.max(allocatedPaise, legacyLinked);
    const remPaise = Math.max(0, toPaise(p.amount) - usedPaise);
    if (remPaise > 0) {
      totalPaise += remPaise;
      unallocatedPayments.push({ payment: p, unallocated: fromPaise(remPaise) });
    }
  }

  return { totalAdvance: fromPaise(totalPaise), unallocatedPayments };
}
