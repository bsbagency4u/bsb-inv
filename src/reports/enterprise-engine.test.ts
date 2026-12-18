import { describe, expect, it } from "vitest";
import { runCustomReport, runEnterpriseReport } from "./enterprise-engine";
import { ENTERPRISE_REPORT_DEFINITIONS } from "./enterprise-registry";
import { reportToCsv, reportToExcelXml } from "./export";
import type { EnterpriseDataset } from "./enterprise-helpers";
import type { EnterpriseReportQuery } from "./enterprise-types";

function baseQuery(reportKey: string, extra: Partial<EnterpriseReportQuery> = {}): EnterpriseReportQuery {
  return {
    reportKey,
    from: "2026-12-01",
    to: "2026-12-31",
    page: 1,
    pageSize: 50,
    ...extra,
  };
}

function makeDataset(): EnterpriseDataset {
  const bId = "biz-1";
  return {
    customers: [
      {
        id: "cust-reg",
        businessId: bId,
        name: "MedPlus Distributors",
        phone: "9876543210",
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
        openingBalance: 100,
        isActive: true,
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
      {
        id: "cust-comp",
        businessId: bId,
        name: "City Pharmacy Comp",
        phone: "9111122222",
        email: null,
        gstin: "09ABCDE1234F1Z5",
        address: null,
        city: null,
        state: "Uttar Pradesh",
        pincode: null,
        country: "India",
        pan: null,
        customerType: "regular",
        gstRegistrationType: "composition",
        placeOfSupplyState: "Uttar Pradesh",
        creditLimit: null,
        notes: null,
        openingBalance: 0,
        isActive: true,
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ],
    suppliers: [
      {
        id: "sup-1",
        businessId: bId,
        name: "Apex Pharma Agency",
        phone: "9000011111",
        email: null,
        gstin: "09AAACF1234A1Z5",
        address: null,
        city: null,
        state: "Uttar Pradesh",
        pincode: null,
        country: "India",
        pan: null,
        paymentTerms: "30 days",
        gstRegistrationType: "registered",
        placeOfSupplyState: "Uttar Pradesh",
        notes: null,
        openingBalance: 0,
        isActive: true,
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ],
    products: [
      {
        id: "prod-1",
        businessId: bId,
        sku: "AUG625",
        barcode: "8901234567890",
        name: "Augmentin 625 Duo",
        description: null,
        categoryId: "cat-1",
        brandId: "brand-1",
        unitId: null,
        unit: "pcs",
        packUnit: "strip",
        packUnitId: null,
        unitsPerPack: 10,
        minSaleQty: 1,
        maxSaleQty: null,
        allowBaseSale: true,
        allowPackSale: true,
        allowPackPurchase: true,
        fixedPacking: false,
        hsn: "30049099",
        gstRate: 5,
        salePrice: 22,
        purchasePrice: 10,
        mrp: 25,
        lowStockThreshold: 10,
        minStock: 0,
        maxStock: null,
        reorderLevel: 10,
        trackInventory: true,
        taxable: true,
        gstSupplyType: "taxable",
        reverseCharge: false,
        productStatus: "active",
        attributes: { rackLocation: "A-12", salt: "Amoxycillin + Clavulanic Acid" },
        isActive: true,
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ],
    batches: [
      {
        id: "batch-1",
        businessId: bId,
        productId: "prod-1",
        batchNo: "B101",
        manufacturingDate: null,
        expiryDate: "2027-06-30",
        purchasePrice: 8,
        mrp: 25,
        supplierId: "sup-1",
        purchaseInvoiceId: "pinv-1",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ],
    categories: [{ id: "cat-1", businessId: bId, name: "Antibiotics", description: null, parentId: null, isActive: true, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" }],
    brands: [{ id: "brand-1", businessId: bId, name: "GSK Pharma", description: null, logoUrl: null, isActive: true, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" }],
    warehouses: [{ id: "wh-1", businessId: bId, name: "Main Store", code: "MAIN", address: null, isDefault: true, isActive: true, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" } as unknown as EnterpriseDataset["warehouses"][number]],
    locations: [{ id: "loc-1", businessId: bId, warehouseId: "wh-1", name: "Rack A1", code: "A1", isActive: true, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" } as unknown as EnterpriseDataset["locations"][number]],
    movements: [
      { id: "m1", businessId: bId, productId: "prod-1", variantId: null, batchId: "batch-1", warehouseId: "wh-1", locationId: "loc-1", toWarehouseId: null, toLocationId: null, movementType: "PURCHASE", change: 100, reason: "Purchase", referenceType: "purchase_invoice", referenceId: "pinv-1", notes: null, createdAt: "2026-12-02T10:00:00Z" },
      { id: "m2", businessId: bId, productId: "prod-1", variantId: null, batchId: "batch-1", warehouseId: "wh-1", locationId: "loc-1", toWarehouseId: null, toLocationId: null, movementType: "PURCHASE_RETURN", change: -10, reason: "Return", referenceType: "purchase_return", referenceId: "pret-1", notes: null, createdAt: "2026-12-03T10:00:00Z" },
      { id: "m3", businessId: bId, productId: "prod-1", variantId: null, batchId: "batch-1", warehouseId: "wh-1", locationId: "loc-1", toWarehouseId: null, toLocationId: null, movementType: "SALE", change: -20, reason: "Sale", referenceType: "sales_invoice", referenceId: "sinv-1", notes: null, createdAt: "2026-12-04T10:00:00Z" },
      { id: "m4", businessId: bId, productId: "prod-1", variantId: null, batchId: "batch-1", warehouseId: "wh-1", locationId: "loc-1", toWarehouseId: null, toLocationId: null, movementType: "SALE_RETURN", change: 2, reason: "Sales Return", referenceType: "sales_return", referenceId: "sret-1", notes: null, createdAt: "2026-12-05T10:00:00Z" },
    ],
    salesInvoices: [
      {
        id: "sinv-1",
        businessId: bId,
        invoiceNo: "INV-001",
        customerId: "cust-reg",
        invoiceDate: "2026-12-04",
        dueDate: "2026-12-18",
        status: "paid",
        subtotal: 400,
        discount: 0,
        taxTotal: 20,
        total: 420,
        paidAmount: 420,
        paymentMode: "cash",
        notes: "Doctor: Dr. Verma",
        intraState: true,
        recipientClassificationSnapshot: "b2b_regular",
        partyNameSnapshot: "MedPlus Distributors",
        partyGstinSnapshot: "09AQQPD7193P1ZU",
        createdBy: "user-1",
        items: [{ productId: "prod-1", batchId: "batch-1", quantity: 20, unitPrice: 20, gstRate: 5, discount: 0, taxableAmount: 400, taxAmount: 20, amount: 420, hsn: "30049099" }],
        createdAt: "2026-12-04T10:00:00Z",
        updatedAt: "2026-12-04T10:00:00Z",
      },
      {
        id: "sinv-2",
        businessId: bId,
        invoiceNo: "INV-002",
        customerId: "cust-comp",
        invoiceDate: "2026-12-06",
        dueDate: "2026-12-20",
        status: "partial",
        subtotal: 200,
        discount: 0,
        taxTotal: 10,
        total: 210,
        paidAmount: 100,
        paymentMode: "upi",
        notes: null,
        intraState: true,
        recipientClassificationSnapshot: "b2b_composition",
        partyNameSnapshot: "City Pharmacy Comp",
        partyGstinSnapshot: "09ABCDE1234F1Z5",
        createdBy: "user-1",
        items: [{ productId: "prod-1", batchId: "batch-1", quantity: 10, unitPrice: 20, gstRate: 5, discount: 0, taxableAmount: 200, taxAmount: 10, amount: 210, hsn: "30049099" }],
        createdAt: "2026-12-06T10:00:00Z",
        updatedAt: "2026-12-06T10:00:00Z",
      },
      {
        id: "sinv-3",
        businessId: bId,
        invoiceNo: "INV-003",
        customerId: null,
        invoiceDate: "2026-12-07",
        dueDate: null,
        status: "paid",
        subtotal: 100,
        discount: 0,
        taxTotal: 5,
        total: 105,
        paidAmount: 105,
        paymentMode: "cash",
        notes: "Walk-in: Ramesh Kumar",
        intraState: true,
        partyNameSnapshot: "Ramesh Kumar",
        partyPhoneSnapshot: "9988776655",
        recipientClassificationSnapshot: "b2c_walkin_named",
        createdBy: "user-2",
        items: [{ productId: "prod-1", batchId: "batch-1", quantity: 5, unitPrice: 20, gstRate: 5, discount: 0, taxableAmount: 100, taxAmount: 5, amount: 105, hsn: "30049099" }],
        createdAt: "2026-12-07T10:00:00Z",
        updatedAt: "2026-12-07T10:00:00Z",
      },
      {
        id: "sinv-4",
        businessId: bId,
        invoiceNo: "INV-004",
        customerId: null,
        invoiceDate: "2026-12-08",
        dueDate: null,
        status: "paid",
        subtotal: 50,
        discount: 0,
        taxTotal: 2.5,
        total: 52.5,
        paidAmount: 52.5,
        paymentMode: "cash",
        notes: null,
        intraState: true,
        recipientClassificationSnapshot: "b2c_walkin_anonymous",
        createdBy: "user-2",
        items: [{ productId: "prod-1", batchId: "batch-1", quantity: 2.5, unitPrice: 20, gstRate: 5, discount: 0, taxableAmount: 50, taxAmount: 2.5, amount: 52.5, hsn: "30049099" }],
        createdAt: "2026-12-08T10:00:00Z",
        updatedAt: "2026-12-08T10:00:00Z",
      },
    ],
    salesReturns: [
      {
        id: "sret-1",
        businessId: bId,
        salesInvoiceId: "sinv-1",
        customerId: "cust-reg",
        returnNo: "SR-001",
        returnDate: "2026-12-05",
        reason: "Excess",
        total: 42,
        notes: null,
        items: [{ productId: "prod-1", variantId: null, quantity: 2, unitPrice: 21 }],
        createdAt: "2026-12-05T10:00:00Z",
      },
    ],
    purchaseInvoices: [
      {
        id: "pinv-1",
        businessId: bId,
        billNo: "PUR-001",
        supplierId: "sup-1",
        purchaseOrderId: null,
        invoiceDate: "2026-12-02",
        dueDate: null,
        status: "completed",
        subtotal: 80,
        discount: 0,
        taxTotal: 4,
        total: 84,
        paidAmount: 84,
        notes: null,
        intraState: true,
        itcEligible: true,
        supplierGstin: "09AAACF1234A1Z5",
        gstRegistrationSnapshot: "regular",
        items: [
          {
            productId: "prod-1",
            batchId: "batch-1",
            quantity: 8,
            purchaseScheme: "deal",
            freeQuantity: 2,
            totalReceivedQuantity: 10,
            effectiveLandingRate: 8,
            dealLabel: "10+2",
            unitPrice: 10,
            gstRate: 5,
            discount: 0,
            taxableAmount: 80,
            taxAmount: 4,
            amount: 84,
          },
        ],
        createdAt: "2026-12-02T10:00:00Z",
        updatedAt: "2026-12-02T10:00:00Z",
      },
      {
        id: "pinv-2",
        businessId: bId,
        billNo: "PUR-002",
        supplierId: "sup-1",
        purchaseOrderId: null,
        invoiceDate: "2026-12-03",
        dueDate: null,
        status: "completed",
        subtotal: 100,
        discount: 0,
        taxTotal: 5,
        total: 105,
        paidAmount: 0,
        notes: null,
        intraState: true,
        itcEligible: true,
        supplierGstin: "09AAACF1234A1Z5",
        gstRegistrationSnapshot: "regular",
        items: [
          {
            productId: "prod-1",
            batchId: "batch-1",
            quantity: 10,
            purchaseScheme: "free_qty",
            freeQuantity: 2,
            totalReceivedQuantity: 12,
            effectiveLandingRate: 8.33,
            unitPrice: 10,
            gstRate: 5,
            discount: 0,
            taxableAmount: 100,
            taxAmount: 5,
            amount: 105,
          },
        ],
        createdAt: "2026-12-03T10:00:00Z",
        updatedAt: "2026-12-03T10:00:00Z",
      },
    ],
    purchaseOrders: [],
    purchaseReturns: [
      {
        id: "pret-1",
        businessId: bId,
        purchaseInvoiceId: "pinv-1",
        supplierId: "sup-1",
        returnNo: "PR-001",
        returnDate: "2026-12-03",
        reason: "Damaged",
        total: 80,
        notes: null,
        items: [{ productId: "prod-1", variantId: null, batchId: "batch-1", quantity: 8, freeQuantity: 2, unitCost: 10 }],
        createdAt: "2026-12-03T10:00:00Z",
      },
    ],
    payments: [
      { id: "pay-1", businessId: bId, documentNo: "REC-01", direction: "in", partyType: "customer", partyId: "cust-reg", salesInvoiceId: "sinv-1", purchaseInvoiceId: null, amount: 420, mode: "cash", reference: null, paymentDate: "2026-12-04", notes: null, status: "posted", createdBy: "user-1", createdAt: "2026-12-04T10:00:00Z" },
      { id: "pay-2", businessId: bId, documentNo: "REC-02", direction: "in", partyType: "customer", partyId: "cust-comp", salesInvoiceId: "sinv-2", purchaseInvoiceId: null, amount: 100, mode: "upi", reference: "UTR123", paymentDate: "2026-12-06", notes: null, status: "posted", createdBy: "user-1", createdAt: "2026-12-06T10:00:00Z" },
      { id: "pay-3", businessId: bId, documentNo: "PAY-01", direction: "out", partyType: "supplier", partyId: "sup-1", salesInvoiceId: null, purchaseInvoiceId: "pinv-1", amount: 84, mode: "bank", reference: "NEFT1", paymentDate: "2026-12-02", notes: null, status: "posted", createdBy: "user-1", createdAt: "2026-12-02T10:00:00Z" },
    ],
    cashiers: [
      { userId: "user-1", name: "Admin User" },
      { userId: "user-2", name: "Cashier Two" },
    ],
  };
}

describe("Enterprise Reports Engine", () => {
  it("reconciles item register stock 100 - 10 - 20 + 2 = 72 PCS", () => {
    const res = runEnterpriseReport(makeDataset(), baseQuery("item-register"));
    expect(res.rows).toHaveLength(1);
    const row = res.rows[0];
    expect(row.purchaseQty).toBe(100);
    expect(row.purchaseReturnQty).toBe(10);
    expect(row.saleQty).toBe(20);
    expect(row.salesReturnQty).toBe(2);
    expect(row.closingQty).toBe(72);
  });

  it("classifies B2B, B2C, named walk-in and anonymous walk-in independently of cash/credit", () => {
    const ds = makeDataset();
    const b2b = runEnterpriseReport(ds, baseQuery("sales-register", { b2bB2c: "b2b" }));
    expect(b2b.rows.map((r) => r.invoiceNo).sort()).toEqual(["INV-001", "INV-002"]);

    const namedWalkin = runEnterpriseReport(ds, baseQuery("sales-register", { b2bB2c: "walkin_named" }));
    expect(namedWalkin.rows).toHaveLength(1);
    expect(namedWalkin.rows[0].customerName).toBe("Ramesh Kumar");
    expect(namedWalkin.rows[0].b2bClass).toBe("B2C");

    const anonWalkin = runEnterpriseReport(ds, baseQuery("sales-register", { b2bB2c: "walkin_anon" }));
    expect(anonWalkin.rows).toHaveLength(1);
    expect(anonWalkin.rows[0].invoiceNo).toBe("INV-004");
  });

  it("separates MARG Deal Qty vs Manual Free Qty in Purchase Register", () => {
    const res = runEnterpriseReport(makeDataset(), baseQuery("purchase-register"));
    const pur1 = res.rows.find((r) => r.billNo === "PUR-001")!;
    const pur2 = res.rows.find((r) => r.billNo === "PUR-002")!;
    expect(pur1.billedQty).toBe(8);
    expect(pur1.dealQty).toBe(2);
    expect(pur1.manualFreeQty).toBe(0);
    expect(pur1.totalReceivedQty).toBe(10);

    expect(pur2.billedQty).toBe(10);
    expect(pur2.dealQty).toBe(0);
    expect(pur2.manualFreeQty).toBe(2);
    expect(pur2.totalReceivedQty).toBe(12);
  });

  it("tracks paid and free quantities separately in Purchase Return Register", () => {
    const res = runEnterpriseReport(makeDataset(), baseQuery("purchase-return-register"));
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].paidQty).toBe(8);
    expect(res.rows[0].freeQty).toBe(2);
    expect(res.rows[0].originalBillNo).toBe("PUR-001");
  });

  it("computes Bill-wise Gross, Returns and Net Sales", () => {
    const res = runEnterpriseReport(makeDataset(), baseQuery("bill-wise-sales-statement"));
    const inv1 = res.rows.find((r) => r.invoiceNo === "INV-001")!;
    expect(inv1.grossSales).toBe(420);
    expect(inv1.salesReturns).toBe(42);
    expect(inv1.netSales).toBe(378);
  });

  it("runs every registered report definition without throwing and supports CSV/Excel export", () => {
    const ds = makeDataset();
    for (const def of ENTERPRISE_REPORT_DEFINITIONS) {
      const res = runEnterpriseReport(ds, baseQuery(def.key));
      expect(res.reportKey).toBe(def.key);
      const csv = reportToCsv(res);
      expect(csv.length).toBeGreaterThan(0);
      const xls = reportToExcelXml(res.title, res.columns, res.rows, res.totals);
      expect(xls).toContain("<Workbook");
    }
  });

  it("runs Custom Report Builder safely", () => {
    const res = runCustomReport(makeDataset(), {
      id: "c1",
      name: "Custom Sales",
      source: "sales",
      dimensions: ["date", "partyName", "b2bClass"],
      metrics: ["totalAmount"],
      visibleColumns: ["date", "partyName", "b2bClass", "totalAmount"],
      from: "2026-12-01",
      to: "2026-12-31",
      createdAt: "2026-12-18T00:00:00Z",
    });
    expect(res.rows).toHaveLength(4);
    expect(res.totals.totalAmount).toBe(787.5);
  });
});
