import { describe, expect, it } from "vitest";
import {
  buildCompositionReport,
  buildGstr1FullReport,
  buildGstr1JsonPayload,
  buildGstr3bFullReport,
  buildGstr9AnnualReport,
  parseGstr2bInput,
  reconcileGstr2b,
} from "./gstn-compliance";
import type { Customer, PurchaseInvoice, PurchaseReturn, SalesInvoice, SalesReturn, Supplier } from "@/types/domain";

const period = { from: "2026-12-01", to: "2026-12-31" };

const customers: Customer[] = [
  {
    id: "c-b2b",
    businessId: "b1",
    name: "Alpha Medicos",
    phone: null,
    email: null,
    gstin: "09AQQPD7193P1ZU",
    address: null,
    city: null,
    state: "Uttar Pradesh",
    pincode: null,
    country: "India",
    pan: null,
    customerType: "regular",
    gstRegistrationType: "registered",
    placeOfSupplyState: "Uttar Pradesh",
    creditLimit: null,
    notes: null,
    openingBalance: 0,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
  {
    id: "c-unreg",
    businessId: "b1",
    name: "Interstate Consumer",
    phone: null,
    email: null,
    gstin: null,
    address: null,
    city: null,
    state: "Maharashtra",
    pincode: null,
    country: "India",
    pan: null,
    customerType: "regular",
    gstRegistrationType: "unregistered",
    placeOfSupplyState: "Maharashtra",
    creditLimit: null,
    notes: null,
    openingBalance: 0,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
];

const suppliers: Supplier[] = [
  {
    id: "s1",
    businessId: "b1",
    name: "Apex Distributors",
    phone: null,
    email: null,
    gstin: "09AAACF1234A1Z5",
    address: null,
    city: null,
    state: "Uttar Pradesh",
    pincode: null,
    country: "India",
    pan: null,
    paymentTerms: null,
    gstRegistrationType: "registered",
    placeOfSupplyState: "Uttar Pradesh",
    notes: null,
    openingBalance: 0,
    isActive: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
  },
];

const salesInvoices: SalesInvoice[] = [
  {
    id: "si-1",
    businessId: "b1",
    invoiceNo: "INV-001",
    customerId: "c-b2b",
    invoiceDate: "2026-12-05",
    dueDate: null,
    status: "paid",
    subtotal: 1000,
    discount: 0,
    taxTotal: 50,
    total: 1050,
    paidAmount: 1050,
    paymentMode: "cash",
    notes: null,
    intraState: true,
    reverseCharge: false,
    gstDocumentType: "tax_invoice",
    placeOfSupplyState: "Uttar Pradesh",
    partyNameSnapshot: "Alpha Medicos",
    partyGstinSnapshot: "09AQQPD7193P1ZU",
    recipientClassificationSnapshot: "b2b_regular",
    items: [{ productId: "p1", quantity: 10, unitPrice: 100, gstRate: 5, discount: 0, taxableAmount: 1000, taxAmount: 50, amount: 1050, hsn: "30049099" }],
    createdAt: "2026-12-05T10:00:00Z",
    updatedAt: "2026-12-05T10:00:00Z",
  },
  {
    id: "si-2",
    businessId: "b1",
    invoiceNo: "INV-002",
    customerId: "c-unreg",
    invoiceDate: "2026-12-06",
    dueDate: null,
    status: "paid",
    subtotal: 120000,
    discount: 0,
    taxTotal: 6000,
    total: 126000,
    paidAmount: 126000,
    paymentMode: "bank",
    notes: null,
    intraState: false,
    reverseCharge: false,
    gstDocumentType: "tax_invoice",
    placeOfSupplyState: "Maharashtra",
    items: [{ productId: "p1", quantity: 100, unitPrice: 1200, gstRate: 5, discount: 0, taxableAmount: 120000, taxAmount: 6000, amount: 126000, hsn: "30049099" }],
    createdAt: "2026-12-06T10:00:00Z",
    updatedAt: "2026-12-06T10:00:00Z",
  },
];

const salesReturns: SalesReturn[] = [
  {
    id: "sr-1",
    businessId: "b1",
    salesInvoiceId: "si-1",
    customerId: "c-b2b",
    returnNo: "CN-001",
    returnDate: "2026-12-07",
    reason: "Damaged",
    total: 105,
    notes: null,
    items: [{ productId: "p1", variantId: null, quantity: 1, unitPrice: 105 }],
    createdAt: "2026-12-07T10:00:00Z",
  },
];

const purchaseInvoices: PurchaseInvoice[] = [
  {
    id: "pi-1",
    businessId: "b1",
    billNo: "PUR-101",
    supplierId: "s1",
    purchaseOrderId: null,
    invoiceDate: "2026-12-02",
    dueDate: null,
    status: "completed",
    subtotal: 1000,
    discount: 0,
    taxTotal: 50,
    total: 1050,
    paidAmount: 1050,
    notes: null,
    intraState: true,
    reverseCharge: false,
    itcEligible: true,
    supplierGstin: "09AAACF1234A1Z5",
    items: [{ productId: "p1", quantity: 10, unitPrice: 100, gstRate: 5, discount: 0, taxableAmount: 1000, taxAmount: 50, amount: 1050, hsn: "30049099" }],
    createdAt: "2026-12-02T10:00:00Z",
    updatedAt: "2026-12-02T10:00:00Z",
  },
];

const purchaseReturns: PurchaseReturn[] = [];

describe("GSTN Compliance Engine", () => {
  it("builds GSTR-1 official tables, B2B/B2C HSN split, CDNR, Docs & JSON for Regular business", () => {
    const gstr1 = buildGstr1FullReport(
      { gstRegistrationType: "regular", state: "Uttar Pradesh", gstin: "09ABCDE1234F1Z5" },
      period,
      salesInvoices,
      salesReturns,
      customers
    );
    expect(gstr1.applicable).toBe(true);
    expect(gstr1.filingStatus).toBe("DRAFT_NOT_FILED");
    expect(gstr1.b2b).toHaveLength(1);
    expect(gstr1.b2b[0].table).toBe("4A");
    expect(gstr1.b2cl).toHaveLength(1);
    expect(gstr1.b2cl[0].table).toBe("5");
    expect(gstr1.cdn).toHaveLength(1);
    expect(gstr1.cdn[0].noteKind).toBe("CDNR");
    expect(gstr1.hsnB2b).toHaveLength(1);
    expect(gstr1.hsnB2c).toHaveLength(1);
    expect(gstr1.docs.length).toBeGreaterThanOrEqual(2);

    const json = JSON.parse(buildGstr1JsonPayload("09ABCDE1234F1Z5", "122026", gstr1));
    expect(json.b2b).toHaveLength(1);
    expect(json.b2cl).toHaveLength(1);
    expect(json.hsn.hsn_b2b).toHaveLength(1);
    expect(json.hsn.hsn_b2c).toHaveLength(1);
  });

  it("builds GSTR-3B sections 3.1, 3.2, 4, 5, 6.1 separating liability from paid", () => {
    const gstr1 = buildGstr1FullReport(
      { gstRegistrationType: "regular", state: "Uttar Pradesh", gstin: "09ABCDE1234F1Z5" },
      period,
      salesInvoices,
      salesReturns,
      customers
    );
    const gstr3b = buildGstr3bFullReport(
      { gstRegistrationType: "regular", state: "Uttar Pradesh" },
      period,
      gstr1,
      purchaseInvoices,
      purchaseReturns
    );
    expect(gstr3b.applicable).toBe(true);
    expect(gstr3b.section32).toHaveLength(1);
    expect(gstr3b.section32[0].placeOfSupply).toBe("Maharashtra");
    expect(gstr3b.section61.calculatedOutputTax.total).toBe(6050);
    expect(gstr3b.section61.eligibleItc.total).toBe(50);
    expect(gstr3b.section61.netTaxPayableEstimate).toBe(6000);
    expect(gstr3b.section61.actualTaxPaidRecorded).toBe(0);
  });

  it("blocks Regular GSTR-1/3B for Composition & Unregistered and calculates CMP-08", () => {
    const g1Comp = buildGstr1FullReport(
      { gstRegistrationType: "composition", state: "Uttar Pradesh", gstin: "09ABCDE1234F1Z5" },
      period,
      salesInvoices,
      salesReturns,
      customers
    );
    expect(g1Comp.applicable).toBe(false);

    const g1Unreg = buildGstr1FullReport(
      { gstRegistrationType: "unregistered", state: "Uttar Pradesh", gstin: null },
      period,
      salesInvoices,
      salesReturns,
      customers
    );
    expect(g1Unreg.applicable).toBe(false);

    const compBills: SalesInvoice[] = [
      { ...salesInvoices[0], taxTotal: 0, total: 1000, gstDocumentType: "bill_of_supply" },
    ];
    const cmp = buildCompositionReport(
      { gstRegistrationType: "composition" },
      period,
      compBills,
      purchaseInvoices,
      1
    );
    expect(cmp.applicable).toBe(true);
    expect(cmp.outwardTurnover).toBe(1000);
    expect(cmp.compositionTaxPayable).toBe(10);
    expect(cmp.purchaseTaxWithoutItc).toBe(50);
  });

  it("parses GSTR-2B JSON/CSV and reconciles matches, mismatches, missing & IMS statuses", () => {
    const portalJson = JSON.stringify({
      data: {
        docdata: {
          b2b: [
            {
              ctin: "09AAACF1234A1Z5",
              trdnm: "Apex Distributors",
              inv: [
                { inum: "PUR-101", dt: "2026-12-02", val: 1050, items: [{ txval: 1000, cgst: 25, sgst: 25, igst: 0 }] },
                { inum: "PUR-999", dt: "2026-12-09", val: 210, items: [{ txval: 200, cgst: 5, sgst: 5, igst: 0 }] },
              ],
            },
          ],
        },
      },
    });
    const parsed = parseGstr2bInput(portalJson);
    expect(parsed).toHaveLength(2);

    const recon = reconcileGstr2b(period, purchaseInvoices, suppliers, parsed);
    expect(recon.matched).toBe(1);
    expect(recon.missingInBooks).toBe(1);
    expect(recon.missingInPortal).toBe(0);
    expect(recon.items.find((i) => i.category === "matched")?.imsStatus).toBe("accepted");
  });

  it("builds Annual GSTR-9 / 9C summary with applicability notices", () => {
    const g9 = buildGstr9AnnualReport(
      { gstRegistrationType: "regular", state: "Uttar Pradesh", gstin: "09ABCDE1234F1Z5" },
      "2026-27",
      period,
      salesInvoices,
      salesReturns,
      purchaseInvoices,
      purchaseReturns,
      customers
    );
    expect(g9.applicable).toBe(true);
    expect(g9.table4OutwardTaxable.taxable).toBe(121000);
    expect(g9.gstr9OptionalNotice).toContain("≤ ₹2 Cr");
    expect(g9.gstr9cApplicableNotice).toContain("≤ ₹5 Cr");
  });
});
