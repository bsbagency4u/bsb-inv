import { getEnterpriseReportDefinition } from "./enterprise-registry";
import {
  computeColumnTotals,
  inDateRange,
  isPurchaseIncluded,
  isSalesIncluded,
  matchesSalesPartyFilters,
  paginateResult,
  resolveSalesPartyInfo,
  round2,
  sortRows,
  type EnterpriseDataset,
} from "./enterprise-helpers";
import type {
  CustomReportConfig,
  EnterpriseReportQuery,
  EnterpriseReportResult,
  EnterpriseReportRow,
  ReportColumn,
  ReportSummaryItem,
} from "./enterprise-types";

function buildMaps(ds: EnterpriseDataset) {
  const customerMap = new Map(ds.customers.map((c) => [c.id, c]));
  const supplierMap = new Map(ds.suppliers.map((s) => [s.id, s]));
  const productMap = new Map(ds.products.map((p) => [p.id, p]));
  const batchMap = new Map(ds.batches.map((b) => [b.id, b]));
  const categoryMap = new Map(ds.categories.map((c) => [c.id, c]));
  const brandMap = new Map(ds.brands.map((b) => [b.id, b]));
  const warehouseMap = new Map(ds.warehouses.map((w) => [w.id, w]));
  const locationMap = new Map(ds.locations.map((l) => [l.id, l]));
  const cashierMap = new Map((ds.cashiers ?? []).map((u) => [u.userId, u.name]));
  return {
    customerMap,
    supplierMap,
    productMap,
    batchMap,
    categoryMap,
    brandMap,
    warehouseMap,
    locationMap,
    cashierMap,
  };
}

function getStockBalanceByProduct(ds: EnterpriseDataset): Map<string, number> {
  const map = new Map<string, number>();
  for (const m of ds.movements) {
    map.set(m.productId, (map.get(m.productId) ?? 0) + m.change);
  }
  return map;
}

export function runEnterpriseReport(
  ds: EnterpriseDataset,
  query: EnterpriseReportQuery
): EnterpriseReportResult {
  const def = getEnterpriseReportDefinition(query.reportKey);
  if (!def) {
    throw new Error(`Unknown enterprise report: ${query.reportKey}`);
  }

  const maps = buildMaps(ds);
  const rows: EnterpriseReportRow[] = [];
  let summary: ReportSummaryItem[] = [];

  switch (query.reportKey) {
    // ── 1. SALES REGISTER ────────────────────────────────────────────────────
    case "sales-register": {
      const filtered = ds.salesInvoices.filter((inv) => {
        if (!isSalesIncluded(inv, query)) return false;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        return matchesSalesPartyFilters(inv, party, query);
      });

      if (query.viewMode === "date") {
        const byDate = new Map<string, EnterpriseReportRow>();
        for (const inv of filtered) {
          const d = inv.invoiceDate.slice(0, 10);
          const cur = byDate.get(d) ?? {
            invoiceDate: d,
            invoiceNo: "—",
            customerName: "All Parties",
            gstin: "",
            registrationType: "All",
            b2bClass: "Mixed",
            taxableAmount: 0,
            gstAmount: 0,
            discount: 0,
            total: 0,
            paidAmount: 0,
            balance: 0,
            paymentMode: "Mixed",
            status: "summary",
          };
          const taxable = round2(inv.subtotal - inv.discount);
          cur.taxableAmount = round2(Number(cur.taxableAmount) + taxable);
          cur.gstAmount = round2(Number(cur.gstAmount) + inv.taxTotal);
          cur.discount = round2(Number(cur.discount) + inv.discount);
          cur.total = round2(Number(cur.total) + inv.total);
          cur.paidAmount = round2(Number(cur.paidAmount) + inv.paidAmount);
          cur.balance = round2(Number(cur.balance) + Math.max(0, inv.total - inv.paidAmount));
          byDate.set(d, cur);
        }
        rows.push(...byDate.values());
      } else if (query.viewMode === "party") {
        const byParty = new Map<string, EnterpriseReportRow>();
        for (const inv of filtered) {
          const party = resolveSalesPartyInfo(inv, maps.customerMap);
          const cur = byParty.get(party.partyKey) ?? {
            invoiceDate: inv.invoiceDate.slice(0, 10),
            invoiceNo: "1 bill",
            customerName: party.name,
            partyPhone: party.phone,
            gstin: party.gstin,
            registrationType: party.registrationType,
            b2bClass: party.b2bLabel,
            placeOfSupply: party.placeOfSupply,
            taxableAmount: 0,
            gstAmount: 0,
            discount: 0,
            total: 0,
            paidAmount: 0,
            balance: 0,
            paymentMode: inv.paymentMode ?? "—",
            status: "summary",
            _bills: 0,
          };
          const bills = Number(cur._bills ?? 0) + 1;
          cur._bills = bills;
          cur.invoiceNo = `${bills} bills`;
          cur.taxableAmount = round2(Number(cur.taxableAmount) + Math.max(0, inv.subtotal - inv.discount));
          cur.gstAmount = round2(Number(cur.gstAmount) + inv.taxTotal);
          cur.discount = round2(Number(cur.discount) + inv.discount);
          cur.total = round2(Number(cur.total) + inv.total);
          cur.paidAmount = round2(Number(cur.paidAmount) + inv.paidAmount);
          cur.balance = round2(Number(cur.balance) + Math.max(0, inv.total - inv.paidAmount));
          byParty.set(party.partyKey, cur);
        }
        rows.push(...byParty.values());
      } else {
        for (const inv of filtered) {
          const party = resolveSalesPartyInfo(inv, maps.customerMap);
          const taxable = round2(Math.max(0, inv.subtotal - inv.discount));
          const balance = round2(Math.max(0, inv.total - inv.paidAmount));
          rows.push({
            invoiceDate: inv.invoiceDate,
            invoiceNo: inv.invoiceNo,
            customerName: party.name,
            partyPhone: party.phone,
            gstin: party.gstin || "—",
            registrationType: party.registrationType,
            b2bClass: party.b2bLabel,
            placeOfSupply: party.placeOfSupply || "—",
            taxableAmount: taxable,
            gstAmount: round2(inv.taxTotal),
            discount: round2(inv.discount),
            total: round2(inv.total),
            paidAmount: round2(inv.paidAmount),
            balance,
            paymentMode: inv.paymentMode ?? "credit",
            cashierName: inv.createdBy ? (maps.cashierMap.get(inv.createdBy) ?? inv.createdBy.slice(0, 8)) : "—",
            status: inv.status,
            _href: `/sales/invoices/${inv.id}`,
          });
        }
      }

      const active = filtered.filter((i) => i.status !== "cancelled");
      summary = [
        { key: "bills", label: "Invoices", value: active.length, format: "number" },
        { key: "total", label: "Total Sales", value: round2(active.reduce((s, i) => s + i.total, 0)), format: "currency" },
        { key: "tax", label: "Total GST", value: round2(active.reduce((s, i) => s + i.taxTotal, 0)), format: "currency" },
        { key: "balance", label: "Outstanding", value: round2(active.reduce((s, i) => s + Math.max(0, i.total - i.paidAmount), 0)), format: "currency" },
      ];
      break;
    }

    // ── 2. BILL-WISE SALES STATEMENT ─────────────────────────────────────────
    case "bill-wise-sales-statement": {
      const returnsByInv = new Map<string, number>();
      for (const ret of ds.salesReturns) {
        if (ret.salesInvoiceId) {
          returnsByInv.set(ret.salesInvoiceId, (returnsByInv.get(ret.salesInvoiceId) ?? 0) + ret.total);
        }
      }
      const filtered = ds.salesInvoices.filter((inv) => {
        if (!isSalesIncluded(inv, query)) return false;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        return matchesSalesPartyFilters(inv, party, query);
      });
      for (const inv of filtered) {
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        const retAmt = round2(returnsByInv.get(inv.id) ?? 0);
        const gross = round2(inv.total);
        const net = round2(gross - retAmt);
        const balance = round2(Math.max(0, net - inv.paidAmount));
        rows.push({
          invoiceNo: inv.invoiceNo,
          invoiceDate: inv.invoiceDate,
          customerName: party.name,
          b2bClass: party.b2bLabel,
          grossSales: gross,
          salesReturns: retAmt,
          netSales: net,
          paidAmount: round2(inv.paidAmount),
          balance,
          status: inv.status,
          _href: `/sales/invoices/${inv.id}`,
        });
      }
      const grossSum = round2(rows.reduce((s, r) => s + Number(r.grossSales), 0));
      const retSum = round2(rows.reduce((s, r) => s + Number(r.salesReturns), 0));
      summary = [
        { key: "gross", label: "Gross Sales", value: grossSum, format: "currency" },
        { key: "returns", label: "Sales Returns", value: retSum, format: "currency" },
        { key: "net", label: "Net Sales", value: round2(grossSum - retSum), format: "currency" },
      ];
      break;
    }

    // ── 3. PARTY-WISE SALES & WALK-IN ────────────────────────────────────────
    case "party-wise-sales": {
      const returnsByInv = new Map<string, number>();
      for (const ret of ds.salesReturns) {
        if (ret.salesInvoiceId) {
          returnsByInv.set(ret.salesInvoiceId, (returnsByInv.get(ret.salesInvoiceId) ?? 0) + ret.total);
        }
      }
      const grouped = new Map<string, EnterpriseReportRow>();
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        if (!matchesSalesPartyFilters(inv, party, query)) continue;

        const retAmt = returnsByInv.get(inv.id) ?? 0;
        const cur = grouped.get(party.partyKey) ?? {
          partyName: party.name,
          phone: party.phone || "—",
          gstin: party.gstin || "—",
          registrationType: party.registrationType,
          recipientGroup: party.classification,
          billCount: 0,
          grossSales: 0,
          returns: 0,
          netSales: 0,
          taxAmount: 0,
          received: 0,
          outstanding: 0,
        };
        cur.billCount = Number(cur.billCount) + 1;
        cur.grossSales = round2(Number(cur.grossSales) + inv.total);
        cur.returns = round2(Number(cur.returns) + retAmt);
        cur.netSales = round2(Number(cur.grossSales) - Number(cur.returns));
        cur.taxAmount = round2(Number(cur.taxAmount) + inv.taxTotal);
        cur.received = round2(Number(cur.received) + inv.paidAmount);
        cur.outstanding = round2(Math.max(0, Number(cur.netSales) - Number(cur.received)));
        grouped.set(party.partyKey, cur);
      }
      rows.push(...grouped.values());
      summary = [
        { key: "parties", label: "Parties", value: rows.length, format: "number" },
        { key: "net", label: "Net Sales", value: round2(rows.reduce((s, r) => s + Number(r.netSales), 0)), format: "currency" },
        { key: "outstanding", label: "Outstanding", value: round2(rows.reduce((s, r) => s + Number(r.outstanding), 0)), format: "currency" },
      ];
      break;
    }

    // ── 4. CUSTOMER-WISE SALES SUMMARY ───────────────────────────────────────
    case "customer-wise-sales-summary": {
      const returnsByInv = new Map<string, number>();
      for (const ret of ds.salesReturns) {
        if (ret.salesInvoiceId) {
          returnsByInv.set(ret.salesInvoiceId, (returnsByInv.get(ret.salesInvoiceId) ?? 0) + ret.total);
        }
      }
      const grouped = new Map<string, EnterpriseReportRow>();
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        if (!matchesSalesPartyFilters(inv, party, query)) continue;
        const itemsQty = inv.items.reduce((s, it) => s + it.quantity, 0);
        const retAmt = returnsByInv.get(inv.id) ?? 0;

        const cur = grouped.get(party.partyKey) ?? {
          customerName: party.name,
          invoiceCount: 0,
          itemsSold: 0,
          grossSales: 0,
          returns: 0,
          netSales: 0,
          avgInvoiceValue: 0,
          collection: 0,
          outstanding: 0,
        };
        cur.invoiceCount = Number(cur.invoiceCount) + 1;
        cur.itemsSold = round2(Number(cur.itemsSold) + itemsQty);
        cur.grossSales = round2(Number(cur.grossSales) + inv.total);
        cur.returns = round2(Number(cur.returns) + retAmt);
        cur.netSales = round2(Number(cur.grossSales) - Number(cur.returns));
        cur.avgInvoiceValue = round2(Number(cur.netSales) / Number(cur.invoiceCount));
        cur.collection = round2(Number(cur.collection) + inv.paidAmount);
        cur.outstanding = round2(Math.max(0, Number(cur.netSales) - Number(cur.collection)));
        grouped.set(party.partyKey, cur);
      }
      rows.push(...grouped.values());
      summary = [
        { key: "customers", label: "Customers", value: rows.length, format: "number" },
        { key: "net", label: "Net Sales", value: round2(rows.reduce((s, r) => s + Number(r.netSales), 0)), format: "currency" },
      ];
      break;
    }

    // ── 5. ITEM-WISE SALES REGISTER ──────────────────────────────────────────
    case "item-wise-sales-register": {
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        if (!matchesSalesPartyFilters(inv, party, query)) continue;
        for (const item of inv.items) {
          const prod = maps.productMap.get(item.productId);
          if (query.productId && item.productId !== query.productId) continue;
          if (query.categoryId && prod?.categoryId !== query.categoryId) continue;
          if (query.brandId && prod?.brandId !== query.brandId) continue;
          if (query.batchId && item.batchId !== query.batchId) continue;
          const hsn = item.hsn ?? prod?.hsn ?? "";
          if (query.hsn && !hsn.toLowerCase().includes(query.hsn.trim().toLowerCase())) continue;
          if (query.gstRate && String(item.gstRate) !== query.gstRate) continue;
          const batch = item.batchId ? maps.batchMap.get(item.batchId) : undefined;
          const cat = prod?.categoryId ? maps.categoryMap.get(prod.categoryId) : undefined;

          rows.push({
            invoiceDate: inv.invoiceDate,
            invoiceNo: inv.invoiceNo,
            customerName: party.name,
            productName: prod?.name ?? "Unknown Product",
            categoryName: cat?.name ?? "Uncategorized",
            hsn: hsn || "—",
            batchNo: batch?.batchNo ?? "—",
            qty: round2(item.quantity),
            unitPrice: round2(item.unitPrice),
            discount: round2(item.discount),
            taxableAmount: round2(item.taxableAmount),
            gstRate: item.gstRate,
            taxAmount: round2(item.taxAmount),
            amount: round2(item.amount),
            _href: `/sales/invoices/${inv.id}`,
          });
        }
      }
      summary = [
        { key: "lines", label: "Sold Lines", value: rows.length, format: "number" },
        { key: "qty", label: "Total Qty", value: round2(rows.reduce((s, r) => s + Number(r.qty), 0)), format: "qty" },
        { key: "amount", label: "Total Value", value: round2(rows.reduce((s, r) => s + Number(r.amount), 0)), format: "currency" },
      ];
      break;
    }

    // ── 6. SALES RETURN REGISTER ─────────────────────────────────────────────
    case "sales-return-register": {
      const invMap = new Map(ds.salesInvoices.map((i) => [i.id, i]));
      for (const ret of ds.salesReturns) {
        if (!inDateRange(ret.returnDate, query.from, query.to)) continue;
        if (query.customerId && ret.customerId !== query.customerId) continue;
        const origInv = ret.salesInvoiceId ? invMap.get(ret.salesInvoiceId) : undefined;
        const cust = ret.customerId ? maps.customerMap.get(ret.customerId) : undefined;
        const custName = cust?.name ?? (origInv ? resolveSalesPartyInfo(origInv, maps.customerMap).name : "Walk-in");
        if (query.partySearch && !custName.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;

        for (const item of ret.items) {
          if (query.productId && item.productId !== query.productId) continue;
          const prod = maps.productMap.get(item.productId);
          rows.push({
            returnDate: ret.returnDate,
            returnNo: ret.returnNo,
            originalInvoiceNo: origInv?.invoiceNo ?? "—",
            customerName: custName,
            productName: prod?.name ?? "Unknown Product",
            qty: round2(item.quantity),
            unitPrice: round2(item.unitPrice),
            creditAmount: round2(item.quantity * item.unitPrice),
            reason: ret.reason ?? "—",
            _href: origInv ? `/sales/invoices/${origInv.id}` : null,
          });
        }
      }
      summary = [
        { key: "returns", label: "Return Lines", value: rows.length, format: "number" },
        { key: "qty", label: "Returned Qty", value: round2(rows.reduce((s, r) => s + Number(r.qty), 0)), format: "qty" },
        { key: "credit", label: "Credit Value", value: round2(rows.reduce((s, r) => s + Number(r.creditAmount), 0)), format: "currency" },
      ];
      break;
    }

    // ── 7. PURCHASE REGISTER (MARG DEAL & FREE QTY) ──────────────────────────
    case "purchase-register": {
      const filtered = ds.purchaseInvoices.filter((inv) => {
        if (!isPurchaseIncluded(inv, query)) return false;
        if (query.supplierId && inv.supplierId !== query.supplierId) return false;
        const sup = inv.supplierId ? maps.supplierMap.get(inv.supplierId) : undefined;
        const supName = sup?.name ?? "Cash / Unassigned Supplier";
        const gstin = inv.supplierGstin ?? sup?.gstin ?? "";
        const regType = inv.gstRegistrationSnapshot ?? sup?.gstRegistrationType ?? "unregistered";
        if (query.partySearch && !`${supName} ${gstin}`.toLowerCase().includes(query.partySearch.trim().toLowerCase())) {
          return false;
        }
        if (query.gstin && !gstin.toLowerCase().includes(query.gstin.trim().toLowerCase())) return false;
        if (query.registrationType && regType !== query.registrationType) return false;
        if (query.dealMode) {
          const hasMode = inv.items.some((it) => (it.purchaseScheme ?? "normal") === query.dealMode);
          if (!hasMode) return false;
        }
        return true;
      });

      for (const inv of filtered) {
        const sup = inv.supplierId ? maps.supplierMap.get(inv.supplierId) : undefined;
        let billedQty = 0;
        let dealQty = 0;
        let manualFreeQty = 0;
        let totalReceivedQty = 0;
        for (const it of inv.items) {
          billedQty += it.quantity;
          const free = it.freeQuantity ?? 0;
          if (it.purchaseScheme === "deal") dealQty += free;
          else manualFreeQty += free;
          totalReceivedQty += it.totalReceivedQuantity ?? it.quantity + free;
        }
        rows.push({
          invoiceDate: inv.invoiceDate,
          billNo: inv.billNo,
          supplierName: sup?.name ?? "Unassigned Supplier",
          gstin: inv.supplierGstin ?? sup?.gstin ?? "—",
          registrationType: inv.gstRegistrationSnapshot ?? sup?.gstRegistrationType ?? "unregistered",
          billedQty: round2(billedQty),
          dealQty: round2(dealQty),
          manualFreeQty: round2(manualFreeQty),
          totalReceivedQty: round2(totalReceivedQty),
          taxableAmount: round2(Math.max(0, inv.subtotal - inv.discount)),
          gstAmount: round2(inv.taxTotal),
          total: round2(inv.total),
          paidAmount: round2(inv.paidAmount),
          outstanding: round2(Math.max(0, inv.total - inv.paidAmount)),
          status: inv.status,
          _href: `/purchase/invoices/${inv.id}`,
        });
      }
      summary = [
        { key: "bills", label: "Purchase Bills", value: rows.length, format: "number" },
        { key: "billed", label: "Billed Qty", value: round2(rows.reduce((s, r) => s + Number(r.billedQty), 0)), format: "qty" },
        { key: "free", label: "Deal + Free Qty", value: round2(rows.reduce((s, r) => s + Number(r.dealQty) + Number(r.manualFreeQty), 0)), format: "qty" },
        { key: "total", label: "Total Purchases", value: round2(rows.reduce((s, r) => s + Number(r.total), 0)), format: "currency" },
      ];
      break;
    }

    // ── 8. PURCHASE ITEM SUMMARY ─────────────────────────────────────────────
    case "purchase-item-summary": {
      for (const inv of ds.purchaseInvoices) {
        if (!isPurchaseIncluded(inv, query)) continue;
        if (query.supplierId && inv.supplierId !== query.supplierId) continue;
        const sup = inv.supplierId ? maps.supplierMap.get(inv.supplierId) : undefined;
        for (const item of inv.items) {
          if (query.productId && item.productId !== query.productId) continue;
          const prod = maps.productMap.get(item.productId);
          if (query.categoryId && prod?.categoryId !== query.categoryId) continue;
          if (query.brandId && prod?.brandId !== query.brandId) continue;
          if (query.batchId && item.batchId !== query.batchId) continue;
          const scheme = item.purchaseScheme ?? ((item.freeQuantity ?? 0) > 0 ? "free_qty" : "normal");
          if (query.dealMode && scheme !== query.dealMode) continue;
          const hsn = item.hsn ?? prod?.hsn ?? "";
          if (query.hsn && !hsn.toLowerCase().includes(query.hsn.trim().toLowerCase())) continue;
          if (query.gstRate && String(item.gstRate) !== query.gstRate) continue;

          const free = item.freeQuantity ?? 0;
          const dealQty = scheme === "deal" ? free : 0;
          const manualFreeQty = scheme === "deal" ? 0 : free;
          const totalRec = item.totalReceivedQuantity ?? item.quantity + free;
          const batch = item.batchId ? maps.batchMap.get(item.batchId) : undefined;
          const cat = prod?.categoryId ? maps.categoryMap.get(prod.categoryId) : undefined;
          const brand = prod?.brandId ? maps.brandMap.get(prod.brandId) : undefined;

          rows.push({
            invoiceDate: inv.invoiceDate,
            billNo: inv.billNo,
            supplierName: sup?.name ?? "Unassigned",
            productName: prod?.name ?? "Unknown",
            categoryName: cat?.name ?? "Uncategorized",
            brandName: brand?.name ?? "Unbranded",
            batchNo: batch?.batchNo ?? "—",
            purchaseScheme: scheme,
            dealLabel: item.dealLabel ?? "—",
            billedQty: round2(item.quantity),
            dealQty: round2(dealQty),
            manualFreeQty: round2(manualFreeQty),
            totalReceivedQty: round2(totalRec),
            purchaseRate: round2(item.unitPrice),
            effectiveLandingRate: round2(item.effectiveLandingRate ?? item.unitPrice),
            taxableAmount: round2(item.taxableAmount),
            amount: round2(item.amount),
            _href: `/purchase/invoices/${inv.id}`,
          });
        }
      }
      summary = [
        { key: "lines", label: "Purchase Lines", value: rows.length, format: "number" },
        { key: "stockIn", label: "Total Stock IN", value: round2(rows.reduce((s, r) => s + Number(r.totalReceivedQty), 0)), format: "qty" },
        { key: "value", label: "Total Value", value: round2(rows.reduce((s, r) => s + Number(r.amount), 0)), format: "currency" },
      ];
      break;
    }

    // ── 9. PURCHASE ORDER REGISTER ───────────────────────────────────────────
    case "purchase-order-register": {
      for (const po of ds.purchaseOrders) {
        if (!inDateRange(po.orderDate, query.from, query.to)) continue;
        if (query.supplierId && po.supplierId !== query.supplierId) continue;
        if (query.status && po.status !== query.status) continue;
        const sup = po.supplierId ? maps.supplierMap.get(po.supplierId) : undefined;
        rows.push({
          orderDate: po.orderDate,
          orderNo: po.orderNo,
          supplierName: sup?.name ?? "Unassigned",
          expectedDate: po.expectedDate ?? "—",
          itemCount: po.items.length,
          total: round2(po.total),
          status: po.status,
        });
      }
      summary = [
        { key: "pos", label: "Purchase Orders", value: rows.length, format: "number" },
        { key: "total", label: "PO Value", value: round2(rows.reduce((s, r) => s + Number(r.total), 0)), format: "currency" },
      ];
      break;
    }

    // ── 10. PURCHASE RATE COMPARISON ─────────────────────────────────────────
    case "purchase-rate-comparison": {
      const stats = new Map<
        string,
        { rates: number[]; landing: number[]; latestDate: string; latestRate: number; latestSupplier: string; count: number }
      >();
      for (const inv of ds.purchaseInvoices) {
        if (!isPurchaseIncluded(inv, query)) continue;
        if (query.supplierId && inv.supplierId !== query.supplierId) continue;
        const supName = inv.supplierId ? (maps.supplierMap.get(inv.supplierId)?.name ?? "Unknown") : "Unassigned";
        for (const item of inv.items) {
          if (query.productId && item.productId !== query.productId) continue;
          const entry = stats.get(item.productId) ?? {
            rates: [],
            landing: [],
            latestDate: "",
            latestRate: item.unitPrice,
            latestSupplier: supName,
            count: 0,
          };
          entry.rates.push(item.unitPrice);
          entry.landing.push(item.effectiveLandingRate ?? item.unitPrice);
          entry.count += 1;
          if (inv.invoiceDate >= entry.latestDate) {
            entry.latestDate = inv.invoiceDate;
            entry.latestRate = item.unitPrice;
            entry.latestSupplier = supName;
          }
          stats.set(item.productId, entry);
        }
      }
      for (const [productId, st] of stats) {
        const prod = maps.productMap.get(productId);
        if (query.categoryId && prod?.categoryId !== query.categoryId) continue;
        if (query.brandId && prod?.brandId !== query.brandId) continue;
        const brand = prod?.brandId ? maps.brandMap.get(prod.brandId) : undefined;
        rows.push({
          productName: prod?.name ?? "Unknown",
          brandName: brand?.name ?? "—",
          purchaseCount: st.count,
          minRate: round2(Math.min(...st.rates)),
          maxRate: round2(Math.max(...st.rates)),
          avgLandingRate: round2(st.landing.reduce((s, v) => s + v, 0) / st.landing.length),
          latestRate: round2(st.latestRate),
          latestSupplier: st.latestSupplier,
        });
      }
      summary = [{ key: "products", label: "Compared Products", value: rows.length, format: "number" }];
      break;
    }

    // ── 11. PURCHASE RETURN REGISTER ─────────────────────────────────────────
    case "purchase-return-register": {
      const billMap = new Map(ds.purchaseInvoices.map((p) => [p.id, p]));
      for (const ret of ds.purchaseReturns) {
        if (!inDateRange(ret.returnDate, query.from, query.to)) continue;
        if (query.supplierId && ret.supplierId !== query.supplierId) continue;
        const origBill = ret.purchaseInvoiceId ? billMap.get(ret.purchaseInvoiceId) : undefined;
        const sup = ret.supplierId ? maps.supplierMap.get(ret.supplierId) : undefined;
        for (const item of ret.items) {
          if (query.productId && item.productId !== query.productId) continue;
          if (query.batchId && item.batchId !== query.batchId) continue;
          const prod = maps.productMap.get(item.productId);
          const batch = item.batchId ? maps.batchMap.get(item.batchId) : undefined;
          rows.push({
            returnDate: ret.returnDate,
            returnNo: ret.returnNo,
            originalBillNo: origBill?.billNo ?? "—",
            supplierName: sup?.name ?? "Unassigned",
            productName: prod?.name ?? "Unknown",
            batchNo: batch?.batchNo ?? "—",
            paidQty: round2(item.quantity),
            freeQty: round2(item.freeQuantity ?? 0),
            unitCost: round2(item.unitCost),
            creditAmount: round2(item.quantity * item.unitCost),
            reason: ret.reason ?? "—",
            _href: origBill ? `/purchase/invoices/${origBill.id}` : null,
          });
        }
      }
      summary = [
        { key: "lines", label: "Return Lines", value: rows.length, format: "number" },
        { key: "paid", label: "Paid Qty Returned", value: round2(rows.reduce((s, r) => s + Number(r.paidQty), 0)), format: "qty" },
        { key: "free", label: "Free Qty Returned", value: round2(rows.reduce((s, r) => s + Number(r.freeQty), 0)), format: "qty" },
        { key: "debit", label: "Debit Note Total", value: round2(rows.reduce((s, r) => s + Number(r.creditAmount), 0)), format: "currency" },
      ];
      break;
    }

    // ── 12. COMPANY / MANUFACTURER STOCK ─────────────────────────────────────
    case "company-manufacturer-stock": {
      const bal = getStockBalanceByProduct(ds);
      const grouped = new Map<string, EnterpriseReportRow>();
      for (const p of ds.products) {
        if (query.brandId && p.brandId !== query.brandId) continue;
        if (query.categoryId && p.categoryId !== query.categoryId) continue;
        const brandName = p.brandId ? (maps.brandMap.get(p.brandId)?.name ?? "Unknown") : "Unbranded";
        const qty = bal.get(p.id) ?? 0;
        const cur = grouped.get(brandName) ?? {
          brandName,
          skuCount: 0,
          totalQty: 0,
          stockValue: 0,
          mrpValue: 0,
        };
        cur.skuCount = Number(cur.skuCount) + 1;
        cur.totalQty = round2(Number(cur.totalQty) + qty);
        cur.stockValue = round2(Number(cur.stockValue) + qty * p.purchasePrice);
        cur.mrpValue = round2(Number(cur.mrpValue) + qty * p.salePrice);
        grouped.set(brandName, cur);
      }
      rows.push(...grouped.values());
      summary = [
        { key: "brands", label: "Companies", value: rows.length, format: "number" },
        { key: "val", label: "Total Stock Value", value: round2(rows.reduce((s, r) => s + Number(r.stockValue), 0)), format: "currency" },
      ];
      break;
    }

    // ── 13. SALT / GENERIC STOCK ─────────────────────────────────────────────
    case "salt-generic-stock": {
      const bal = getStockBalanceByProduct(ds);
      for (const p of ds.products) {
        if (query.categoryId && p.categoryId !== query.categoryId) continue;
        if (query.brandId && p.brandId !== query.brandId) continue;
        const saltName =
          String(p.attributes?.salt ?? p.attributes?.genericName ?? p.attributes?.composition ?? "").trim() ||
          "Unspecified";
        if (query.salt && !saltName.toLowerCase().includes(query.salt.trim().toLowerCase())) continue;
        const qty = bal.get(p.id) ?? 0;
        const brandName = p.brandId ? (maps.brandMap.get(p.brandId)?.name ?? "—") : "—";
        rows.push({
          saltName,
          productName: p.name,
          brandName,
          totalQty: round2(qty),
          stockValue: round2(qty * p.purchasePrice),
        });
      }
      summary = [{ key: "items", label: "Medicines", value: rows.length, format: "number" }];
      break;
    }

    // ── 14. RACK / LOCATION STOCK ────────────────────────────────────────────
    case "rack-location-stock": {
      const byLocProd = new Map<string, number>();
      for (const m of ds.movements) {
        if (query.warehouseId && m.warehouseId !== query.warehouseId) continue;
        if (query.locationId && m.locationId !== query.locationId) continue;
        const key = `${m.warehouseId ?? "none"}::${m.locationId ?? "none"}::${m.productId}`;
        byLocProd.set(key, (byLocProd.get(key) ?? 0) + m.change);
      }
      for (const [key, qty] of byLocProd) {
        const [whId, locId, prodId] = key.split("::");
        const prod = maps.productMap.get(prodId);
        if (!prod) continue;
        if (query.categoryId && prod.categoryId !== query.categoryId) continue;
        const whName = whId !== "none" ? (maps.warehouseMap.get(whId)?.name ?? "Unknown") : "Default";
        const locName =
          locId !== "none"
            ? (maps.locationMap.get(locId)?.name ?? "Unassigned")
            : (String(prod.attributes?.rack ?? prod.attributes?.rackLocation ?? "").trim() || "Unassigned");
        rows.push({
          warehouseName: whName,
          locationName: locName,
          productName: prod.name,
          qty: round2(qty),
          stockValue: round2(qty * prod.purchasePrice),
        });
      }
      summary = [{ key: "rows", label: "Rack Entries", value: rows.length, format: "number" }];
      break;
    }

    // ── 15. BATCH-WISE STOCK REGISTER ────────────────────────────────────────
    case "batch-wise-stock-register": {
      const balByBatch = new Map<string, number>();
      for (const m of ds.movements) {
        if (m.batchId) {
          balByBatch.set(m.batchId, (balByBatch.get(m.batchId) ?? 0) + m.change);
        }
      }
      const today = new Date().toISOString().slice(0, 10);
      for (const b of ds.batches) {
        if (query.productId && b.productId !== query.productId) continue;
        if (query.batchId && b.id !== query.batchId) continue;
        const prod = maps.productMap.get(b.productId);
        if (query.brandId && prod?.brandId !== query.brandId) continue;
        const qty = round2(balByBatch.get(b.id) ?? 0);
        const cost = b.purchasePrice ?? prod?.purchasePrice ?? 0;
        let expiryStatus = "ok";
        if (b.expiryDate) {
          if (b.expiryDate < today) expiryStatus = "expired";
          else {
            const diffDays = (new Date(b.expiryDate).getTime() - new Date(today).getTime()) / 86400000;
            if (diffDays <= 90) expiryStatus = "near-expiry";
          }
        }
        rows.push({
          productName: prod?.name ?? "Unknown",
          batchNo: b.batchNo,
          expiryDate: b.expiryDate ?? "—",
          expiryStatus,
          qty,
          mrp: round2(b.mrp ?? prod?.salePrice ?? 0),
          purchasePrice: round2(cost),
          stockValue: round2(qty * cost),
        });
      }
      summary = [
        { key: "batches", label: "Batches", value: rows.length, format: "number" },
        { key: "val", label: "Batch Stock Value", value: round2(rows.reduce((s, r) => s + Number(r.stockValue), 0)), format: "currency" },
      ];
      break;
    }

    // ── 16. MEDICINE PROFITABILITY ───────────────────────────────────────────
    case "medicine-profitability": {
      const agg = new Map<string, { qty: number; rev: number; cost: number }>();
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        for (const item of inv.items) {
          if (query.productId && item.productId !== query.productId) continue;
          const prod = maps.productMap.get(item.productId);
          if (query.categoryId && prod?.categoryId !== query.categoryId) continue;
          if (query.brandId && prod?.brandId !== query.brandId) continue;
          const batch = item.batchId ? maps.batchMap.get(item.batchId) : undefined;
          const unitCost = batch?.purchasePrice ?? prod?.purchasePrice ?? 0;
          const cur = agg.get(item.productId) ?? { qty: 0, rev: 0, cost: 0 };
          cur.qty += item.quantity;
          cur.rev += item.taxableAmount;
          cur.cost += (item.baseQuantity ?? item.quantity) * unitCost;
          agg.set(item.productId, cur);
        }
      }
      for (const [productId, data] of agg) {
        const prod = maps.productMap.get(productId);
        const profit = round2(data.rev - data.cost);
        const marginPct = data.rev > 0 ? round2((profit / data.rev) * 100) : 0;
        rows.push({
          productName: prod?.name ?? "Unknown",
          soldQty: round2(data.qty),
          salesValue: round2(data.rev),
          costValue: round2(data.cost),
          grossProfit: profit,
          marginPct,
        });
      }
      summary = [
        { key: "rev", label: "Taxable Sales", value: round2(rows.reduce((s, r) => s + Number(r.salesValue), 0)), format: "currency" },
        { key: "profit", label: "Gross Profit", value: round2(rows.reduce((s, r) => s + Number(r.grossProfit), 0)), format: "currency" },
      ];
      break;
    }

    // ── 17. FAST / SLOW / NON-MOVING MEDICINES ───────────────────────────────
    case "fast-slow-non-moving-medicines": {
      const bal = getStockBalanceByProduct(ds);
      const sold = new Map<string, { qty: number; val: number }>();
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        for (const item of inv.items) {
          const cur = sold.get(item.productId) ?? { qty: 0, val: 0 };
          cur.qty += item.quantity;
          cur.val += item.amount;
          sold.set(item.productId, cur);
        }
      }
      for (const p of ds.products) {
        if (query.categoryId && p.categoryId !== query.categoryId) continue;
        if (query.brandId && p.brandId !== query.brandId) continue;
        const s = sold.get(p.id) ?? { qty: 0, val: 0 };
        const velocity = s.qty >= 20 ? "fast" : s.qty > 0 ? "slow" : "non-moving";
        if (query.status && velocity !== query.status) continue;
        rows.push({
          productName: p.name,
          brandName: p.brandId ? (maps.brandMap.get(p.brandId)?.name ?? "—") : "—",
          soldQty: round2(s.qty),
          salesValue: round2(s.val),
          currentStock: round2(bal.get(p.id) ?? 0),
          velocity,
        });
      }
      summary = [{ key: "count", label: "Products", value: rows.length, format: "number" }];
      break;
    }

    // ── 18. ITEM REGISTER (MOVEMENT-RECONCILED) ──────────────────────────────
    case "item-register": {
      for (const p of ds.products) {
        if (query.productId && p.id !== query.productId) continue;
        if (query.categoryId && p.categoryId !== query.categoryId) continue;
        if (query.brandId && p.brandId !== query.brandId) continue;

        let opening = 0;
        let purchase = 0;
        let purchaseReturn = 0;
        let sale = 0;
        let salesReturn = 0;
        let adjustment = 0;

        for (const m of ds.movements) {
          if (m.productId !== p.id) continue;
          if (query.warehouseId && m.warehouseId !== query.warehouseId) continue;
          const day = m.createdAt.slice(0, 10);
          if (query.from && day < query.from) {
            opening += m.change;
            continue;
          }
          if (query.to && day > query.to) continue;

          if (m.movementType === "PURCHASE" || m.movementType === "OPENING") {
            purchase += m.change;
          } else if (m.movementType === "PURCHASE_RETURN") {
            purchaseReturn += Math.abs(m.change);
          } else if (m.movementType === "SALE") {
            sale += Math.abs(m.change);
          } else if (m.movementType === "SALE_RETURN") {
            salesReturn += m.change;
          } else {
            adjustment += m.change;
          }
        }
        const closing = round2(opening + purchase - purchaseReturn - sale + salesReturn + adjustment);
        rows.push({
          productName: p.name,
          sku: p.sku ?? "—",
          openingQty: round2(opening),
          purchaseQty: round2(purchase),
          purchaseReturnQty: round2(purchaseReturn),
          saleQty: round2(sale),
          salesReturnQty: round2(salesReturn),
          adjustmentQty: round2(adjustment),
          closingQty: closing,
          closingValue: round2(closing * p.purchasePrice),
        });
      }
      summary = [
        { key: "closingQty", label: "Closing Qty", value: round2(rows.reduce((s, r) => s + Number(r.closingQty), 0)), format: "qty" },
        { key: "closingValue", label: "Closing Value", value: round2(rows.reduce((s, r) => s + Number(r.closingValue), 0)), format: "currency" },
      ];
      break;
    }

    // ── 19. WAREHOUSE STOCK REGISTER ─────────────────────────────────────────
    case "warehouse-stock-register": {
      const agg = new Map<string, number>();
      for (const m of ds.movements) {
        if (query.warehouseId && m.warehouseId !== query.warehouseId) continue;
        const key = `${m.warehouseId ?? "none"}::${m.productId}`;
        agg.set(key, (agg.get(key) ?? 0) + m.change);
      }
      for (const [key, qty] of agg) {
        const [whId, prodId] = key.split("::");
        const prod = maps.productMap.get(prodId);
        if (!prod) continue;
        if (query.categoryId && prod.categoryId !== query.categoryId) continue;
        if (query.brandId && prod.brandId !== query.brandId) continue;
        rows.push({
          warehouseName: whId !== "none" ? (maps.warehouseMap.get(whId)?.name ?? "Unknown") : "Default Warehouse",
          productName: prod.name,
          qty: round2(qty),
          unitCost: round2(prod.purchasePrice),
          stockValue: round2(qty * prod.purchasePrice),
        });
      }
      summary = [{ key: "val", label: "Warehouse Stock Value", value: round2(rows.reduce((s, r) => s + Number(r.stockValue), 0)), format: "currency" }];
      break;
    }

    // ── 20. STOCK AGING & VALUATION ──────────────────────────────────────────
    case "stock-aging-valuation": {
      const bal = getStockBalanceByProduct(ds);
      const lastIn = new Map<string, string>();
      for (const m of ds.movements) {
        if (m.change > 0) {
          const d = m.createdAt.slice(0, 10);
          const prev = lastIn.get(m.productId);
          if (!prev || d > prev) lastIn.set(m.productId, d);
        }
      }
      const todayMs = Date.now();
      for (const p of ds.products) {
        if (query.categoryId && p.categoryId !== query.categoryId) continue;
        if (query.brandId && p.brandId !== query.brandId) continue;
        const qty = round2(bal.get(p.id) ?? 0);
        const last = lastIn.get(p.id) ?? p.createdAt.slice(0, 10);
        const ageDays = Math.max(0, Math.floor((todayMs - new Date(last).getTime()) / 86400000));
        const ageBucket = ageDays <= 30 ? "0-30d" : ageDays <= 60 ? "31-60d" : ageDays <= 90 ? "61-90d" : "90+d";
        rows.push({
          productName: p.name,
          qty,
          unitCost: round2(p.purchasePrice),
          stockValue: round2(qty * p.purchasePrice),
          lastInboundDate: last,
          ageDays,
          ageBucket,
        });
      }
      summary = [{ key: "val", label: "Total Valuation", value: round2(rows.reduce((s, r) => s + Number(r.stockValue), 0)), format: "currency" }];
      break;
    }

    // ── 21. CUSTOMER LEDGER ──────────────────────────────────────────────────
    case "customer-ledger": {
      const events: Array<{ date: string; customerName: string; docType: string; docNo: string; debit: number; credit: number; _href: string | null }> = [];
      for (const inv of ds.salesInvoices) {
        if (inv.status === "draft" || inv.status === "cancelled") continue;
        if (query.customerId && inv.customerId !== query.customerId) continue;
        if (!inDateRange(inv.invoiceDate, query.from, query.to)) continue;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        if (query.partySearch && !party.name.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
        events.push({
          date: inv.invoiceDate,
          customerName: party.name,
          docType: "Sale",
          docNo: inv.invoiceNo,
          debit: round2(inv.total),
          credit: 0,
          _href: `/sales/invoices/${inv.id}`,
        });
      }
      for (const ret of ds.salesReturns) {
        if (query.customerId && ret.customerId !== query.customerId) continue;
        if (!inDateRange(ret.returnDate, query.from, query.to)) continue;
        const name = ret.customerId ? (maps.customerMap.get(ret.customerId)?.name ?? "Customer") : "Walk-in";
        if (query.partySearch && !name.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
        events.push({
          date: ret.returnDate,
          customerName: name,
          docType: "Sales Return",
          docNo: ret.returnNo,
          debit: 0,
          credit: round2(ret.total),
          _href: null,
        });
      }
      for (const pay of ds.payments) {
        if (pay.status === "cancelled" || pay.partyType !== "customer" || pay.direction !== "in") continue;
        if (query.customerId && pay.partyId !== query.customerId) continue;
        if (!inDateRange(pay.paymentDate, query.from, query.to)) continue;
        const name = pay.partyId ? (maps.customerMap.get(pay.partyId)?.name ?? "Customer") : "Walk-in";
        if (query.partySearch && !name.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
        events.push({
          date: pay.paymentDate,
          customerName: name,
          docType: "Receipt",
          docNo: pay.documentNo ?? pay.mode.toUpperCase(),
          debit: 0,
          credit: round2(pay.amount),
          _href: null,
        });
      }
      events.sort((a, b) => a.date.localeCompare(b.date));
      let running = 0;
      for (const ev of events) {
        running = round2(running + ev.debit - ev.credit);
        rows.push({ ...ev, runningBalance: running });
      }
      summary = [
        { key: "dr", label: "Total Debit", value: round2(rows.reduce((s, r) => s + Number(r.debit), 0)), format: "currency" },
        { key: "cr", label: "Total Credit", value: round2(rows.reduce((s, r) => s + Number(r.credit), 0)), format: "currency" },
      ];
      break;
    }

    // ── 22. SUPPLIER LEDGER ──────────────────────────────────────────────────
    case "supplier-ledger": {
      const events: Array<{ date: string; supplierName: string; docType: string; docNo: string; credit: number; debit: number; _href: string | null }> = [];
      for (const inv of ds.purchaseInvoices) {
        if (inv.status === "draft" || inv.status === "cancelled") continue;
        if (query.supplierId && inv.supplierId !== query.supplierId) continue;
        if (!inDateRange(inv.invoiceDate, query.from, query.to)) continue;
        const name = inv.supplierId ? (maps.supplierMap.get(inv.supplierId)?.name ?? "Supplier") : "Unassigned";
        if (query.partySearch && !name.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
        events.push({
          date: inv.invoiceDate,
          supplierName: name,
          docType: "Purchase",
          docNo: inv.billNo,
          credit: round2(inv.total),
          debit: 0,
          _href: `/purchase/invoices/${inv.id}`,
        });
      }
      for (const ret of ds.purchaseReturns) {
        if (query.supplierId && ret.supplierId !== query.supplierId) continue;
        if (!inDateRange(ret.returnDate, query.from, query.to)) continue;
        const name = ret.supplierId ? (maps.supplierMap.get(ret.supplierId)?.name ?? "Supplier") : "Unassigned";
        if (query.partySearch && !name.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
        events.push({
          date: ret.returnDate,
          supplierName: name,
          docType: "Purchase Return",
          docNo: ret.returnNo,
          credit: 0,
          debit: round2(ret.total),
          _href: null,
        });
      }
      for (const pay of ds.payments) {
        if (pay.status === "cancelled" || pay.partyType !== "supplier" || pay.direction !== "out") continue;
        if (query.supplierId && pay.partyId !== query.supplierId) continue;
        if (!inDateRange(pay.paymentDate, query.from, query.to)) continue;
        const name = pay.partyId ? (maps.supplierMap.get(pay.partyId)?.name ?? "Supplier") : "Unassigned";
        if (query.partySearch && !name.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
        events.push({
          date: pay.paymentDate,
          supplierName: name,
          docType: "Payment",
          docNo: pay.documentNo ?? pay.mode.toUpperCase(),
          credit: 0,
          debit: round2(pay.amount),
          _href: null,
        });
      }
      events.sort((a, b) => a.date.localeCompare(b.date));
      let running = 0;
      for (const ev of events) {
        running = round2(running + ev.credit - ev.debit);
        rows.push({ ...ev, runningBalance: running });
      }
      summary = [
        { key: "cr", label: "Total Bills", value: round2(rows.reduce((s, r) => s + Number(r.credit), 0)), format: "currency" },
        { key: "dr", label: "Total Paid/Ret", value: round2(rows.reduce((s, r) => s + Number(r.debit), 0)), format: "currency" },
      ];
      break;
    }

    // ── 23. CUSTOMER BALANCE SUMMARY ─────────────────────────────────────────
    case "customer-balance-summary": {
      for (const c of ds.customers) {
        if (query.customerId && c.id !== query.customerId) continue;
        if (query.registrationType && c.gstRegistrationType !== query.registrationType) continue;
        if (query.partySearch && !`${c.name} ${c.phone ?? ""} ${c.gstin ?? ""}`.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
        const invoiced = ds.salesInvoices
          .filter((i) => i.customerId === c.id && i.status !== "draft" && i.status !== "cancelled")
          .reduce((s, i) => s + i.total, 0);
        const returns = ds.salesReturns
          .filter((r) => r.customerId === c.id)
          .reduce((s, r) => s + r.total, 0);
        const received = ds.payments
          .filter((p) => p.status !== "cancelled" && p.partyId === c.id && p.partyType === "customer" && p.direction === "in")
          .reduce((s, p) => s + p.amount, 0);
        const closing = round2(c.openingBalance + invoiced - returns - received);
        rows.push({
          customerName: c.name,
          phone: c.phone ?? "—",
          gstin: c.gstin ?? "—",
          openingBalance: round2(c.openingBalance),
          invoiced: round2(invoiced),
          returns: round2(returns),
          received: round2(received),
          closingBalance: closing,
        });
      }
      summary = [{ key: "receivable", label: "Total Receivable", value: round2(rows.reduce((s, r) => s + Number(r.closingBalance), 0)), format: "currency" }];
      break;
    }

    // ── 24. SUPPLIER BALANCE SUMMARY ─────────────────────────────────────────
    case "supplier-balance-summary": {
      for (const s of ds.suppliers) {
        if (query.supplierId && s.id !== query.supplierId) continue;
        if (query.registrationType && s.gstRegistrationType !== query.registrationType) continue;
        if (query.partySearch && !`${s.name} ${s.phone ?? ""} ${s.gstin ?? ""}`.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
        const purchased = ds.purchaseInvoices
          .filter((i) => i.supplierId === s.id && i.status !== "draft" && i.status !== "cancelled")
          .reduce((sum, i) => sum + i.total, 0);
        const returns = ds.purchaseReturns
          .filter((r) => r.supplierId === s.id)
          .reduce((sum, r) => sum + r.total, 0);
        const paid = ds.payments
          .filter((p) => p.status !== "cancelled" && p.partyId === s.id && p.partyType === "supplier" && p.direction === "out")
          .reduce((sum, p) => sum + p.amount, 0);
        const closing = round2(s.openingBalance + purchased - returns - paid);
        rows.push({
          supplierName: s.name,
          phone: s.phone ?? "—",
          gstin: s.gstin ?? "—",
          openingBalance: round2(s.openingBalance),
          purchased: round2(purchased),
          returns: round2(returns),
          paid: round2(paid),
          closingBalance: closing,
        });
      }
      summary = [{ key: "payable", label: "Total Payable", value: round2(rows.reduce((s, r) => s + Number(r.closingBalance), 0)), format: "currency" }];
      break;
    }

    // ── 25. B2B VS B2C PARTY SUMMARY ─────────────────────────────────────────
    case "b2b-b2c-party-summary": {
      const grouped = new Map<string, EnterpriseReportRow>();
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        if (!matchesSalesPartyFilters(inv, party, query)) continue;
        const cur = grouped.get(party.classification) ?? {
          classification: party.classification,
          billCount: 0,
          taxableAmount: 0,
          gstAmount: 0,
          total: 0,
          cashPaid: 0,
          creditBalance: 0,
        };
        cur.billCount = Number(cur.billCount) + 1;
        cur.taxableAmount = round2(Number(cur.taxableAmount) + Math.max(0, inv.subtotal - inv.discount));
        cur.gstAmount = round2(Number(cur.gstAmount) + inv.taxTotal);
        cur.total = round2(Number(cur.total) + inv.total);
        cur.cashPaid = round2(Number(cur.cashPaid) + inv.paidAmount);
        cur.creditBalance = round2(Number(cur.creditBalance) + Math.max(0, inv.total - inv.paidAmount));
        grouped.set(party.classification, cur);
      }
      rows.push(...grouped.values());
      summary = [{ key: "total", label: "Classified Sales", value: round2(rows.reduce((s, r) => s + Number(r.total), 0)), format: "currency" }];
      break;
    }

    // ── 26. SALES GST REGISTER ───────────────────────────────────────────────
    case "sales-gst-register": {
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        if (!matchesSalesPartyFilters(inv, party, query)) continue;
        const intra = inv.intraState ?? true;
        const cgst = intra ? round2(inv.taxTotal / 2) : 0;
        const sgst = intra ? round2(inv.taxTotal - cgst) : 0;
        const igst = intra ? 0 : round2(inv.taxTotal);
        rows.push({
          invoiceDate: inv.invoiceDate,
          invoiceNo: inv.invoiceNo,
          customerName: party.name,
          gstin: party.gstin || "—",
          b2bClass: party.b2bLabel,
          placeOfSupply: party.placeOfSupply || "Local",
          taxableAmount: round2(Math.max(0, inv.subtotal - inv.discount)),
          cgst,
          sgst,
          igst,
          total: round2(inv.total),
          _href: `/sales/invoices/${inv.id}`,
        });
      }
      summary = [
        { key: "taxable", label: "Taxable Value", value: round2(rows.reduce((s, r) => s + Number(r.taxableAmount), 0)), format: "currency" },
        { key: "tax", label: "Output GST", value: round2(rows.reduce((s, r) => s + Number(r.cgst) + Number(r.sgst) + Number(r.igst), 0)), format: "currency" },
      ];
      break;
    }

    // ── 27. PURCHASE GST REGISTER ────────────────────────────────────────────
    case "purchase-gst-register": {
      for (const inv of ds.purchaseInvoices) {
        if (!isPurchaseIncluded(inv, query)) continue;
        if (query.supplierId && inv.supplierId !== query.supplierId) continue;
        const sup = inv.supplierId ? maps.supplierMap.get(inv.supplierId) : undefined;
        const gstin = inv.supplierGstin ?? sup?.gstin ?? "";
        const regType = inv.gstRegistrationSnapshot ?? sup?.gstRegistrationType ?? "unregistered";
        if (query.registrationType && regType !== query.registrationType) continue;
        const intra = inv.intraState ?? true;
        const cgst = intra ? round2(inv.taxTotal / 2) : 0;
        const sgst = intra ? round2(inv.taxTotal - cgst) : 0;
        const igst = intra ? 0 : round2(inv.taxTotal);
        rows.push({
          invoiceDate: inv.invoiceDate,
          billNo: inv.billNo,
          supplierName: sup?.name ?? "Unassigned",
          gstin: gstin || "—",
          itcEligible: inv.itcEligible ? "Eligible" : "Ineligible",
          reverseCharge: inv.reverseCharge ? "Yes" : "No",
          taxableAmount: round2(Math.max(0, inv.subtotal - inv.discount)),
          cgst,
          sgst,
          igst,
          total: round2(inv.total),
          _href: `/purchase/invoices/${inv.id}`,
        });
      }
      summary = [
        { key: "taxable", label: "Taxable Value", value: round2(rows.reduce((s, r) => s + Number(r.taxableAmount), 0)), format: "currency" },
        { key: "tax", label: "Input GST", value: round2(rows.reduce((s, r) => s + Number(r.cgst) + Number(r.sgst) + Number(r.igst), 0)), format: "currency" },
      ];
      break;
    }

    // ── 28. TAX RATE-WISE SUMMARY ────────────────────────────────────────────
    case "tax-rate-wise-summary": {
      const isPurchase = query.viewMode === "purchase";
      const docs = isPurchase
        ? ds.purchaseInvoices.filter((i) => isPurchaseIncluded(i, query))
        : ds.salesInvoices.filter((i) => isSalesIncluded(i, query));
      const grouped = new Map<number, EnterpriseReportRow>();
      for (const doc of docs) {
        const intra = doc.intraState ?? true;
        for (const item of doc.items) {
          const cur = grouped.get(item.gstRate) ?? {
            gstRate: item.gstRate,
            lineCount: 0,
            taxableAmount: 0,
            cgst: 0,
            sgst: 0,
            igst: 0,
            totalTax: 0,
            grossAmount: 0,
          };
          const cgst = intra ? item.taxAmount / 2 : 0;
          const sgst = intra ? item.taxAmount - cgst : 0;
          const igst = intra ? 0 : item.taxAmount;
          cur.lineCount = Number(cur.lineCount) + 1;
          cur.taxableAmount = round2(Number(cur.taxableAmount) + item.taxableAmount);
          cur.cgst = round2(Number(cur.cgst) + cgst);
          cur.sgst = round2(Number(cur.sgst) + sgst);
          cur.igst = round2(Number(cur.igst) + igst);
          cur.totalTax = round2(Number(cur.totalTax) + item.taxAmount);
          cur.grossAmount = round2(Number(cur.grossAmount) + item.amount);
          grouped.set(item.gstRate, cur);
        }
      }
      rows.push(...grouped.values());
      summary = [{ key: "tax", label: "Total Tax", value: round2(rows.reduce((s, r) => s + Number(r.totalTax), 0)), format: "currency" }];
      break;
    }

    // ── 29. HSN / SAC SUMMARY ────────────────────────────────────────────────
    case "hsn-sac-summary": {
      const isPurchase = query.viewMode === "purchase";
      const docs = isPurchase
        ? ds.purchaseInvoices.filter((i) => isPurchaseIncluded(i, query))
        : ds.salesInvoices.filter((i) => isSalesIncluded(i, query));
      const grouped = new Map<string, EnterpriseReportRow>();
      for (const doc of docs) {
        for (const item of doc.items) {
          const prod = maps.productMap.get(item.productId);
          const hsn = item.hsn ?? prod?.hsn ?? "UNSPECIFIED";
          if (query.hsn && !hsn.toLowerCase().includes(query.hsn.trim().toLowerCase())) continue;
          const key = `${hsn}::${item.gstRate}`;
          const cur = grouped.get(key) ?? {
            hsn,
            description: prod?.name ?? "Goods",
            gstRate: item.gstRate,
            qty: 0,
            taxableAmount: 0,
            taxAmount: 0,
            totalAmount: 0,
          };
          cur.qty = round2(Number(cur.qty) + item.quantity);
          cur.taxableAmount = round2(Number(cur.taxableAmount) + item.taxableAmount);
          cur.taxAmount = round2(Number(cur.taxAmount) + item.taxAmount);
          cur.totalAmount = round2(Number(cur.totalAmount) + item.amount);
          grouped.set(key, cur);
        }
      }
      rows.push(...grouped.values());
      summary = [{ key: "taxable", label: "HSN Taxable Total", value: round2(rows.reduce((s, r) => s + Number(r.taxableAmount), 0)), format: "currency" }];
      break;
    }

    // ── 30. DAILY SALES COLLECTION ───────────────────────────────────────────
    case "daily-sales-collection": {
      for (const pay of ds.payments) {
        if (pay.status === "cancelled" || pay.direction !== "in") continue;
        if (!inDateRange(pay.paymentDate, query.from, query.to)) continue;
        if (query.paymentMode && pay.mode.toLowerCase() !== query.paymentMode.toLowerCase()) continue;
        if (query.customerId && pay.partyId !== query.customerId) continue;
        if (query.cashierId && pay.createdBy !== query.cashierId) continue;
        const partyName = pay.partyId ? (maps.customerMap.get(pay.partyId)?.name ?? "Customer") : "Walk-in";
        rows.push({
          paymentDate: pay.paymentDate,
          documentNo: pay.documentNo ?? "—",
          partyName,
          mode: pay.mode,
          reference: pay.reference ?? "—",
          cashierName: pay.createdBy ? (maps.cashierMap.get(pay.createdBy) ?? pay.createdBy.slice(0, 8)) : "—",
          amount: round2(pay.amount),
        });
      }
      summary = [{ key: "collected", label: "Total Collected", value: round2(rows.reduce((s, r) => s + Number(r.amount), 0)), format: "currency" }];
      break;
    }

    // ── 31. PAYMENT MODE SUMMARY ─────────────────────────────────────────────
    case "payment-mode-summary": {
      const grouped = new Map<string, EnterpriseReportRow>();
      for (const pay of ds.payments) {
        if (pay.status === "cancelled") continue;
        if (!inDateRange(pay.paymentDate, query.from, query.to)) continue;
        if (query.paymentMode && pay.mode.toLowerCase() !== query.paymentMode.toLowerCase()) continue;
        const mode = pay.mode || "cash";
        const cur = grouped.get(mode) ?? {
          mode,
          receiptCount: 0,
          totalIn: 0,
          paymentCount: 0,
          totalOut: 0,
          netFlow: 0,
        };
        if (pay.direction === "in") {
          cur.receiptCount = Number(cur.receiptCount) + 1;
          cur.totalIn = round2(Number(cur.totalIn) + pay.amount);
        } else {
          cur.paymentCount = Number(cur.paymentCount) + 1;
          cur.totalOut = round2(Number(cur.totalOut) + pay.amount);
        }
        cur.netFlow = round2(Number(cur.totalIn) - Number(cur.totalOut));
        grouped.set(mode, cur);
      }
      rows.push(...grouped.values());
      summary = [{ key: "net", label: "Net Cash/Bank Flow", value: round2(rows.reduce((s, r) => s + Number(r.netFlow), 0)), format: "currency" }];
      break;
    }

    // ── 32. SUPPLIER PAYMENT REGISTER ────────────────────────────────────────
    case "supplier-payment-register": {
      for (const pay of ds.payments) {
        if (pay.status === "cancelled" || pay.direction !== "out") continue;
        if (!inDateRange(pay.paymentDate, query.from, query.to)) continue;
        if (query.supplierId && pay.partyId !== query.supplierId) continue;
        if (query.paymentMode && pay.mode.toLowerCase() !== query.paymentMode.toLowerCase()) continue;
        const supName = pay.partyId ? (maps.supplierMap.get(pay.partyId)?.name ?? "Supplier") : "Unassigned";
        rows.push({
          paymentDate: pay.paymentDate,
          documentNo: pay.documentNo ?? "—",
          supplierName: supName,
          mode: pay.mode,
          reference: pay.reference ?? "—",
          amount: round2(pay.amount),
        });
      }
      summary = [{ key: "paid", label: "Total Paid", value: round2(rows.reduce((s, r) => s + Number(r.amount), 0)), format: "currency" }];
      break;
    }

    // ── 33. OUTSTANDING INVOICE REGISTER ─────────────────────────────────────
    case "outstanding-invoice-register": {
      const isPayables = query.viewMode === "payables";
      if (isPayables) {
        for (const inv of ds.purchaseInvoices) {
          if (inv.status === "draft" || inv.status === "cancelled") continue;
          const balance = round2(Math.max(0, inv.total - inv.paidAmount));
          if (balance <= 0.01) continue;
          const supName = inv.supplierId ? (maps.supplierMap.get(inv.supplierId)?.name ?? "Supplier") : "Unassigned";
          if (query.partySearch && !supName.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
          rows.push({
            date: inv.invoiceDate,
            docNo: inv.billNo,
            partyName: supName,
            dueDate: inv.dueDate ?? "—",
            total: round2(inv.total),
            paidAmount: round2(inv.paidAmount),
            balance,
            status: inv.status,
            _href: `/purchase/invoices/${inv.id}`,
          });
        }
      } else {
        for (const inv of ds.salesInvoices) {
          if (inv.status === "draft" || inv.status === "cancelled") continue;
          const balance = round2(Math.max(0, inv.total - inv.paidAmount));
          if (balance <= 0.01) continue;
          const party = resolveSalesPartyInfo(inv, maps.customerMap);
          if (query.partySearch && !party.name.toLowerCase().includes(query.partySearch.trim().toLowerCase())) continue;
          rows.push({
            date: inv.invoiceDate,
            docNo: inv.invoiceNo,
            partyName: party.name,
            dueDate: inv.dueDate ?? "—",
            total: round2(inv.total),
            paidAmount: round2(inv.paidAmount),
            balance,
            status: inv.status,
            _href: `/sales/invoices/${inv.id}`,
          });
        }
      }
      summary = [{ key: "due", label: "Total Balance Due", value: round2(rows.reduce((s, r) => s + Number(r.balance), 0)), format: "currency" }];
      break;
    }

    // ── 34. SALES VS PURCHASE TREND ──────────────────────────────────────────
    case "sales-vs-purchase": {
      const byDate = new Map<string, EnterpriseReportRow>();
      const ensure = (d: string) => {
        let row = byDate.get(d);
        if (!row) {
          row = {
            date: d,
            salesCount: 0,
            salesTotal: 0,
            salesReturns: 0,
            purchaseCount: 0,
            purchaseTotal: 0,
            purchaseReturns: 0,
            netSpread: 0,
          };
          byDate.set(d, row);
        }
        return row;
      };
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        const r = ensure(inv.invoiceDate.slice(0, 10));
        r.salesCount = Number(r.salesCount) + 1;
        r.salesTotal = round2(Number(r.salesTotal) + inv.total);
      }
      for (const ret of ds.salesReturns) {
        if (!inDateRange(ret.returnDate, query.from, query.to)) continue;
        const r = ensure(ret.returnDate.slice(0, 10));
        r.salesReturns = round2(Number(r.salesReturns) + ret.total);
      }
      for (const inv of ds.purchaseInvoices) {
        if (!isPurchaseIncluded(inv, query)) continue;
        const r = ensure(inv.invoiceDate.slice(0, 10));
        r.purchaseCount = Number(r.purchaseCount) + 1;
        r.purchaseTotal = round2(Number(r.purchaseTotal) + inv.total);
      }
      for (const ret of ds.purchaseReturns) {
        if (!inDateRange(ret.returnDate, query.from, query.to)) continue;
        const r = ensure(ret.returnDate.slice(0, 10));
        r.purchaseReturns = round2(Number(r.purchaseReturns) + ret.total);
      }
      for (const r of byDate.values()) {
        const netSales = Number(r.salesTotal) - Number(r.salesReturns);
        const netPur = Number(r.purchaseTotal) - Number(r.purchaseReturns);
        r.netSpread = round2(netSales - netPur);
        rows.push(r);
      }
      summary = [
        { key: "sales", label: "Sales", value: round2(rows.reduce((s, r) => s + Number(r.salesTotal), 0)), format: "currency" },
        { key: "purchases", label: "Purchases", value: round2(rows.reduce((s, r) => s + Number(r.purchaseTotal), 0)), format: "currency" },
      ];
      break;
    }

    // ── 35. GROSS PROFIT ANALYSIS ────────────────────────────────────────────
    case "gross-profit-analysis": {
      const mode = query.viewMode || "item";
      const agg = new Map<string, { label: string; qty: number; rev: number; cost: number; missingCost: boolean; _href: string | null }>();
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        if (query.customerId && inv.customerId !== query.customerId) continue;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        for (const item of inv.items) {
          if (query.productId && item.productId !== query.productId) continue;
          const prod = maps.productMap.get(item.productId);
          const batch = item.batchId ? maps.batchMap.get(item.batchId) : undefined;
          const unitCost = batch?.purchasePrice ?? prod?.purchasePrice ?? 0;
          const missing = unitCost <= 0;

          const key = mode === "invoice" ? inv.id : mode === "customer" ? party.partyKey : item.productId;
          const label = mode === "invoice" ? `${inv.invoiceNo} (${party.name})` : mode === "customer" ? party.name : (prod?.name ?? "Unknown");
          const cur = agg.get(key) ?? {
            label,
            qty: 0,
            rev: 0,
            cost: 0,
            missingCost: false,
            _href: mode === "invoice" ? `/sales/invoices/${inv.id}` : null,
          };
          cur.qty += item.quantity;
          cur.rev += item.taxableAmount;
          cur.cost += (item.baseQuantity ?? item.quantity) * unitCost;
          if (missing) cur.missingCost = true;
          agg.set(key, cur);
        }
      }
      for (const entry of agg.values()) {
        const profit = entry.missingCost && entry.cost === 0 ? null : round2(entry.rev - entry.cost);
        const marginPct = profit != null && entry.rev > 0 ? round2((profit / entry.rev) * 100) : null;
        rows.push({
          label: entry.label,
          qty: round2(entry.qty),
          revenue: round2(entry.rev),
          cost: entry.missingCost && entry.cost === 0 ? null : round2(entry.cost),
          grossProfit: profit,
          marginPct,
          costStatus: entry.missingCost ? (entry.cost > 0 ? "partial-cost" : "unavailable") : "verified",
          _href: entry._href,
        });
      }
      summary = [
        { key: "rev", label: "Taxable Revenue", value: round2(rows.reduce((s, r) => s + Number(r.revenue ?? 0), 0)), format: "currency" },
        { key: "profit", label: "Gross Profit", value: round2(rows.reduce((s, r) => s + Number(r.grossProfit ?? 0), 0)), format: "currency" },
      ];
      break;
    }

    // ── 36. DISCOUNT & RETURN ANALYSIS ───────────────────────────────────────
    case "discount-return-analysis": {
      const returnsByInv = new Map<string, number>();
      for (const ret of ds.salesReturns) {
        if (ret.salesInvoiceId) {
          returnsByInv.set(ret.salesInvoiceId, (returnsByInv.get(ret.salesInvoiceId) ?? 0) + ret.total);
        }
      }
      for (const inv of ds.salesInvoices) {
        if (!isSalesIncluded(inv, query)) continue;
        if (query.customerId && inv.customerId !== query.customerId) continue;
        const party = resolveSalesPartyInfo(inv, maps.customerMap);
        const retAmt = returnsByInv.get(inv.id) ?? 0;
        const discPct = inv.subtotal > 0 ? round2((inv.discount / inv.subtotal) * 100) : 0;
        rows.push({
          invoiceDate: inv.invoiceDate,
          invoiceNo: inv.invoiceNo,
          customerName: party.name,
          grossAmount: round2(inv.subtotal),
          discount: round2(inv.discount),
          discountPct: discPct,
          returnedAmount: round2(retAmt),
          netAmount: round2(inv.total - retAmt),
          _href: `/sales/invoices/${inv.id}`,
        });
      }
      summary = [
        { key: "disc", label: "Total Discount", value: round2(rows.reduce((s, r) => s + Number(r.discount), 0)), format: "currency" },
        { key: "ret", label: "Total Returns", value: round2(rows.reduce((s, r) => s + Number(r.returnedAmount), 0)), format: "currency" },
      ];
      break;
    }
  }

  return paginateResult(query.reportKey, def.title, def.description, def.columns, rows, summary, query);
}

// ── PHASE 16: MY REPORTS / CUSTOM REPORT BUILDER ─────────────────────────────
export function runCustomReport(
  ds: EnterpriseDataset,
  config: CustomReportConfig
): EnterpriseReportResult {
  const maps = buildMaps(ds);
  const rawRows: EnterpriseReportRow[] = [];

  if (config.source === "sales") {
    for (const inv of ds.salesInvoices) {
      if (inv.status === "draft" || inv.status === "cancelled") continue;
      if (!inDateRange(inv.invoiceDate, config.from, config.to)) continue;
      const party = resolveSalesPartyInfo(inv, maps.customerMap);
      if (config.b2bB2c === "b2b" && !party.isB2b) continue;
      if (config.b2bB2c === "b2c" && party.isB2b) continue;
      rawRows.push({
        date: inv.invoiceDate,
        documentNo: inv.invoiceNo,
        partyName: party.name,
        b2bClass: party.b2bLabel,
        paymentMode: inv.paymentMode ?? "credit",
        taxableAmount: round2(Math.max(0, inv.subtotal - inv.discount)),
        discount: round2(inv.discount),
        taxAmount: round2(inv.taxTotal),
        totalAmount: round2(inv.total),
        paidAmount: round2(inv.paidAmount),
        balance: round2(Math.max(0, inv.total - inv.paidAmount)),
        _href: `/sales/invoices/${inv.id}`,
      });
    }
  } else if (config.source === "sales_items") {
    for (const inv of ds.salesInvoices) {
      if (inv.status === "draft" || inv.status === "cancelled") continue;
      if (!inDateRange(inv.invoiceDate, config.from, config.to)) continue;
      const party = resolveSalesPartyInfo(inv, maps.customerMap);
      for (const item of inv.items) {
        const prod = maps.productMap.get(item.productId);
        const cat = prod?.categoryId ? maps.categoryMap.get(prod.categoryId) : undefined;
        const brand = prod?.brandId ? maps.brandMap.get(prod.brandId) : undefined;
        rawRows.push({
          date: inv.invoiceDate,
          documentNo: inv.invoiceNo,
          partyName: party.name,
          productName: prod?.name ?? "Unknown",
          categoryName: cat?.name ?? "Uncategorized",
          brandName: brand?.name ?? "Unbranded",
          qty: round2(item.quantity),
          discount: round2(item.discount),
          taxableAmount: round2(item.taxableAmount),
          taxAmount: round2(item.taxAmount),
          totalAmount: round2(item.amount),
          _href: `/sales/invoices/${inv.id}`,
        });
      }
    }
  } else if (config.source === "purchases") {
    for (const inv of ds.purchaseInvoices) {
      if (inv.status === "draft" || inv.status === "cancelled") continue;
      if (!inDateRange(inv.invoiceDate, config.from, config.to)) continue;
      const sup = inv.supplierId ? maps.supplierMap.get(inv.supplierId) : undefined;
      rawRows.push({
        date: inv.invoiceDate,
        documentNo: inv.billNo,
        partyName: sup?.name ?? "Unassigned",
        taxableAmount: round2(Math.max(0, inv.subtotal - inv.discount)),
        discount: round2(inv.discount),
        taxAmount: round2(inv.taxTotal),
        totalAmount: round2(inv.total),
        paidAmount: round2(inv.paidAmount),
        balance: round2(Math.max(0, inv.total - inv.paidAmount)),
        _href: `/purchase/invoices/${inv.id}`,
      });
    }
  } else if (config.source === "purchase_items") {
    for (const inv of ds.purchaseInvoices) {
      if (inv.status === "draft" || inv.status === "cancelled") continue;
      if (!inDateRange(inv.invoiceDate, config.from, config.to)) continue;
      const sup = inv.supplierId ? maps.supplierMap.get(inv.supplierId) : undefined;
      for (const item of inv.items) {
        const prod = maps.productMap.get(item.productId);
        rawRows.push({
          date: inv.invoiceDate,
          documentNo: inv.billNo,
          partyName: sup?.name ?? "Unassigned",
          productName: prod?.name ?? "Unknown",
          qty: round2(item.totalReceivedQuantity ?? item.quantity + (item.freeQuantity ?? 0)),
          billedQty: round2(item.quantity),
          freeQty: round2(item.freeQuantity ?? 0),
          taxableAmount: round2(item.taxableAmount),
          taxAmount: round2(item.taxAmount),
          totalAmount: round2(item.amount),
          _href: `/purchase/invoices/${inv.id}`,
        });
      }
    }
  } else if (config.source === "payments") {
    for (const pay of ds.payments) {
      if (pay.status === "cancelled") continue;
      if (!inDateRange(pay.paymentDate, config.from, config.to)) continue;
      const partyName = pay.partyId
        ? (pay.partyType === "customer"
            ? maps.customerMap.get(pay.partyId)?.name
            : maps.supplierMap.get(pay.partyId)?.name) ?? "Party"
        : "Walk-in";
      rawRows.push({
        date: pay.paymentDate,
        documentNo: pay.documentNo ?? "—",
        partyName,
        paymentMode: pay.mode,
        direction: pay.direction,
        totalAmount: round2(pay.amount),
      });
    }
  } else if (config.source === "stock_balances") {
    const bal = getStockBalanceByProduct(ds);
    for (const p of ds.products) {
      const qty = round2(bal.get(p.id) ?? 0);
      rawRows.push({
        productName: p.name,
        categoryName: p.categoryId ? (maps.categoryMap.get(p.categoryId)?.name ?? "—") : "—",
        brandName: p.brandId ? (maps.brandMap.get(p.brandId)?.name ?? "—") : "—",
        qty,
        totalAmount: round2(qty * p.purchasePrice),
      });
    }
  }

  const allCols: ReportColumn[] = [
    { key: "date", label: "Date", type: "date" },
    { key: "documentNo", label: "Document No.", type: "text" },
    { key: "partyName", label: "Party", type: "text" },
    { key: "productName", label: "Product", type: "text" },
    { key: "categoryName", label: "Category", type: "text" },
    { key: "brandName", label: "Brand", type: "text" },
    { key: "b2bClass", label: "B2B / B2C", type: "status" },
    { key: "paymentMode", label: "Mode", type: "text" },
    { key: "direction", label: "Direction", type: "status" },
    { key: "qty", label: "Qty", type: "qty", align: "right" },
    { key: "billedQty", label: "Billed Qty", type: "qty", align: "right" },
    { key: "freeQty", label: "Free Qty", type: "qty", align: "right" },
    { key: "discount", label: "Discount", type: "currency", align: "right" },
    { key: "taxableAmount", label: "Taxable", type: "currency", align: "right" },
    { key: "taxAmount", label: "GST", type: "currency", align: "right" },
    { key: "totalAmount", label: "Total", type: "currency", align: "right" },
    { key: "paidAmount", label: "Paid", type: "currency", align: "right" },
    { key: "balance", label: "Balance", type: "currency", align: "right" },
  ];

  const selectedKeys = new Set(config.visibleColumns.length > 0 ? config.visibleColumns : [...config.dimensions, ...config.metrics]);
  const columns = allCols.filter((c) => selectedKeys.has(c.key));
  const filtered = config.search?.trim()
    ? rawRows.filter((r) =>
        columns.some((c) => String(r[c.key] ?? "").toLowerCase().includes(config.search!.trim().toLowerCase()))
      )
    : rawRows;
  const sorted = sortRows(filtered, config.groupBy || config.sortBy || undefined, config.sortDir ?? "desc");
  const totals = computeColumnTotals(sorted, columns);

  return {
    reportKey: `custom:${config.id}`,
    title: config.name,
    description: `Custom report (${config.source})`,
    columns,
    rows: sorted,
    totals,
    summary: [
      { key: "rows", label: "Records", value: sorted.length, format: "number" },
      ...(totals.totalAmount != null ? [{ key: "total", label: "Total", value: totals.totalAmount, format: "currency" as const }] : []),
    ],
    totalCount: sorted.length,
    page: 1,
    pageSize: Math.max(50, sorted.length),
    groupBy: config.groupBy ?? null,
  };
}
