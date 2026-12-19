import { describe, expect, it } from "vitest";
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
import {
  computeAnnualDepreciation,
  indianFinancialYearForDate,
  parseBankStatementCsv,
  validateBalancedLines,
} from "./accounting-engine";
import type { Payment, PurchaseInvoice, PurchaseReturn, SalesInvoice, SalesReturn } from "@/types/domain";

function makeRepos(): Repositories {
  const team = new LocalTeamRepository();
  team.getMemberPermissions = async (_businessId: string, userId: string) =>
    userId === "u1" || userId === "u2" ? ["*"] : [];
  return {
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
}

function makeService(repos: Repositories) {
  const audits = new AuditService(repos);
  const auth = new AuthorizationService(repos);
  return new AccountingService(repos, audits, auth);
}

describe("Enterprise Accounting & Finance Engine", () => {
  it("validates balanced vs unbalanced journal lines", () => {
    expect(
      validateBalancedLines([
        { accountId: "a1", debit: 100, credit: 0 },
        { accountId: "a2", debit: 0, credit: 100 },
      ]).ok
    ).toBe(true);

    expect(
      validateBalancedLines([
        { accountId: "a1", debit: 100, credit: 0 },
        { accountId: "a2", debit: 0, credit: 90 },
      ]).ok
    ).toBe(false);

    expect(
      validateBalancedLines([
        { accountId: "a1", debit: 100, credit: 50 },
        { accountId: "a2", debit: 0, credit: 50 },
      ]).ok
    ).toBe(false);
  });

  it("auto-posts Sales, Purchase (ITC & non-ITC), Returns, Payments and reconciles TB, P&L & Balance Sheet", async () => {
    const repos = makeRepos();
    const svc = makeService(repos);
    const biz = await repos.businesses.create("u1", { name: "MedCare Pharmacy", type: "pharmacy", currency: "INR" });

    // 1. Purchase Bill with recoverable ITC (₹1000 taxable + ₹50 CGST/SGST = ₹1050)
    const purchase: PurchaseInvoice = {
      id: "pur-1",
      businessId: biz.id,
      billNo: "PUR-001",
      supplierId: "sup-1",
      purchaseOrderId: null,
      invoiceDate: "2026-12-02",
      dueDate: null,
      status: "completed",
      subtotal: 1000,
      discount: 0,
      taxTotal: 50,
      total: 1050,
      paidAmount: 0,
      notes: null,
      intraState: true,
      itcEligible: true,
      items: [],
      createdAt: "2026-12-02T00:00:00Z",
      updatedAt: "2026-12-02T00:00:00Z",
    };
    const purJe = await svc.postPurchaseInvoice(biz.id, "u1", purchase);
    expect(purJe).not.toBeNull();

    // Duplicate retry must not create a second journal entry
    const dupPurJe = await svc.postPurchaseInvoice(biz.id, "u1", purchase);
    expect(dupPurJe).toBeNull();

    // 2. Sales Invoice (₹500 taxable + ₹25 GST = ₹525, paid ₹200 cash, ₹325 AR, COGS ₹300)
    const sale: SalesInvoice = {
      id: "sal-1",
      businessId: biz.id,
      invoiceNo: "INV-001",
      customerId: "cust-1",
      invoiceDate: "2026-12-05",
      dueDate: null,
      status: "partial",
      subtotal: 500,
      discount: 0,
      taxTotal: 25,
      total: 525,
      paidAmount: 200,
      paymentMode: "cash",
      notes: null,
      intraState: true,
      items: [],
      createdAt: "2026-12-05T00:00:00Z",
      updatedAt: "2026-12-05T00:00:00Z",
    };
    const salJe = await svc.postSalesInvoice(biz.id, "u1", sale, 300);
    expect(salJe).not.toBeNull();

    // 3. Sales Return (₹105) + Purchase Return (₹210) + Receipt (₹325)
    const sRet: SalesReturn = {
      id: "sr-1",
      businessId: biz.id,
      salesInvoiceId: sale.id,
      customerId: "cust-1",
      returnNo: "SR-001",
      returnDate: "2026-12-06",
      reason: "Excess",
      total: 105,
      notes: null,
      items: [],
      createdAt: "2026-12-06T00:00:00Z",
    };
    await svc.postSalesReturn(biz.id, "u1", sRet, sale, 60);

    const pRet: PurchaseReturn = {
      id: "pr-1",
      businessId: biz.id,
      purchaseInvoiceId: purchase.id,
      supplierId: "sup-1",
      returnNo: "PR-001",
      returnDate: "2026-12-06",
      reason: "Damaged",
      total: 210,
      notes: null,
      items: [],
      createdAt: "2026-12-06T00:00:00Z",
    };
    await svc.postPurchaseReturn(biz.id, "u1", pRet, purchase);

    const rec: Payment = {
      id: "pay-1",
      businessId: biz.id,
      documentNo: "REC-001",
      direction: "in",
      partyType: "customer",
      partyId: "cust-1",
      salesInvoiceId: sale.id,
      purchaseInvoiceId: null,
      amount: 220,
      mode: "cash",
      reference: null,
      paymentDate: "2026-12-07",
      notes: null,
      status: "posted",
      createdAt: "2026-12-07T00:00:00Z",
    };
    await svc.postPayment(biz.id, "u1", rec);

    // Verify Trial Balance & Balance Sheet Equations
    const tb = await svc.trialBalance(biz.id, "2026-04-01", "2027-03-31");
    expect(tb.isBalanced).toBe(true);
    expect(tb.totalDebit).toBe(tb.totalCredit);
    expect(tb.totalDebit).toBeGreaterThan(0);

    const pnl = await svc.profitAndLoss(biz.id, "2026-04-01", "2027-03-31");
    // Net Sales = 500 - 100 = 400; COGS = 300 - 60 = 240; Net Profit = 160
    expect(pnl.netProfit).toBe(160);

    const bs = await svc.balanceSheet(biz.id, "2027-03-31");
    expect(bs.isBalanced).toBe(true);
    expect(bs.totalAssets).toBe(bs.totalLiabilities + bs.totalEquity);
  });

  it("enforces period locking, voucher reversals, and cross-tenant isolation", async () => {
    const repos = makeRepos();
    const svc = makeService(repos);
    const biz1 = await repos.businesses.create("u1", { name: "Biz One", type: "pharmacy", currency: "INR" });
    const biz2 = await repos.businesses.create("u2", { name: "Biz Two", type: "general", currency: "INR" });

    const accs1 = await svc.listAccounts(biz1.id);
    const cash1 = accs1.find((a) => a.systemRole === "cash_in_hand")!;
    const exp1 = accs1.find((a) => a.code === "5200")!;

    const je = await svc.createVoucher(biz1.id, "u1", {
      voucherType: "expense",
      voucherDate: "2026-12-10",
      narration: "Rent",
      lines: [
        { accountId: exp1.id, debit: 1000, credit: 0 },
        { accountId: cash1.id, debit: 0, credit: 1000 },
      ],
    });

    // Reverse entry
    const rev = await svc.reverseEntry(biz1.id, "u1", je.id, "Wrong amount");
    expect(rev.reversalOfId).toBe(je.id);
    const tb1 = await svc.trialBalance(biz1.id, "2026-04-01", "2027-03-31");
    expect(tb1.totalDebit).toBe(0);
    expect(tb1.totalCredit).toBe(0);
    expect(tb1.rows.every((r) => r.closingDebit === 0 && r.closingCredit === 0)).toBe(true);

    // Cross-tenant isolation: biz2 sees 0 entries
    expect(await svc.listJournalEntries(biz2.id)).toHaveLength(0);

    // Unauthorized user is blocked from posting
    await expect(
      svc.createVoucher(biz1.id, "u-unauth", {
        voucherType: "expense",
        voucherDate: "2026-12-10",
        lines: [
          { accountId: exp1.id, debit: 50, credit: 0 },
          { accountId: cash1.id, debit: 0, credit: 50 },
        ],
      })
    ).rejects.toThrow(/permission/i);

    // Period lock prevents posting
    const fy = indianFinancialYearForDate("2026-12-10");
    await svc.setPeriodLock(biz1.id, "u1", fy, { isLocked: true });
    await expect(
      svc.createVoucher(biz1.id, "u1", {
        voucherType: "expense",
        voucherDate: "2026-12-12",
        lines: [
          { accountId: exp1.id, debit: 100, credit: 0 },
          { accountId: cash1.id, debit: 0, credit: 100 },
        ],
      })
    ).rejects.toThrow(/locked/i);
  });

  it("supports bank statement CSV import, duplicate skipping, auto-matching & asset depreciation", async () => {
    const repos = makeRepos();
    const svc = makeService(repos);
    const biz = await repos.businesses.create("u1", { name: "Clinic", type: "pharmacy", currency: "INR" });
    const accs = await svc.listAccounts(biz.id);
    const bank = await svc.createBankAccount(biz.id, "u1", { bankName: "SBI", accountNumber: "1234567890" });
    const salesAcc = accs.find((a) => a.systemRole === "sales_revenue")!;

    await svc.createVoucher(biz.id, "u1", {
      voucherType: "receipt",
      voucherDate: "2026-12-15",
      lines: [
        { accountId: bank.accountId, debit: 2500, credit: 0 },
        { accountId: salesAcc.id, debit: 0, credit: 2500 },
      ],
    });

    const csv = `date,description,reference,withdrawal,deposit\n2026-12-15,NEFT Collection,REF99,0,2500\n2026-12-15,NEFT Collection,REF99,0,2500`;
    expect(parseBankStatementCsv(csv)).toHaveLength(2);
    const imported = await svc.importBankStatement(biz.id, "u1", bank.id, csv);
    expect(imported).toHaveLength(1); // duplicate hash skipped

    const matched = await svc.autoMatchBankStatement(biz.id, bank.id);
    expect(matched[0].status).toBe("matched");

    const asset = await svc.createFixedAsset(biz.id, "u1", {
      assetCode: "FA-01",
      name: "Refrigerator",
      category: "Cold Chain",
      assetAccountId: null,
      purchaseDate: "2026-04-01",
      capitalizationDate: "2026-04-01",
      purchaseCost: 50000,
      salvageValue: 5000,
      usefulLifeYears: 5,
      depreciationMethod: "slm",
      accumulatedDepreciation: 0,
      status: "active",
      disposalDate: null,
      disposalAmount: null,
    });
    expect(computeAnnualDepreciation(asset)).toBe(9000);
    const depJe = await svc.runAssetDepreciation(biz.id, "u1", asset.id, "2027-03-31");
    expect(depJe).not.toBeNull();
  });
});
