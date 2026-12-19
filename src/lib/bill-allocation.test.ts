import { describe, expect, it } from "vitest";
import {
  autoAllocateBills,
  buildInitialBillLines,
  computePartyUnallocatedAdvance,
  summarizeBillAllocations,
  syncVoucherAmountWithAllocations,
  updateSingleBillAllocation,
} from "./bill-allocation";
import { buildPaymentPostingLines, resolveSystemAccountMap } from "./accounting-engine";
import { LocalAccountingRepository } from "@/repositories/local/accounting.repository";
import { LocalAuditRepository } from "@/repositories/local/audit.repository";
import { LocalBusinessRepository } from "@/repositories/local/business.repository";
import { LocalInventoryRepository } from "@/repositories/local/inventory.repository";
import { LocalNotificationRepository } from "@/repositories/local/notification.repository";
import { LocalPartyRepository } from "@/repositories/local/party.repository";
import { LocalProductRepository } from "@/repositories/local/product.repository";
import { LocalProfileRepository } from "@/repositories/local/profile.repository";
import { LocalTeamRepository } from "@/repositories/local/team.repository";
import { LocalTransactionRepository } from "@/repositories/local/transaction.repository";
import type { Repositories } from "@/repositories/types";
import { AccountingService } from "@/services/accounting.service";
import { AuditService } from "@/services/audit.service";
import { AuthorizationService } from "@/services/authorization.service";
import { NotificationService } from "@/services/notification.service";
import { TransactionService } from "@/services/transaction.service";
import type { OutstandingRow } from "./party-ledger";

function makeOutstanding(): OutstandingRow[] {
  return [
    {
      partyId: "c1",
      partyName: "Raj Medical",
      invoiceId: "inv-1",
      invoiceNo: "INV-001",
      invoiceDate: "2026-12-01",
      dueDate: "2026-12-10",
      total: 10000,
      paid: 0,
      adjustments: 0,
      balance: 10000,
      daysOverdue: 9,
      agingBucket: "0-30",
    },
    {
      partyId: "c1",
      partyName: "Raj Medical",
      invoiceId: "inv-2",
      invoiceNo: "INV-002",
      invoiceDate: "2026-12-03",
      dueDate: "2026-12-05",
      total: 8000,
      paid: 0,
      adjustments: 0,
      balance: 8000,
      daysOverdue: 14,
      agingBucket: "0-30",
    },
    {
      partyId: "c1",
      partyName: "Raj Medical",
      invoiceId: "inv-3",
      invoiceNo: "INV-003",
      invoiceDate: "2026-12-06",
      dueDate: "2026-12-20",
      total: 5000,
      paid: 0,
      adjustments: 0,
      balance: 5000,
      daysOverdue: 0,
      agingBucket: "0-30",
    },
  ];
}

function makeStack() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v); },
        removeItem: (k: string) => { store.delete(k); },
      },
    },
  });
  const team = new LocalTeamRepository();
  team.getMemberPermissions = async (_bId: string, uId: string) => (uId === "u1" ? ["*"] : []);
  const repos: Repositories = {
    businesses: new LocalBusinessRepository(),
    profiles: new LocalProfileRepository(),
    audits: new LocalAuditRepository(),
    products: new LocalProductRepository(),
    inventory: new LocalInventoryRepository(),
    parties: new LocalPartyRepository(),
    transactions: new LocalTransactionRepository(),
    notifications: new LocalNotificationRepository(),
    team,
    accounting: new LocalAccountingRepository(),
  };
  const audits = new AuditService(repos);
  const auth = new AuthorizationService(repos);
  const notifications = new NotificationService(repos);
  const accounting = new AccountingService(repos, audits, auth);
  const transactions = new TransactionService(repos, audits, notifications, auth, accounting);
  return { repos, accounting, transactions };
}

describe("Bill-wise & Party-wise Allocation Engine", () => {
  it("allocates FIFO (oldest invoice first) and computes exact remaining balances", () => {
    const bills = buildInitialBillLines(makeOutstanding());
    const allocated = autoAllocateBills(15000, bills, "fifo");
    expect(allocated.find((b) => b.invoiceNo === "INV-001")?.adjustmentAmount).toBe(10000);
    expect(allocated.find((b) => b.invoiceNo === "INV-001")?.remainingBalance).toBe(0);
    expect(allocated.find((b) => b.invoiceNo === "INV-002")?.adjustmentAmount).toBe(5000);
    expect(allocated.find((b) => b.invoiceNo === "INV-002")?.remainingBalance).toBe(3000);
    expect(allocated.find((b) => b.invoiceNo === "INV-003")?.adjustmentAmount).toBe(0);
    expect(allocated.find((b) => b.invoiceNo === "INV-003")?.remainingBalance).toBe(5000);

    const summary = summarizeBillAllocations(15000, allocated);
    expect(summary.isValid).toBe(true);
    expect(summary.allocatedAmount).toBe(15000);
    expect(summary.unallocatedAmount).toBe(0);
  });

  it("allocates by Due-Date priority (earliest due date first)", () => {
    const bills = buildInitialBillLines(makeOutstanding());
    const allocated = autoAllocateBills(15000, bills, "due_date");
    // INV-002 due 2026-12-05 comes first (8000), then INV-001 due 2026-12-10 (7000)
    expect(allocated.find((b) => b.invoiceNo === "INV-002")?.adjustmentAmount).toBe(8000);
    expect(allocated.find((b) => b.invoiceNo === "INV-001")?.adjustmentAmount).toBe(7000);
    expect(allocated.find((b) => b.invoiceNo === "INV-001")?.remainingBalance).toBe(3000);
  });

  it("rejects allocation exceeding voucher amount or invoice outstanding", () => {
    let bills = buildInitialBillLines(makeOutstanding());
    bills = updateSingleBillAllocation(bills, "inv-1", 12000); // > 10000 outstanding
    const sum1 = summarizeBillAllocations(15000, bills);
    expect(sum1.isValid).toBe(false);
    expect(sum1.errors.some((e) => e.includes("exceeds outstanding"))).toBe(true);

    bills = updateSingleBillAllocation(buildInitialBillLines(makeOutstanding()), "inv-1", 10000);
    const sum2 = summarizeBillAllocations(8000, bills); // 10000 > 8000 voucher
    expect(sum2.isValid).toBe(false);
    expect(sum2.errors.some((e) => e.includes("exceeds voucher amount"))).toBe(true);
  });

  it("splits partial allocation + unallocated advance in accounting journal lines", async () => {
    const { repos, accounting } = makeStack();
    const biz = await repos.businesses.create("u1", { name: "Test", type: "pharmacy", currency: "INR" });
    const accounts = await accounting.ensureDefaultCoa(biz.id);
    const sys = resolveSystemAccountMap(accounts);

    const lines = buildPaymentPostingLines(
      {
        id: "p1",
        businessId: biz.id,
        documentNo: "REC-01",
        direction: "in",
        partyType: "customer",
        partyId: "c1",
        salesInvoiceId: "inv-1",
        purchaseInvoiceId: null,
        amount: 15000,
        mode: "upi",
        reference: null,
        paymentDate: "2026-12-19",
        notes: null,
        status: "posted",
        allocations: [
          { id: "a1", businessId: biz.id, paymentId: "p1", salesInvoiceId: "inv-1", purchaseInvoiceId: null, amount: 12000, createdAt: "" },
        ],
        createdAt: "",
      },
      sys
    );
    expect(lines.reduce((s, l) => s + l.debit, 0)).toBe(15000);
    expect(lines.reduce((s, l) => s + l.credit, 0)).toBe(15000);
    expect(lines.some((l) => l.credit === 12000)).toBe(true);
    expect(lines.some((l) => l.credit === 3000)).toBe(true);
  });

  it("computes unallocated advance balance across payments", () => {
    const res = computePartyUnallocatedAdvance("s1", "supplier", [
      {
        id: "p1",
        businessId: "b1",
        direction: "out",
        partyType: "supplier",
        partyId: "s1",
        salesInvoiceId: null,
        purchaseInvoiceId: null,
        amount: 5000,
        mode: "bank",
        reference: null,
        paymentDate: "2026-12-10",
        notes: null,
        status: "posted",
        allocations: [
          { id: "a1", businessId: "b1", paymentId: "p1", salesInvoiceId: null, purchaseInvoiceId: "bill-1", amount: 3000, createdAt: "" },
        ],
        createdAt: "",
      },
    ]);
    expect(res.totalAdvance).toBe(2000);
    expect(res.unallocatedPayments).toHaveLength(1);
  });

  it("reconciles purchase bill status & prevents concurrent over-allocation via TransactionService", async () => {
    const { repos, accounting, transactions } = makeStack();
    const bizId = "demo-business";
    const sup = await repos.parties.createSupplier(bizId, "u1", { name: "Ayushman Pharma" });
    const bill = await repos.transactions.createPurchaseInvoice(
      bizId,
      "u1",
      {
        billNo: "BILL-2026-000001",
        supplierId: sup.id,
        invoiceDate: "2026-12-17",
        status: "unpaid",
        subtotal: 2000,
        discount: 0,
        taxTotal: 0,
        total: 2000,
        paidAmount: 0,
      },
      []
    );
    await accounting.postPurchaseInvoice(bizId, "u1", bill);
    expect(bill.total).toBe(2000);

    // Partial payment ₹1,200
    await transactions.createPayment(bizId, "u1", {
      direction: "out",
      partyType: "supplier",
      partyId: sup.id,
      amount: 1200,
      mode: "bank",
      paymentDate: "2026-12-18",
      allocations: [{ purchaseInvoiceId: bill.id, amount: 1200 }],
    });

    const afterPartial = await repos.transactions.getPurchaseInvoice(bizId, bill.id);
    expect(afterPartial?.status).toBe("partial");
    expect(afterPartial?.paidAmount).toBe(1200);

    // Concurrent attempt to pay ₹1,000 when only ₹800 remains -> must reject!
    await expect(
      transactions.createPayment(bizId, "u1", {
        direction: "out",
        partyType: "supplier",
        partyId: sup.id,
        amount: 1000,
        mode: "cash",
        paymentDate: "2026-12-19",
        allocations: [{ purchaseInvoiceId: bill.id, amount: 1000 }],
      })
    ).rejects.toThrow();

    // Exact remaining ₹800 -> marks paid + Trial Balance stays balanced!
    await transactions.createPayment(bizId, "u1", {
      direction: "out",
      partyType: "supplier",
      partyId: sup.id,
      amount: 800,
      mode: "cash",
      paymentDate: "2026-12-19",
      allocations: [{ purchaseInvoiceId: bill.id, amount: 800 }],
    });
    const afterFull = await repos.transactions.getPurchaseInvoice(bizId, bill.id);
    expect(afterFull?.status).toBe("paid");

    const tb = await accounting.trialBalance(bizId, "2026-04-01", "2027-03-31");
    expect(tb.isBalanced).toBe(true);
  });

  it("supports advance receipt without invoice and future invoice adjustment", async () => {
    const { repos, transactions } = makeStack();
    const bizId = "demo-business";
    const cust = await repos.parties.createCustomer(bizId, "u1", { name: "Advance Clinic" });

    // 1. Advance receipt ₹5,000 without invoice
    const adv = await transactions.createPayment(bizId, "u1", {
      direction: "in",
      partyType: "customer",
      partyId: cust.id,
      amount: 5000,
      mode: "upi",
      paymentDate: "2026-12-18",
      allocations: [],
    });
    expect(adv.allocations).toHaveLength(0);

    // 2. Create future invoice ₹3,000
    const inv = await repos.transactions.createSalesInvoice(
      bizId,
      "u1",
      {
        invoiceNo: "INV-ADV-01",
        customerId: cust.id,
        invoiceDate: "2026-12-19",
        status: "completed",
        subtotal: 3000,
        discount: 0,
        taxTotal: 0,
        total: 3000,
        paidAmount: 0,
      },
      []
    );

    // 3. Apply existing advance against the new invoice
    const adjusted = await transactions.allocateExistingAdvance(bizId, "u1", adv.id, [
      { salesInvoiceId: inv.id, amount: 3000 },
    ]);
    expect(adjusted.allocations).toHaveLength(1);
    const updatedInv = await repos.transactions.getSalesInvoice(bizId, inv.id);
    expect(updatedInv?.status).toBe("paid");
    expect(updatedInv?.paidAmount).toBe(3000);

    const remainingAdv = computePartyUnallocatedAdvance(cust.id, "customer", [adjusted]);
    expect(remainingAdv.totalAdvance).toBe(2000);
  });
});

describe("syncVoucherAmountWithAllocations", () => {
  const sampleBills = () =>
    buildInitialBillLines([
      {
        invoiceId: "b1",
        invoiceNo: "BILL-001",
        partyId: "s1",
        partyName: "Test Supplier",
        invoiceDate: "2026-12-01",
        dueDate: "2026-12-15",
        total: 1000,
        paid: 0,
        adjustments: 0,
        balance: 1000,
        daysOverdue: 0,
        agingBucket: "0-30",
      },
      {
        invoiceId: "b2",
        invoiceNo: "BILL-002",
        partyId: "s1",
        partyName: "Test Supplier",
        invoiceDate: "2026-12-05",
        dueDate: "2026-12-20",
        total: 500,
        paid: 0,
        adjustments: 0,
        balance: 500,
        daysOverdue: 0,
        agingBucket: "0-30",
      },
    ]);

  it("auto-fills voucher amount to ₹1,000 when adjustment is ₹1,000 and voucher amount is zero", () => {
    const bills = updateSingleBillAllocation(sampleBills(), "b1", 1000);
    const synced = syncVoucherAmountWithAllocations(0, false, bills);
    expect(synced).toEqual({ nextVoucherAmount: 1000, isAutoSynced: true });

    const summary = summarizeBillAllocations(synced.nextVoucherAmount, bills);
    expect(summary.isValid).toBe(true);
    expect(summary.unallocatedAmount).toBe(0);
    expect(summary.allocatedAmount).toBe(1000);
  });

  it("validates ₹1,000 voucher amount with ₹1,000 allocation", () => {
    const bills = updateSingleBillAllocation(sampleBills(), "b1", 1000);
    const synced = syncVoucherAmountWithAllocations(1000, false, bills);
    expect(synced).toEqual({ nextVoucherAmount: 1000, isAutoSynced: false });

    const summary = summarizeBillAllocations(synced.nextVoucherAmount, bills);
    expect(summary.isValid).toBe(true);
    expect(summary.unallocatedAmount).toBe(0);
  });

  it("shows ₹1,000 unallocated when voucher amount is ₹2,000 and allocation is ₹1,000", () => {
    const bills = updateSingleBillAllocation(sampleBills(), "b1", 1000);
    const synced = syncVoucherAmountWithAllocations(2000, false, bills);
    expect(synced).toEqual({ nextVoucherAmount: 2000, isAutoSynced: false });

    const summary = summarizeBillAllocations(synced.nextVoucherAmount, bills);
    expect(summary.isValid).toBe(true);
    expect(summary.unallocatedAmount).toBe(1000);
  });

  it("blocks posting when voucher amount is ₹500 and allocation is ₹1,000", () => {
    const bills = updateSingleBillAllocation(sampleBills(), "b1", 1000);
    const synced = syncVoucherAmountWithAllocations(500, false, bills);
    expect(synced).toEqual({ nextVoucherAmount: 500, isAutoSynced: false });

    const summary = summarizeBillAllocations(synced.nextVoucherAmount, bills);
    expect(summary.isValid).toBe(false);
    expect(summary.errors[0]).toContain("exceeds voucher amount");
  });

  it("auto-fills ₹1,500 across multiple bills when voucher amount starts at zero", () => {
    let bills = updateSingleBillAllocation(sampleBills(), "b1", 1000);
    const first = syncVoucherAmountWithAllocations(0, false, bills);
    expect(first).toEqual({ nextVoucherAmount: 1000, isAutoSynced: true });

    bills = updateSingleBillAllocation(bills, "b2", 500);
    const second = syncVoucherAmountWithAllocations(first.nextVoucherAmount, first.isAutoSynced, bills);
    expect(second).toEqual({ nextVoucherAmount: 1500, isAutoSynced: true });
  });

  it("clears auto-filled amount when all allocations are cleared, but preserves manual amount", () => {
    const cleared = sampleBills();
    expect(syncVoucherAmountWithAllocations(1500, true, cleared)).toEqual({
      nextVoucherAmount: 0,
      isAutoSynced: false,
    });
    expect(syncVoucherAmountWithAllocations(2000, false, cleared)).toEqual({
      nextVoucherAmount: 2000,
      isAutoSynced: false,
    });
  });
});
