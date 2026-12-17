import { describe, expect, it } from "vitest";
import {
  buildDrugScheduleReport,
  buildExpiryReport,
  buildPurchaseDealsReport,
} from "./pharmacy-reports";
import type {
  Customer,
  Product,
  ProductBatch,
  PurchaseInvoice,
  SalesInvoice,
  SellableLot,
  Supplier,
} from "@/types/domain";

const baseProduct = (overrides: Partial<Product>): Product => ({
  id: "p-1",
  businessId: "b-1",
  name: "Dolo 650",
  description: null,
  sku: "MED-1",
  barcode: null,
  categoryId: null,
  brandId: null,
  unitId: null,
  unit: "tab",
  packUnit: "strip",
  packUnitId: null,
  unitsPerPack: 15,
  minSaleQty: 1,
  maxSaleQty: null,
  allowBaseSale: true,
  allowPackSale: true,
  allowPackPurchase: true,
  fixedPacking: true,
  attributes: {},
  gstRate: 5,
  hsn: "3004",
  purchasePrice: 20,
  salePrice: 30,
  mrp: 33,
  lowStockThreshold: 10,
  minStock: 0,
  maxStock: null,
  reorderLevel: 0,
  trackInventory: true,
  taxable: true,
  gstSupplyType: "taxable",
  reverseCharge: false,
  productStatus: "active",
  isActive: true,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  ...overrides,
});

describe("pharmacy-reports", () => {
  it("classifies expired, critical_30, warning_90, and safe batches sorted soonest first", () => {
    const products = [baseProduct({ id: "p-1", name: "Med A", purchasePrice: 10 })];
    const lots: SellableLot[] = [
      {
        productId: "p-1",
        variantId: null,
        batchId: "b-safe",
        batchNo: "SAFE",
        expiryDate: "2027-06-01",
        mrp: 33,
        purchasePrice: 10,
        quantity: 5,
        warehouseId: null,
        locationId: null,
      },
      {
        productId: "p-1",
        variantId: null,
        batchId: "b-exp",
        batchNo: "EXP",
        expiryDate: "2026-12-01",
        mrp: 33,
        purchasePrice: 10,
        quantity: 10,
        warehouseId: null,
        locationId: null,
      },
      {
        productId: "p-1",
        variantId: null,
        batchId: "b-30",
        batchNo: "SOON",
        expiryDate: "2026-12-25",
        mrp: 33,
        purchasePrice: 10,
        quantity: 4,
        warehouseId: null,
        locationId: null,
      },
    ];

    const rows = buildExpiryReport(lots, products, "2026-12-17");
    expect(rows.map((r) => r.batchNo)).toEqual(["EXP", "SOON", "SAFE"]);
    expect(rows[0]).toMatchObject({ bucket: "expired", stockValue: 100 });
    expect(rows[1]).toMatchObject({ bucket: "critical_30", daysLeft: 8 });
    expect(rows[2]).toMatchObject({ bucket: "safe" });
  });

  it("builds Drug Schedule H / H1 / X register from non-draft sales invoices", () => {
    const products = [
      baseProduct({
        id: "p-h1",
        name: "Azithral 500",
        attributes: { schedule: "H1", manufacturer: "Alembic" },
      }),
    ];
    const batches: ProductBatch[] = [
      {
        id: "batch-1",
        businessId: "b-1",
        productId: "p-h1",
        batchNo: "AZ-10",
        manufacturingDate: null,
        expiryDate: "2027-05-01",
        mrp: 120,
        purchasePrice: 90,
        supplierId: null,
        purchaseInvoiceId: null,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    const customers: Customer[] = [
      {
        id: "c-1",
        businessId: "b-1",
        name: "Rohan Verma",
        phone: null,
        email: null,
        gstin: null,
        gstRegistrationType: "consumer",
        address: null,
        city: null,
        state: null,
        placeOfSupplyState: null,
        pincode: null,
        country: "India",
        pan: null,
        customerType: "regular",
        notes: null,
        creditLimit: 0,
        openingBalance: 0,
        isActive: true,
        createdAt: "",
        updatedAt: "",
      },
    ];
    const invoices: SalesInvoice[] = [
      {
        id: "inv-1",
        businessId: "b-1",
        invoiceNo: "INV-1001",
        customerId: "c-1",
        invoiceDate: "2026-12-10",
        dueDate: null,
        status: "completed",
        subtotal: 120,
        discount: 0,
        taxTotal: 6,
        total: 126,
        paidAmount: 126,
        paymentMode: "cash",
        notes: null,
        items: [
          {
            productId: "p-h1",
            batchId: "batch-1",
            quantity: 1,
            unitPrice: 120,
            gstRate: 5,
            discount: 0,
            taxableAmount: 120,
            taxAmount: 6,
            amount: 126,
            saleUnit: "strip",
          },
        ],
        createdAt: "",
        updatedAt: "",
      },
    ];

    const rows = buildDrugScheduleReport(invoices, products, batches, customers, {
      schedule: "H1",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      invoiceNo: "INV-1001",
      customerName: "Rohan Verma",
      schedule: "H1",
      batchNo: "AZ-10",
    });
  });

  it("summarizes purchase deals and free-qty savings", () => {
    const products = [baseProduct({ id: "p-1", name: "Pan-D" })];
    const suppliers: Supplier[] = [
      {
        id: "s-1",
        businessId: "b-1",
        name: "MedPlus Distributors",
        phone: null,
        email: null,
        gstin: null,
        gstRegistrationType: "registered",
        address: null,
        city: null,
        state: null,
        placeOfSupplyState: null,
        pincode: null,
        country: "India",
        pan: null,
        notes: null,
        paymentTerms: null,
        openingBalance: 0,
        isActive: true,
        createdAt: "",
        updatedAt: "",
      },
    ];
    const invoices: PurchaseInvoice[] = [
      {
        id: "pi-1",
        businessId: "b-1",
        billNo: "PB-101",
        supplierId: "s-1",
        purchaseOrderId: null,
        invoiceDate: "2026-12-15",
        dueDate: null,
        status: "unpaid",
        subtotal: 1000,
        discount: 0,
        taxTotal: 50,
        total: 1050,
        paidAmount: 0,
        notes: null,
        items: [
          {
            productId: "p-1",
            quantity: 10,
            freeQuantity: 2,
            dealLabel: "10+2",
            unitPrice: 100,
            gstRate: 5,
            discount: 0,
            taxableAmount: 1000,
            taxAmount: 50,
            amount: 1050,
            saleUnit: "strip",
          },
        ],
        createdAt: "",
        updatedAt: "",
      },
    ];

    const rows = buildPurchaseDealsReport(invoices, products, suppliers, { dealsOnly: true });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      billNo: "PB-101",
      supplierName: "MedPlus Distributors",
      billedQty: 10,
      freeQty: 2,
      dealLabel: "10+2",
      freeSavings: 200,
    });
  });
});
